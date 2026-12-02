import { SharedArray } from 'k6/data';
import { Environments } from '../config/environments.js';
import { updateFlow } from '../src/flows/updateFlow.js';

// Cargar la data de forma compartida
const orderIds = new SharedArray('orderIds', function () {
    return JSON.parse(open('../data/orderIds.json'));
});

export const options = {
    // Smoke Test: 1 solo usuario, 1 sola iteración. 
    // Objetivo: Asegurar que el flujo de actualización funcione de principio a fin sin errores.
    vus: 1,
    iterations: 1,
    thresholds: Environments.SLAs,
};

export default function () {
    // Tomamos el primer ID de la lista para la prueba rápida
    if (orderIds.length > 0) {
        const orderId = orderIds[0];
        updateFlow(orderId, 105);
    }
}
