import { ApiClient } from '../src/clients/apiClient.js';
import { getBranchNearbyLocation } from '../src/helpers/utils.js';

const BRANCH_COORDS = {
    133: { latitude: 14.799631, longitude: -90.197498 },
    137: { latitude: 14.802990, longitude: -90.192700 },
    139: { latitude: 14.794805, longitude: -90.197334 },
    140: { latitude: 14.787385, longitude: -90.198478 }
};

export const options = {
    vus: 1,
    iterations: 1,
};

let allDrivers = [];
try {
    const raw = open('../data/drivers.json');
    if (raw) allDrivers = JSON.parse(raw);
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

// Configuración estricta de cantidad: ni más ni menos
const MAX_DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '8');
const byBranch = {};
allDrivers.forEach(d => {
    if (!byBranch[d.branch]) byBranch[d.branch] = [];
    if (byBranch[d.branch].length < MAX_DRIVERS_PER_BRANCH) {
        byBranch[d.branch].push(d);
    }
});

const drivers = Object.values(byBranch).flat();
console.log(`[Driver Selection] Total exacto seleccionado para la prueba: ${drivers.length} (${MAX_DRIVERS_PER_BRANCH} por sucursal).`);


export default function () {
    const client = new ApiClient();
    console.log("=== Verificando y activando estado de conductores con Sesión Móvil ===");

    for (const driver of drivers) {
        // 1. Adquirir sesión móvil válida
        const sessionId = client.acquireMobileSession(driver);
        if (sessionId) {
            console.log(`- Conductor ${driver.id}: Sesión móvil obtenida -> ${sessionId}`);
        } else {
            console.warn(`- Conductor ${driver.id}: No se pudo obtener sesión móvil directa.`);
        }

        // 2. Actualizar estado laboral
        console.log(`- Forzando driver_working=true para conductor ${driver.id}...`);
        client.updateDriverWorkingStatus(driver.id, sessionId);

        // 3. Consultar estado y hacer check-in si está inactivo
        const res = client.getDriverCheckInStatus(driver.id);
        if (res.status === 200) {
            const body = res.json();
            const isCheckedIn = body ? body.isCheckedIn : 'desconocido';
            console.log(`- Conductor ${driver.id}: isCheckedIn = ${isCheckedIn}`);
            
            if (isCheckedIn === false) {
                console.log(`  > Activando conductor ${driver.id} en sucursal ${driver.branch}...`);
                const updateRes = client.checkInDriver(driver.id, driver.branch, sessionId);
                
                if (updateRes.status === 200 || updateRes.status === 201) {
                     console.log(`  > [Éxito] Conductor ${driver.id} activado correctamente.`);
                } else {
                     console.log(`  > [Aviso] Check-in Status: ${updateRes.status}`);
                }
            }

            // 4. Telemetría Fase 1: < 5 metros de la sucursal para disponibilidad inmediata
            const baseCoord = BRANCH_COORDS[driver.branch] || { latitude: 14.799631, longitude: -90.197498 };
            const nearbyCoord = getBranchNearbyLocation(baseCoord.latitude, baseCoord.longitude, 5);
            client.updateDriverLocation(driver.id, nearbyCoord.latitude, nearbyCoord.longitude, null, 'active');
            console.log(`  > [GPS] Conductor ${driver.id} posicionado a <5m de sucursal ${driver.branch} (${nearbyCoord.latitude}, ${nearbyCoord.longitude})`);
        } else {
            console.log(`- [Error] No se pudo obtener el estado del conductor ${driver.id}. Status: ${res.status}`);
        }
    }
    
    console.log("=== Proceso finalizado ===");
}
