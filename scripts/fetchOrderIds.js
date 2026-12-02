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

// 2. Hacer la petición GET al API
const url = `${gatewayUrl}/order/orders?page=1&pageSize=100&searchTerm=QADL`;
const options = {
    headers: {
        'Authorization': `Bearer ${token}`
    }
};

https.get(url, options, (res) => {
    let rawData = '';
    res.on('data', (chunk) => { rawData += chunk; });
    res.on('end', () => {
        try {
            const parsedData = JSON.parse(rawData);
            const items = parsedData.data || parsedData.items || parsedData;
            
            // 3. Filtrar las que sean QADL y que NO estén completed
            const filteredOrders = items.filter(order => 
                order.tracking_id && 
                order.tracking_id.includes('QADL-') && 
                order.status !== 'completed'
            );
            
            const ids = filteredOrders.map(o => o.id);
            
            // 4. Guardar en data/orderIds.json
            const outPath = path.join(__dirname, '../data/orderIds.json');
            fs.writeFileSync(outPath, JSON.stringify(ids, null, 4));
            
            console.log(`✅ Pipeline: Se extrajeron ${ids.length} IDs pendientes y se guardaron en orderIds.json.`);
        } catch (e) {
            console.error("Error procesando la respuesta del API", e.message);
        }
    });
}).on('error', (e) => {
    console.error(`Error en la petición: ${e.message}`);
});
