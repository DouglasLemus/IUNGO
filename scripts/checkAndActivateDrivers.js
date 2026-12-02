import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cargar configuración
const envPath = path.join(__dirname, '../env.conf');
const envFile = fs.readFileSync(envPath, 'utf8');
const envVars = envFile.split('\n').reduce((acc, line) => {
    const match = line.trim().match(/^(.*?)=(.*)$/);
    if (match) acc[match[1]] = match[2];
    return acc;
}, {});

const token = envVars['ACCESS_TOKEN'];
const gatewayUrl = envVars['GATEWAY_URL'] || 'https://dev.api.sv.gonau.com';

const driversFile = path.join(__dirname, '../data/drivers.json');
let drivers = [];
try {
    drivers = JSON.parse(fs.readFileSync(driversFile, 'utf8'));
} catch (e) {
    console.error("Error leyendo drivers.json:", e.message);
    process.exit(1);
}

function requestApi(path, method = 'GET', body = null) {
    return new Promise((resolve) => {
        const url = new URL(gatewayUrl + path);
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
    console.log(`=======================================================`);
    console.log(` Iniciando verificación y activación de conductores`);
    console.log(` Total conductores registrados en archivo: ${drivers.length}`);
    console.log(`=======================================================\n`);

    let alreadyActive = 0;
    let activatedNow = 0;
    let failed = 0;
    const CONCURRENCY = 5;

    // Procesar en lotes con concurrencia controlada para no saturar la API
    for (let i = 0; i < drivers.length; i += CONCURRENCY) {
        const chunk = drivers.slice(i, i + CONCURRENCY);
        
        await Promise.all(chunk.map(async (driver) => {
            try {
                // 1. Consultar estado actual
                const statusRes = await requestApi(`/driver/drivers/${driver.id}/check-in-status`);
                const isCheckedIn = statusRes.json && statusRes.json.isCheckedIn === true;

                if (isCheckedIn) {
                    alreadyActive++;
                    console.log(`[OK Activo] Conductor ID ${driver.id} (${driver.name}) ya está activo en sucursal ${driver.branch}`);
                    return;
                }

                // 2. Si no está activo: poner driver_working = true
                await requestApi(`/driver/drivers/${driver.id}/driver-working-status`, 'PUT', JSON.stringify({ driver_working: true }));

                // 3. Hacer check-in en su sucursal
                const checkInRes = await requestApi(`/driver/drivers/${driver.id}/check-in/${driver.branch}`, 'PUT', JSON.stringify({ connected: true }));
                
                if (checkInRes.status === 200 || checkInRes.status === 201 || (checkInRes.raw && checkInRes.raw.includes('DRIVER_ALREADY_CHECKED_IN'))) {
                    activatedNow++;
                    console.log(`[✓ Activado] Conductor ID ${driver.id} (${driver.name}) activado exitosamente en sucursal ${driver.branch}`);
                } else {
                    failed++;
                    console.log(`[✗ Error] Conductor ID ${driver.id} (${driver.name}) falló check-in: Status ${checkInRes.status} -> ${checkInRes.raw}`);
                }
            } catch (err) {
                failed++;
                console.log(`[✗ Excepción] Conductor ID ${driver.id}: ${err.message}`);
            }
        }));

        await sleep(400); // Pausa breve entre lotes
    }

    console.log(`\n=======================================================`);
    console.log(` Resumen final:`);
    console.log(` - Ya estaban activos: ${alreadyActive}`);
    console.log(` - Activados ahora:    ${activatedNow}`);
    console.log(` - Fallidos:           ${failed}`);
    console.log(` - Total procesados:   ${drivers.length}`);
    console.log(`=======================================================`);
}

main();
