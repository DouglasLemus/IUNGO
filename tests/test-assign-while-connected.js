import ws from 'k6/ws';
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Environments } from '../config/environments.js';
import { ApiClient } from '../src/clients/apiClient.js';

export const options = {
    vus: 1,
    duration: '15s',
};

export default function () {
    const client = new ApiClient();
    const directUrl = Environments.DRIVER_SERVICE_DIRECT_URL || 'https://driver-service-578126443434.us-central1.run.app';
    const wsBaseUrl = directUrl.replace('https://', 'wss://').replace('http://', 'ws://');
    const wsUrl = `${wsBaseUrl}/socket.io/?EIO=4&transport=websocket&driverId=339`;

    console.log('[Test] Conectando WS para driver 339...');

    ws.connect(wsUrl, {}, function (socket) {
        socket.on('open', () => {
            console.log('[Test] WebSocket abierto para driver 339');
        });

        socket.on('message', (data) => {
            if (data.startsWith('0')) {
                socket.send('40/drivers,');
            } else if (data.startsWith('40/drivers')) {
                console.log('[Test] Driver 339 unido al namespace /drivers exitosamente!');
            } else if (data === '2') {
                socket.send('3');
            }
        });

        // A los 3 segundos de estar 100% conectado en /drivers, intentar la asignación manual
        socket.setTimeout(function () {
            // Verificar si aparece en /drivers/connected
            const connRes = http.get(`${client.baseUrl}/driver/drivers/connected`, { headers: client.defaultHeaders });
            console.log(`[Test] /drivers/connected: ${connRes.body}`);

            // Intentar asignación manual
            const payload = JSON.stringify({
                order_id: 72022,
                driver_id: 339,
                user_id: 105
            });

            const assignRes = http.post(`${client.baseUrl}/assignment/assignments/manual`, payload, {
                headers: client.defaultHeaders
            });

            console.log(`[Test] Manual Assign Status: ${assignRes.status} - Body: ${assignRes.body}`);

            // Verificar también availability en modal
            const availRes = http.get(`${client.baseUrl}/driver/drivers/assignment-available/order/72022`, {
                headers: client.defaultHeaders
            });
            if (availRes.status === 200) {
                const list = availRes.json();
                const d = list.find(item => item.id === 339);
                if (d) {
                    console.log(`[Test] Driver 339 en modal: available=${d.available}, block_reason=${d.assignment_block_reason}`);
                }
            }
        }, 3000);

        socket.setTimeout(function () {
            socket.close();
        }, 10000);
    });
}
