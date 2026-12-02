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
    console.log(` APAGADO GENERAL DE CONDUCTORES (CHECK-OFF & DRIVER NOT WORKING)`);
    console.log(` Total conductores a desconectar: ${drivers.length}`);
    console.log(`========================================================================\n`);

    const CONCURRENCY = 10;
    let checkedOutOk = 0;
    let alreadyCheckedOut = 0;
    let notWorkingOk = 0;
    let errors = 0;
    let unauthorizedCount = 0;

    for (let i = 0; i < drivers.length; i += CONCURRENCY) {
        const chunk = drivers.slice(i, i + CONCURRENCY);

        await Promise.all(chunk.map(async (driver) => {
            try {
                // 0. Consultar estado actual de check-in
                const statusRes = await requestApi(`/driver/drivers/${driver.id}/check-in-status`, 'GET');
                if (statusRes.status === 401) {
                    unauthorizedCount++;
                    errors++;
                    return;
                }

                // 1. driver_working = false
                const workRes = await requestApi(`/driver/drivers/${driver.id}/driver-working-status`, 'PUT', JSON.stringify({ driver_working: false }));
                if (workRes.status === 200 || workRes.status === 201) {
                    notWorkingOk++;
                }

                // 2. check-out (connected: false) en su sucursal
                const offRes = await requestApi(`/driver/drivers/${driver.id}/check-in/${driver.branch}`, 'PUT', JSON.stringify({ connected: false }));
                if (offRes.status === 200 || offRes.status === 201) {
                    checkedOutOk++;
                } else if (
                    (offRes.raw && (offRes.raw.includes('DRIVER_ALREADY_CHECKED_OUT') || offRes.raw.includes('ya está checked out'))) ||
                    (statusRes.json && statusRes.json.isCheckedIn === false)
                ) {
                    alreadyCheckedOut++;
                } else {
                    errors++;
                }

                // 3. Opcional: poner available: false mediante PATCH
                await requestApi(`/driver/drivers/${driver.id}`, 'PATCH', JSON.stringify({
                    available: false,
                    driver_working: false
                }));
            } catch (err) {
                errors++;
            }
        }));

        if (unauthorizedCount > 0) {
            console.error(`\n[ERROR CRÍTICO] La API devolvió 401 Unauthorized. El ACCESS_TOKEN en env.conf ha expirado o es inválido.`);
            process.exit(1);
        }

        const processed = Math.min(i + CONCURRENCY, drivers.length);
        console.log(`[Progreso] ${processed}/${drivers.length} conductores apagados (Check-out nuevo: ${checkedOutOk}, Ya estaban fuera: ${alreadyCheckedOut}, Working false: ${notWorkingOk}, Errores: ${errors})`);
        await sleep(150);
    }

    console.log(`\n========================================================================`);
    console.log(` RESUMEN DE APAGADO DE CONDUCTORES`);
    console.log(` - Check-out exitosos:     ${checkedOutOk}`);
    console.log(` - Ya estaban checked-out: ${alreadyCheckedOut}`);
    console.log(` - Driver working off:     ${notWorkingOk}`);
    console.log(` - Errores:                ${errors}`);
    console.log(` - Total desconectados:    ${checkedOutOk + alreadyCheckedOut} de ${drivers.length}`);
    console.log(`========================================================================\n`);
}

main();
