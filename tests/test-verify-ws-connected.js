import ws from 'k6/ws';
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Environments } from '../config/environments.js';
import { ApiClient } from '../src/clients/apiClient.js';

export const options = {
    vus: 2,
    duration: '20s',
};

const drivers = [
    { id: 339, branch: 133 },
    { id: 340, branch: 133 }
];

export default function () {
    const vuId = __VU;
    const driver = drivers[vuId - 1] || drivers[0];

    const client = new ApiClient();
    const directUrl = Environments.DRIVER_SERVICE_DIRECT_URL || 'https://driver-service-578126443434.us-central1.run.app';
    const wsBaseUrl = directUrl.replace('https://', 'wss://').replace('http://', 'ws://');
    const wsUrl = `${wsBaseUrl}/socket.io/?EIO=4&transport=websocket&driverId=${driver.id}`;

    console.log(`[VU ${vuId}] Conectando WS para driver ${driver.id}...`);

    const res = ws.connect(wsUrl, {}, function (socket) {
        socket.on('open', () => {
            console.log(`[VU ${vuId}] WebSocket abierto para driver ${driver.id}`);
        });

        socket.on('message', (data) => {
            if (data.startsWith('0')) {
                socket.send('40/drivers,');
            } else if (data.startsWith('40/drivers')) {
                console.log(`[VU ${vuId}] Driver ${driver.id} unido al namespace /drivers exitosamente!`);
            } else if (data === '2') {
                socket.send('3');
            }
        });

        // A los 5 segundos de conexión activa, consultar la API para ver si aparece en connected y available
        socket.setTimeout(function () {
            const connRes = http.get(`${client.baseUrl}/driver/drivers/connected`, { headers: client.defaultHeaders });
            console.log(`[VU ${vuId}] /drivers/connected body: ${connRes.body}`);

            const availRes = http.get(`${client.baseUrl}/driver/drivers/assignment-available/order/72022`, { headers: client.defaultHeaders });
            if (availRes.status === 200) {
                const list = availRes.json();
                const dInfo = list.find(d => d.id === driver.id);
                if (dInfo) {
                    console.log(`[VU ${vuId}] DRIVER ${driver.id} EN MODAL: available=${dInfo.available}, active=${dInfo.active}, block_reason=${dInfo.assignment_block_reason}`);
                }
            }
        }, 5000);

        socket.setTimeout(function () {
            socket.close();
        }, 15000);
    });

    check(res, {
        'WebSocket 101 Switching Protocols': (r) => r && r.status === 101,
    });
}
