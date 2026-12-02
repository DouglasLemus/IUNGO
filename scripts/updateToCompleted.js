import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Cargar el token desde env.conf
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

// 2. Cargar los IDs de data/orderIds.json
const idsPath = path.join(__dirname, '../data/orderIds.json');
let orderIds = [];
try {
    orderIds = JSON.parse(fs.readFileSync(idsPath, 'utf8'));
} catch (e) {
    console.error("No se encontraron órdenes en orderIds.json");
    process.exit(1);
}

// 3. Hacer la petición POST para actualizar a "completed"
const url = `${gatewayUrl}/order/orders/statusupdate`;
const options = {
    method: 'POST',
    headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    }
};

let completedCount = 0;
let errorCount = 0;

const updateOrder = (orderId) => {
    return new Promise((resolve) => {
        const payload = JSON.stringify({
            status: 'completed',
            orderId: orderId,
            userId: 105
        });

        const req = https.request(url, options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200 || res.statusCode === 201) {
                    completedCount++;
                    console.log(`Orden ${orderId} actualizada a completed.`);
                } else {
                    errorCount++;
                    console.error(`Error actualizando orden ${orderId}: ${res.statusCode} - ${data}`);
                }
                resolve();
            });
        });

        req.on('error', (e) => {
            errorCount++;
            console.error(`Error en la petición para la orden ${orderId}: ${e.message}`);
            resolve();
        });

        req.write(payload);
        req.end();
    });
};

const run = async () => {
    console.log(`Actualizando ${orderIds.length} órdenes a 'completed'...`);
    for (const orderId of orderIds) {
        await updateOrder(orderId);
    }
    console.log(`Proceso finalizado. Éxitos: ${completedCount}, Errores: ${errorCount}`);
};

run();
