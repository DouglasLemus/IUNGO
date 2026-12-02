import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Environments } from '../config/environments.js';
import { updateFlow } from '../src/flows/updateFlow.js';

// Cargar la data de forma compartida
const orderIds = new SharedArray('orderIds', function () {
    return JSON.parse(open('../data/orderIds.json'));
});

export const options = {
    // Stress Test: Escalar hasta estresar el sistema.
    // Nota: Como tenemos IDs limitados (33), los VUs elegirán IDs al azar. 
    // Esto podría causar colisiones lógicas en negocio (actualizar un estado que ya está 'completed'),
    // pero es útil para medir la capacidad de procesamiento del servidor.
    stages: [
        { duration: '1m', target: 50 },  // Rampa a 50 VUs
        { duration: '2m', target: 50 },  // Mantenimiento
        { duration: '1m', target: 100 }, // Rampa de estrés a 100 VUs
        { duration: '2m', target: 100 }, // Mantenimiento de estrés
        { duration: '1m', target: 0 },   // Cool down
    ],
    thresholds: Environments.SLAs,
};

export default function () {
    if (orderIds.length > 0) {
        // Elegir un ID al azar de la lista disponible
        const randomIndex = Math.floor(Math.random() * orderIds.length);
        const orderId = orderIds[randomIndex];
        
        updateFlow(orderId, 105);
    }
    
    // Pequeño sleep adicional entre ciclos completos de un VU para no spamear sin control
    sleep(1);
}
