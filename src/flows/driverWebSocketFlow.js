import ws from 'k6/ws';
import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import execution from 'k6/execution';
import { Environments } from '../../config/environments.js';
import { ApiClient } from '../clients/apiClient.js';
import { getBranchNearbyLocation } from '../helpers/utils.js';

// Coordenadas oficiales de sucursales para el ping de presencia
const BRANCH_COORDINATES = {
    133: { latitude: 14.799631, longitude: -90.197498 },
    137: { latitude: 14.802990, longitude: -90.192700 },
    139: { latitude: 14.794805, longitude: -90.197334 },
    140: { latitude: 14.787385, longitude: -90.198478 }
};

// Cargamos la lista de conductores desde data/drivers.json
let allDrivers = [];
try {
    const fileContent = open('../../data/drivers.json');
    if (fileContent) allDrivers = JSON.parse(fileContent);
} catch (e) {
    allDrivers = [
        { id: 323, branch: 140 },
        { id: 326, branch: 133 },
        { id: 331, branch: 139 },
        { id: 330, branch: 137 },
        { id: 332, branch: 133 },
        { id: 333, branch: 137 },
        { id: 334, branch: 139 },
        { id: 335, branch: 140 }
    ];
}

export function getSelectedDriversForWs(maxPerBranch) {
    const byBranch = {};
    allDrivers.forEach(d => {
        if (!byBranch[d.branch]) byBranch[d.branch] = [];
        if (byBranch[d.branch].length < maxPerBranch) {
            byBranch[d.branch].push(d);
        }
    });
    return Object.values(byBranch).flat();
}

const MAX_DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '5');
export const selectedDriversForWs = getSelectedDriversForWs(MAX_DRIVERS_PER_BRANCH);

let hasStaggeredStartup = false;

/**
 * Mantiene la conexión WebSocket activa para el conductor asignado a este VU.
 * Maneja el protocolo Engine.IO / Socket.IO v4:
 * 1. Handshake inicial (recibe paquete 0 -> envía '40/drivers,')
 * 2. Ping / Pong continuo (recibe '2' -> envía '3')
 * 3. Notificaciones de órdenes y presencia viva permanente
 */
export function driverWebSocketFlow(maxPerBranchOverride = null, staggerStepSec = 0.35) {
    const driversPool = maxPerBranchOverride
        ? getSelectedDriversForWs(maxPerBranchOverride)
        : selectedDriversForWs;
    if (driversPool.length === 0) return;

    // Asignamos 1 conductor exclusivo por cada VU
    const vuId = execution.vu.idInTest;
    const driverIndex = (vuId - 1) % driversPool.length;
    const driver = driversPool[driverIndex];

    // Arranque escalonado en la primera iteración de cada VU para evitar tormenta de logins
    if (!hasStaggeredStartup && staggerStepSec > 0) {
        hasStaggeredStartup = true;
        sleep(driverIndex * staggerStepSec);
    }

    const client = new ApiClient();
    const sessionId = client.acquireMobileSession(driver);
    const sessionHash = sessionId ? crypto.sha256(sessionId, 'hex') : null;

    const branchId = driver.branch || 133;
    const baseCoord = BRANCH_COORDINATES[branchId] || { latitude: 14.799631, longitude: -90.197498 };

    // 1. Asegurar driver_working = true con la sesión móvil
    client.updateDriverWorkingStatus(driver.id, sessionId, true);

    // 2. Realizar check-in oficial en la sucursal asignada con la sesión móvil
    client.checkInDriver(driver.id, branchId, sessionId);

    // 3. Enviar ubicación inicial inmediata en la sucursal (< 5m) con session_hash
    client.updateDriverLocation(driver.id, baseCoord.latitude, baseCoord.longitude, null, 'available', sessionHash);

    const directUrl = Environments.DRIVER_SERVICE_DIRECT_URL || 'https://driver-service-578126443434.us-central1.run.app';
    const wsBaseUrl = directUrl.replace('https://', 'wss://').replace('http://', 'ws://');
    const wsUrl = `${wsBaseUrl}/socket.io/?EIO=4&transport=websocket&driverId=${driver.id}`;

    // Duración de la sesión WebSocket antes de refrescar (por defecto 15 minutos por iteración para renovación limpia)
    const sessionTimeoutMs = parseInt(__ENV.WS_SESSION_TIMEOUT_MS || '900000'); // 15 minutos

    const res = ws.connect(wsUrl, { tags: { name: 'DriverWebSocketConnect' } }, function (socket) {
        let isConnectedToDrivers = false;

        socket.on('open', () => {
            // Conexión TCP/WebSocket abierta
        });

        socket.on('message', (data) => {
            // 1. Paquete 0: Engine.IO OPEN -> Unirse al namespace /drivers
            if (data.startsWith('0')) {
                socket.send('40/drivers,');
            } 
            // 2. Paquete 40/drivers: Confirmación de conexión al canal de despacho
            else if (data.startsWith('40/drivers')) {
                isConnectedToDrivers = true;
            } 
            // 3. Paquete 2: Engine.IO Ping -> Responder Pong (3) para evitar desconexión
            else if (data === '2') {
                socket.send('3');
            }
            // 4. Paquete 41/drivers: Desconexión solicitada por servidor
            else if (data.startsWith('41/drivers')) {
                isConnectedToDrivers = false;
                socket.close();
            }
        });

        // Telemetría GPS periódica cada 30 segundos con session_hash oficial (< 5m de sucursal)
        // Mantiene last_location < 2 min permanentemente activo y elegible para asignaciones
        socket.setInterval(() => {
            const baseCoord = BRANCH_COORDINATES[driver.branch] || { latitude: 14.799631, longitude: -90.197498 };
            const nearbyCoord = getBranchNearbyLocation(baseCoord.latitude, baseCoord.longitude, 3);
            const locBody = {
                latitude: nearbyCoord.latitude,
                longitude: nearbyCoord.longitude,
                status: 'available'
            };
            if (sessionHash) {
                locBody.session_hash = sessionHash;
            }

            http.post(`${client.baseUrl}/location/locations/driver/${driver.id}`, JSON.stringify(locBody), {
                headers: client.defaultHeaders,
                tags: { name: 'DriverHeartbeatLocation' }
            });
        }, 30000);

        socket.on('close', () => {
            isConnectedToDrivers = false;
        });

        socket.on('error', (e) => {
            isConnectedToDrivers = false;
        });

        // Cierre controlado al expirar la ventana de la sesión para rotación limpia
        socket.setTimeout(function () {
            socket.close();
        }, sessionTimeoutMs);
    });

    check(res, {
        'Driver WebSocket Handshake is 101': (r) => r && r.status === 101,
    });

    // Pequeña pausa antes de la siguiente reconexión automática si el test continúa
    sleep(1);
}
