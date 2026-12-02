import ws from 'k6/ws';
import http from 'k6/http';
import { check } from 'k6';

export const options = {
    vus: 1,
    duration: '5s',
};

export default function () {
    const url = 'wss://driver-service-578126443434.us-central1.run.app/socket.io/?EIO=4&transport=websocket&driverId=330';
    ws.connect(url, {}, function (socket) {
        socket.on('open', () => {
            console.log('WS Open');
        });
        socket.on('message', (data) => {
            if (data.startsWith('0')) socket.send('40/drivers,');
            if (data === '2') socket.send('3');
        });
        socket.setInterval(() => {
            console.log('Interval tick');
        }, 1000);
        socket.setTimeout(() => {
            socket.close();
        }, 4000);
    });
}
