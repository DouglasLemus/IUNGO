import ws from 'k6/ws';
import http from 'k6/http';
import { check, sleep } from 'k6';
import execution from 'k6/execution';
import { Environments } from '../config/environments.js';
import { ApiClient } from '../src/clients/apiClient.js';
import { getBranchNearbyLocation } from '../src/helpers/utils.js';

// Coordenadas oficiales de sucursales
const BRANCH_COORDINATES = {
    133: { latitude: 14.799631, longitude: -90.197498 },
    137: { latitude: 14.802990, longitude: -90.192700 },
    139: { latitude: 14.794805, longitude: -90.197334 },
    140: { latitude: 14.787385, longitude: -90.198478 }
};

// Cargar conductores
let allDrivers = [];
try {
    const raw = open('../data/drivers.json');
    if (raw) allDrivers = JSON.parse(raw);
} catch (e) {
    allDrivers = [
        { id: 326, branch: 133, email: 'emmamyres05@gmail.com' },
        { id: 332, branch: 133, email: 'test2@gmail.com' },
        { id: 339, branch: 133, email: 'test8@gmail.com' },
        { id: 340, branch: 133, email: 'driver_133_554293_1848@testmail.com' },
        { id: 346, branch: 133, email: 'driver_133_184179_1234@testmail.com' },

        { id: 330, branch: 137, email: 'anibalzaghi1@gmail.com' },
        { id: 333, branch: 137, email: 'test3@gmail.com' },
        { id: 341, branch: 137, email: 'driver_137_556737_5530@testmail.com' },
        { id: 344, branch: 137, email: 'driver_137_210356_2392@testmail.com' },
        { id: 362, branch: 137, email: 'driver_137_184179_7739@testmail.com' },

        { id: 331, branch: 139, email: 'driver_139_test1@testmail.com' },
        { id: 334, branch: 139, email: 'driver_139_test2@testmail.com' },
        { id: 342, branch: 139, email: 'driver_139_test3@testmail.com' },
        { id: 345, branch: 139, email: 'driver_139_test4@testmail.com' },
        { id: 378, branch: 139, email: 'driver_139_test5@testmail.com' },

        { id: 323, branch: 140, email: 'driver_140_test1@testmail.com' },
        { id: 335, branch: 140, email: 'driver_140_test2@testmail.com' },
        { id: 336, branch: 140, email: 'driver_140_test3@testmail.com' },
        { id: 343, branch: 140, email: 'driver_140_test4@testmail.com' },
        { id: 394, branch: 140, email: 'driver_140_test5@testmail.com' },
    ];
}

const MAX_DRIVERS_PER_BRANCH = 5;
const byBranch = {};
allDrivers.forEach(d => {
    if (!byBranch[d.branch]) byBranch[d.branch] = [];
    if (byBranch[d.branch].length < MAX_DRIVERS_PER_BRANCH) {
        byBranch[d.branch].push(d);
    }
});

const selectedDrivers = Object.values(byBranch).flat();

export const options = {
    vus: selectedDrivers.length,
    duration: '5m',
};

export default function () {
    const client = new ApiClient();
    const vuId = execution.vu.idInTest;
    const driverIndex = (vuId - 1) % selectedDrivers.length;
    const driver = selectedDrivers[driverIndex];

    const branchId = driver.branch || 133;
    const branchCoord = BRANCH_COORDINATES[branchId] || { latitude: 14.799631, longitude: -90.197498 };

    // 1. Obtener sesión móvil directa
    const sessionId = client.acquireMobileSession(driver);

    // 2. Establecer driver_working = true
    client.updateDriverWorkingStatus(driver.id, sessionId);

    // 3. Check-in a la sucursal
    client.checkInDriver(driver.id, branchId, sessionId);

    // 4. Ubicación inicial
    client.updateDriverLocation(driver.id, branchCoord.latitude, branchCoord.longitude, null, 'available');

    // 5. Conectar WebSocket permanente por 5 minutos
    const directUrl = Environments.DRIVER_SERVICE_DIRECT_URL || 'https://driver-service-578126443434.us-central1.run.app';
    const wsBaseUrl = directUrl.replace('https://', 'wss://').replace('http://', 'ws://');
    const wsUrl = `${wsBaseUrl}/socket.io/?EIO=4&transport=websocket&driverId=${driver.id}`;

    console.log(`[Driver ${driver.id} - Sucursal ${branchId}] Conectando WebSocket y activando disponibilidad...`);

    ws.connect(wsUrl, { tags: { name: 'DriverWS_KeepAlive' } }, function (socket) {
        socket.on('open', () => {
            console.log(`[Driver ${driver.id}] WebSocket abierto exitosamente.`);
        });

        socket.on('message', (data) => {
            // Handshake Socket.IO
            if (data.startsWith('0')) {
                socket.send('40/drivers,');
            } else if (data === '2') {
                socket.send('3'); // Pong
            } else if (!data.startsWith('40/drivers')) {
                // Eventos de orden / asignación
                console.log(`>>> [Driver ${driver.id} NOTIFICACIÓN RECIBIDA]: ${data}`);
            }
        });

        // Telemetría GPS periódica cada 10 segundos (< 5 metros de la sucursal)
        socket.setInterval(() => {
            const nearby = getBranchNearbyLocation(branchCoord.latitude, branchCoord.longitude, 3);
            
            // Ping a location-service
            client.updateDriverLocation(driver.id, nearby.latitude, nearby.longitude, null, 'available');

            // Ping directo a driver-service mobile location
            const patchBody = JSON.stringify({
                driverId: driver.id,
                lat: nearby.latitude,
                lng: nearby.longitude
            });
            http.patch(`${directUrl}/drivers/mobile/location`, patchBody, {
                headers: { 'Content-Type': 'application/json' },
                tags: { name: 'MobileLocationPatch' }
            });
        }, 10000);

        // Mantener viva la conexión durante 5 minutos (300,000 ms)
        socket.setTimeout(() => {
            console.log(`[Driver ${driver.id}] Sesión de 5 minutos completada.`);
            socket.close();
        }, 295000);
    });
}
