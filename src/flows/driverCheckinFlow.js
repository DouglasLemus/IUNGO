import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { ApiClient } from '../clients/apiClient.js';
import { getBranchNearbyLocation } from '../helpers/utils.js';

// Cargamos la lista de conductores desde data/drivers.json con fallback a la lista base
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

function buildSelectedDriversAndWaves(maxPerBranch) {
    const byBranch = {};
    allDrivers.forEach(d => {
        if (!byBranch[d.branch]) byBranch[d.branch] = [];
        if (byBranch[d.branch].length < maxPerBranch) {
            byBranch[d.branch].push(d);
        }
    });

    const selected = Object.values(byBranch).flat();
    const wavesCount = selected.length <= 40 ? 1 : 4;
    const waveBuckets = Array.from({ length: wavesCount }, () => []);

    Object.values(byBranch).forEach(branchDrivers => {
        const chunkSize = Math.ceil(branchDrivers.length / wavesCount);
        for (let i = 0; i < wavesCount; i++) {
            const slice = branchDrivers.slice(i * chunkSize, (i + 1) * chunkSize);
            waveBuckets[i].push(...slice);
        }
    });

    return { selectedDrivers: selected, waves: waveBuckets };
}

// Límite de conductores por sucursal (por defecto 5, configurable por __ENV.DRIVERS_PER_BRANCH)
const DEFAULT_MAX_DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '5');

// Coordenadas oficiales de sucursales para el ping telemétrico
const BRANCH_COORDINATES = {
    133: { latitude: 14.799631, longitude: -90.197498 },
    137: { latitude: 14.802990, longitude: -90.192700 },
    139: { latitude: 14.794805, longitude: -90.197334 },
    140: { latitude: 14.787385, longitude: -90.198478 }
};

export function driverCheckinFlow(maxPerBranchOverride = null) {
    const maxPerBranch = maxPerBranchOverride || DEFAULT_MAX_DRIVERS_PER_BRANCH;
    const { selectedDrivers, waves } = buildSelectedDriversAndWaves(maxPerBranch);
    const client = new ApiClient();

    const checkInGroup = (group, waveIndex) => {
        let successCount = 0;
        let alreadyCheckedInCount = 0;

        const BATCH_SIZE = 10;
        for (let i = 0; i < group.length; i += BATCH_SIZE) {
            const chunk = group.slice(i, i + BATCH_SIZE);

            // PASO 0: Adquirir session_id móvil para cada conductor en paralelo
            const sessionReqs = chunk.map(d => {
                const email = d.email || `driver_${d.branch || 'test'}_${d.id}@testmail.com`;
                return {
                    method: 'POST',
                    url: `${client.driverServiceDirectUrl}/drivers/mobile/login/verification`,
                    body: JSON.stringify({
                        email: email,
                        device_id: `550e8400-e29b-41d4-a716-446655${String(d.id).padStart(6, '0')}`,
                        device_model: 'k6-load-engine',
                        device_brand: 'k6',
                        device_token: `fcm-${d.id}`,
                        battery_level: 100,
                        internet_connection: true,
                        app_version: '1.9.9'
                    }),
                    params: {
                        headers: { 'Content-Type': 'application/json' },
                        tags: { name: 'DriverMobileLogin' }
                    }
                };
            });
            const sessionResponses = http.batch(sessionReqs);
            const driverSessions = {};
            sessionResponses.forEach((res, idx) => {
                const driver = chunk[idx];
                if (res.status === 200 || res.status === 201) {
                    try {
                        const body = res.json();
                        if (body && body.session_id) {
                            driverSessions[driver.id] = body.session_id;
                        }
                    } catch (e) {}
                }
            });

            // 1. PUT driver-working-status: true en paralelo con x-driver-session
            const workingReqs = chunk.map(d => {
                const headers = { ...client.defaultHeaders };
                if (driverSessions[d.id]) headers['x-driver-session'] = driverSessions[d.id];
                return {
                    method: 'PUT',
                    url: `${client.baseUrl}/driver/drivers/${d.id}/driver-working-status`,
                    body: JSON.stringify({ driver_working: true }),
                    params: { headers: headers, tags: { name: 'UpdateDriverWorkingStatus' } }
                };
            });
            http.batch(workingReqs);

            // 2. PUT check-in para conectar a su sucursal con x-driver-session
            const checkInReqs = chunk.map(d => {
                const headers = { ...client.defaultHeaders };
                if (driverSessions[d.id]) headers['x-driver-session'] = driverSessions[d.id];
                return {
                    method: 'PUT',
                    url: `${client.baseUrl}/driver/drivers/${d.id}/check-in/${d.branch}`,
                    body: JSON.stringify({ connected: true }),
                    params: { headers: headers, tags: { name: 'CheckInDriver' } }
                };
            });
            const checkInResponses = http.batch(checkInReqs);
            checkInResponses.forEach(r => {
                if (r.status === 200 || r.status === 201 || (r.body && r.body.includes('DRIVER_ALREADY_CHECKED_IN'))) {
                    successCount++;
                }
            });

            // 3. Telemetría GPS en la geocerca de la sucursal (Fase 1: Máximo 5 metros para check-in)
            // Actualiza Location Service oficial y actualiza tabla legacy de conductores
            const locationServiceReqs = chunk.map(d => {
                const baseCoord = BRANCH_COORDINATES[d.branch] || { latitude: 14.799631, longitude: -90.197498 };
                const nearbyCoord = getBranchNearbyLocation(baseCoord.latitude, baseCoord.longitude, 5);
                const sessionHash = driverSessions[d.id] ? crypto.sha256(driverSessions[d.id], 'hex') : null;
                const locPayload = {
                    latitude: nearbyCoord.latitude,
                    longitude: nearbyCoord.longitude,
                    status: 'available'
                };
                if (sessionHash) {
                    locPayload.session_hash = sessionHash;
                }
                return {
                    method: 'POST',
                    url: `${client.baseUrl}/location/locations/driver/${d.id}`,
                    body: JSON.stringify(locPayload),
                    params: { headers: client.defaultHeaders, tags: { name: 'UpdateDriverLocation' } }
                };
            });
            http.batch(locationServiceReqs);

            const patchGpsReqs = chunk.map(d => {
                const coord = BRANCH_COORDINATES[d.branch] || { latitude: 14.799631, longitude: -90.197498 };
                return {
                    method: 'PATCH',
                    url: `${client.baseUrl}/driver/drivers/${d.id}`,
                    body: JSON.stringify({
                        location_lat: coord.latitude,
                        location_lon: coord.longitude,
                        active: true,
                        available: true,
                        driver_working: true
                    }),
                    params: { headers: client.defaultHeaders, tags: { name: 'DriverGpsPing' } }
                };
            });
            http.batch(patchGpsReqs);

            sleep(0.3);
        }

        console.log(`[Driver Setup] Ola ${waveIndex} completada: ${successCount} conductores activados con GPS y check-in (Total ola: ${group.length}).`);
    };

    // Activamos las olas de conductores seleccionados
    for (let i = 0; i < waves.length; i++) {
        console.log(`[Driver Setup] Activando Ola ${i + 1}/${waves.length} (${waves[i].length} choferes exclusivos)...`);
        checkInGroup(waves[i], i + 1);
        if (i < waves.length - 1) {
            sleep(2);
        }
    }
    console.log(`[Driver Setup] ✓ ${selectedDrivers.length} conductores exclusivos ACTIVOS y trabajando para la prueba.`);
}


