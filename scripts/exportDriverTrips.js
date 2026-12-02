import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
const drivers = JSON.parse(fs.readFileSync(driversFile, 'utf8'));

function req(urlPath) {
    return new Promise((resolve) => {
        const url = new URL(gatewayUrl + urlPath);
        const request = https.request({
            hostname: url.hostname,
            path: url.pathname + url.search,
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, json: JSON.parse(data) });
                } catch (e) {
                    resolve({ status: res.statusCode, data });
                }
            });
        });

        request.on('error', (e) => resolve({ error: e.message }));
        request.end();
    });
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
    console.log(`Extrayendo historial de asignaciones para ${drivers.length} conductores...`);

    const results = [];
    const CONCURRENCY = 10;

    for (let i = 0; i < drivers.length; i += CONCURRENCY) {
        const chunk = drivers.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map(async (driver) => {
            const res = await req(`/assignment/assignments/driver/${driver.id}`);
            if (Array.isArray(res.json) && res.json.length > 0) {
                // Filtramos por la fecha de la prueba de hoy (2026-10-20)
                const todayAssignments = res.json.filter(a => {
                    const d = new Date(a.created_at);
                    return d >= new Date('2026-10-20T13:00:00Z') && d <= new Date('2026-10-20T14:45:00Z');
                });

                if (todayAssignments.length > 0) {
                    // Agrupamos en viajes (pedidos tomados en la misma tanda dentro de 30 segundos)
                    todayAssignments.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
                    
                    const trips = [];
                    let currentTrip = [];

                    for (const a of todayAssignments) {
                        if (currentTrip.length === 0) {
                            currentTrip.push(a);
                        } else {
                            const diff = (new Date(a.created_at) - new Date(currentTrip[0].created_at)) / 1000;
                            if (Math.abs(diff) <= 30) {
                                currentTrip.push(a);
                            } else {
                                trips.push(currentTrip);
                                currentTrip = [a];
                            }
                        }
                    }
                    if (currentTrip.length > 0) trips.push(currentTrip);

                    results.push({
                        driverId: driver.id,
                        driverName: driver.name,
                        branch: driver.branch,
                        totalOrders: todayAssignments.length,
                        tripsCount: trips.length,
                        trips: trips.map((t, idx) => ({
                            tripIndex: idx + 1,
                            orderCount: t.length,
                            orders: t.map(x => x.order_id),
                            trackingIds: t.map(x => x.order && x.order.tracking_id).filter(Boolean),
                            timestamp: t[0].created_at,
                            status: t.every(x => x.status === 'completed' || (x.order && x.order.status === 'completed')) ? 'completed' : 'in_progress'
                        }))
                    });
                }
            }
        }));
        await sleep(200);
        process.stdout.write(`Progreso: ${Math.min(i + CONCURRENCY, drivers.length)}/${drivers.length} conductores\r`);
    }

    console.log(`\nConductores con actividad en la prueba: ${results.length}`);
    fs.writeFileSync(path.join(__dirname, '../data/driver_trips_data.json'), JSON.stringify(results, null, 2));
    console.log(`Datos guardados en data/driver_trips_data.json`);
}

main();
