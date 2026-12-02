import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Cargar token
const envPath = path.join(__dirname, '../env.conf');
const envFile = fs.readFileSync(envPath, 'utf8');
const envVars = envFile.split('\n').reduce((acc, line) => {
    const match = line.trim().match(/^(.*?)=(.*)$/);
    if (match) acc[match[1]] = match[2];
    return acc;
}, {});

const token = envVars['ACCESS_TOKEN'];
const gatewayUrl = envVars['GATEWAY_URL'] || 'https://dev.api.sv.gonau.com';

const TARGET_PER_BRANCH = 20;
const targetBranches = [133, 137, 139, 140];

const driversFile = path.join(__dirname, '../data/drivers.json');
let drivers = [];
try {
    drivers = JSON.parse(fs.readFileSync(driversFile, 'utf8'));
} catch (e) {
    drivers = [];
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const createDriver = (driverData) => {
    return new Promise((resolve) => {
        const urlObj = new URL(`${gatewayUrl}/driver/create-with-invitation`);
        const payload = JSON.stringify(driverData);

        const options = {
            hostname: urlObj.hostname,
            path: urlObj.pathname,
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (res.statusCode === 201 || (json && json.success)) {
                        const driverId = (json.driver && json.driver.id) || json.id;
                        resolve({ success: true, id: driverId });
                    } else {
                        resolve({ success: false, status: res.statusCode, error: data });
                    }
                } catch (e) {
                    resolve({ success: false, status: res.statusCode, error: data });
                }
            });
        });

        req.on('error', (e) => {
            resolve({ success: false, error: e.message });
        });

        req.write(payload);
        req.end();
    });
};

const run = async () => {
    console.log(`=== Creando conductores hasta tener ${TARGET_PER_BRANCH} por sucursal ===`);

    for (const branchId of targetBranches) {
        const currentCount = drivers.filter(d => d.branch === branchId).length;
        const needed = TARGET_PER_BRANCH - currentCount;
        console.log(`\nSucursal ${branchId}: tiene ${currentCount} conductores. Faltan ${needed}.`);

        for (let i = 1; i <= needed; i++) {
            const timestamp = Date.now().toString().slice(-6);
            const randomSuffix = Math.floor(1000 + Math.random() * 9000);
            const uniqueDoc = `2026${branchId}${timestamp}${randomSuffix}`.slice(0, 13);
            const uniqueEmail = `driver_${branchId}_${timestamp}_${randomSuffix}@testmail.com`;
            const uniquePhone = `502${Math.floor(20000000 + Math.random() * 70000000)}`;
            const name = `Piloto S${branchId} #${currentCount + i}`;

            const payload = {
                active: false,
                address: `Avenida Principal Sucursal ${branchId}`,
                available: false,
                branch_id: branchId,
                document: uniqueDoc,
                email: uniqueEmail,
                name: name,
                phone: uniquePhone,
                vehicle_type: "moto",
                worker_type: "full-time"
            };

            const res = await createDriver(payload);
            if (res.success) {
                console.log(`  ✓ [ID: ${res.id}] Creado: ${name}`);
                drivers.push({
                    id: res.id,
                    branch: branchId,
                    name: name,
                    email: uniqueEmail
                });
                fs.writeFileSync(driversFile, JSON.stringify(drivers, null, 2));
            } else {
                console.error(`  ✗ Error creando piloto: ${res.status} ${res.error}`);
            }

            await sleep(800);
        }
    }

    console.log(`\n=== Proceso completado. Total conductores guardados: ${drivers.length} ===`);
};

run();
