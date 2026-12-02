import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Cargar configuración desde env.conf
const envPath = path.join(__dirname, '../env.conf');
const envFile = fs.readFileSync(envPath, 'utf8');
const envVars = envFile.split('\n').reduce((acc, line) => {
    const match = line.trim().match(/^(.*?)=(.*)$/);
    if (match) acc[match[1]] = match[2];
    return acc;
}, {});

const token = envVars['ACCESS_TOKEN'];
const gatewayUrl = envVars['GATEWAY_URL'] || 'https://dev.api.sv.gonau.com';

// 2. Cargar lista de conductores
const driversFile = path.join(__dirname, '../data/drivers.json');
let drivers = [];
try {
    drivers = JSON.parse(fs.readFileSync(driversFile, 'utf8'));
} catch (e) {
    console.error("Error leyendo drivers.json:", e.message);
    process.exit(1);
}

// Coordenadas base por sucursal
const branchCoordinates = {
    133: { latitude: 14.799631, longitude: -90.197498 }, // DLTEST-01
    137: { latitude: 14.802990, longitude: -90.192700 }, // DLTEST-02
    139: { latitude: 14.794805, longitude: -90.197334 }, // DLTEST-03
    140: { latitude: 14.787385, longitude: -90.198478 }  // DLTEST-04
};

function requestApi(apiPath, method = 'GET', body = null) {
    return new Promise((resolve) => {
        const url = new URL(gatewayUrl + apiPath);
        const req = https.request({
            hostname: url.hostname,
            path: url.pathname + url.search,
            method,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                let parsed = null;
                try { parsed = JSON.parse(data); } catch (e) {}
                resolve({ status: res.statusCode, raw: data, json: parsed });
            });
        });

        req.on('error', (e) => resolve({ error: e.message, status: 0 }));
        if (body) req.write(body);
        req.end();
    });
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
    console.log(`========================================================================`);
    console.log(` CICLO COMPLETO DE CONDUCTORES: CHECK-OFF ➔ CHECK-IN ➔ PING GPS`);
    console.log(` Total conductores a procesar: ${drivers.length}`);
    console.log(`========================================================================\n`);

    const CONCURRENCY = 8;
    let checkOffOk = 0;
    let checkInOk = 0;
    let pingOk = 0;
    let errors = 0;

    for (let i = 0; i < drivers.length; i += CONCURRENCY) {
        const chunk = drivers.slice(i, i + CONCURRENCY);

        await Promise.all(chunk.map(async (driver) => {
            try {
                const branchCoord = branchCoordinates[driver.branch] || { latitude: 14.799631, longitude: -90.197498 };

                // PASO 1: Check-off (desconectar de la sucursal y apagar working status)
                await requestApi(`/driver/drivers/${driver.id}/driver-working-status`, 'PUT', JSON.stringify({ driver_working: false }));
                const offRes = await requestApi(`/driver/drivers/${driver.id}/check-in/${driver.branch}`, 'PUT', JSON.stringify({ connected: false }));
                if (offRes.status === 200 || offRes.status === 201 || (offRes.raw && offRes.raw.includes('DRIVER_ALREADY_CHECKED_OUT'))) {
                    checkOffOk++;
                }

                // Pequeña pausa de transición
                await sleep(150);

                // PASO 2: Check-in (activar en la sucursal y encender working status)
                await requestApi(`/driver/drivers/${driver.id}/driver-working-status`, 'PUT', JSON.stringify({ driver_working: true }));
                const inRes = await requestApi(`/driver/drivers/${driver.id}/check-in/${driver.branch}`, 'PUT', JSON.stringify({ connected: true }));
                if (inRes.status === 200 || inRes.status === 201 || (inRes.raw && inRes.raw.includes('DRIVER_ALREADY_CHECKED_IN'))) {
                    checkInOk++;
                }

                // PASO 3: Ping / Actualización GPS telemétrica
                // Añadimos una variación mínima aleatoria (jitter de 10-30 metros) para simular posición real
                const latJitter = (Math.random() - 0.5) * 0.0004;
                const lonJitter = (Math.random() - 0.5) * 0.0004;
                const pingRes = await requestApi(`/driver/drivers/${driver.id}`, 'PATCH', JSON.stringify({
                    location_lat: parseFloat((branchCoord.latitude + latJitter).toFixed(6)),
                    location_lon: parseFloat((branchCoord.longitude + lonJitter).toFixed(6)),
                    active: true,
                    available: true,
                    driver_working: true
                }));

                if (pingRes.status === 200) {
                    pingOk++;
                }
            } catch (err) {
                errors++;
            }
        }));

        const processed = Math.min(i + CONCURRENCY, drivers.length);
        console.log(`[Progreso] ${processed}/${drivers.length} conductores procesados (Off: ${checkOffOk}, In: ${checkInOk}, Ping GPS: ${pingOk})`);
        await sleep(200);
    }

    console.log(`\n========================================================================`);
    console.log(` RESUMEN DE REACTIVACIÓN COMPLETA`);
    console.log(` - Check-off exitosos:  ${checkOffOk}`);
    console.log(` - Check-in exitosos:   ${checkInOk}`);
    console.log(` - Pings GPS aplicados: ${pingOk}`);
    console.log(` - Errores:             ${errors}`);
    console.log(`========================================================================\n`);
}

main();
