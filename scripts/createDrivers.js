import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Cargar configuración desde env.conf
const envPath = path.join(__dirname, '../env.conf');
let envFile = '';
try {
    envFile = fs.readFileSync(envPath, 'utf8');
} catch (e) {
    console.error("No se encontró el archivo env.conf");
    process.exit(1);
}

const envVars = envFile.split('\n').reduce((acc, line) => {
    const match = line.trim().match(/^(.*?)=(.*)$/);
    if (match) acc[match[1]] = match[2];
    return acc;
}, {});

const token = envVars['ACCESS_TOKEN'];
const gatewayUrl = envVars['GATEWAY_URL'] || 'https://dev.api.sv.gonau.com';

if (!token) {
    console.error("No se encontró ACCESS_TOKEN en env.conf");
    process.exit(1);
}

// 2. Parámetros de ejecución (por consola: node scripts/createDrivers.js --perBranch=5)
const args = process.argv.slice(2);
let perBranch = 5; // Default: 5 conductores por sucursal (20 en total)

args.forEach(arg => {
    if (arg.startsWith('--perBranch=')) {
        perBranch = parseInt(arg.split('=')[1], 10);
    }
});

const branches = [
    { id: 133, name: 'TEST Douglas (DLTEST-01)' },
    { id: 137, name: 'TEST Douglas 1 (DLTEST-02)' },
    { id: 139, name: 'Test Douglas 2 (DLTEST-03)' },
    { id: 140, name: 'Test Douglas 3 (DLTEST-04)' }
];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Helper para crear un conductor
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
                        resolve({ success: true, id: driverId, data: json });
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
    console.log(`=======================================================`);
    console.log(` Iniciando creación masiva de conductores`);
    console.log(` Cantidad por sucursal: ${perBranch}`);
    console.log(` Total estimado: ${perBranch * branches.length} conductores`);
    console.log(`=======================================================\n`);

    const driversFile = path.join(__dirname, '../data/drivers.json');
    let existingDrivers = [];
    try {
        if (fs.existsSync(driversFile)) {
            existingDrivers = JSON.parse(fs.readFileSync(driversFile, 'utf8'));
        }
    } catch (e) {
        existingDrivers = [];
    }

    const createdDrivers = [...existingDrivers];
    let totalSuccess = 0;
    let totalFailed = 0;

    for (const branch of branches) {
        console.log(`\n▶ Creando ${perBranch} conductores para Sucursal ${branch.id} [${branch.name}]...`);

        for (let i = 1; i <= perBranch; i++) {
            const timestamp = Date.now().toString().slice(-6);
            const randomSuffix = Math.floor(1000 + Math.random() * 9000);
            
            // Generación de valores únicos
            const uniqueDoc = `2026${branch.id}${timestamp}${randomSuffix}`.slice(0, 13);
            const uniqueEmail = `driver_${branch.id}_${timestamp}_${randomSuffix}@testmail.com`;
            const uniquePhone = `502${Math.floor(20000000 + Math.random() * 70000000)}`;

            const payload = {
                active: false,
                address: `Avenida Principal Sucursal ${branch.id}, Zona 1`,
                available: false,
                branch_id: branch.id,
                document: uniqueDoc,
                email: uniqueEmail,
                name: `Piloto S${branch.id} #${i}-${randomSuffix}`,
                phone: uniquePhone,
                vehicle_type: "moto",
                worker_type: "full-time"
            };

            const result = await createDriver(payload);

            if (result.success) {
                totalSuccess++;
                console.log(`  ✓ [ID: ${result.id}] Creado: ${payload.name} | Email: ${payload.email}`);
                createdDrivers.push({
                    id: result.id,
                    branch: branch.id,
                    name: payload.name,
                    email: payload.email,
                    phone: payload.phone
                });
            } else {
                totalFailed++;
                console.error(`  ✗ Error creando piloto #${i}: Status ${result.status} - ${result.error}`);
            }

            // Pausa de 300ms entre llamadas para no saturar Auth0 ni la API
            await sleep(300);
        }
    }

    // Guardar lista completa en data/drivers.json
    fs.writeFileSync(driversFile, JSON.stringify(createdDrivers, null, 2));

    console.log(`\n=======================================================`);
    console.log(` Proceso terminado:`);
    console.log(` Éxitos: ${totalSuccess}`);
    console.log(` Fallos: ${totalFailed}`);
    console.log(` Archivo guardado en: data/drivers.json (Total registros: ${createdDrivers.length})`);
    console.log(`=======================================================`);
};

run();
