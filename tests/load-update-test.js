import { sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Environments } from '../config/environments.js';
import { updateFlow } from '../src/flows/updateFlow.js';

// Cargar la data de forma compartida entre VUs
const orderIds = new SharedArray('orderIds', function () {
    return JSON.parse(open('../data/orderIds.json'));
});

export const options = {
    // Como queremos actualizar todos al mismo tiempo, asignamos 1 VU por cada ID
    // 33 IDs = 33 VUs. Iterations = 33 asegura que se ejecute exactamente 1 vez por VU.
    vus: orderIds.length,
    iterations: orderIds.length,
    thresholds: Environments.SLAs,
};

export default function () {
    // Obtenemos el índice basado en el ID del VU (1-indexed en k6)
    // El VU 1 tomará el índice 0, VU 2 el índice 1, etc.
    const index = exec.vu.idInTest - 1;
    
    // Validar por seguridad que el índice exista en el array
    if (index >= 0 && index < orderIds.length) {
        const orderId = orderIds[index];
        
        // Ejecuta el flujo de actualización para ese orderId específico
        updateFlow(orderId, 105);
    }
}
