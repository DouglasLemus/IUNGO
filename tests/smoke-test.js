import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';

export const options = {
    scenarios: {
        // Escenario 1: Clientes generando exactamente 100 órdenes distribuidas en 1 minuto
        customers_creating_orders: {
            executor: 'constant-arrival-rate',
            rate: 100,
            timeUnit: '1m',
            duration: '1m',
            preAllocatedVUs: 5,
            maxVUs: 20,
            exec: 'customerScenario'
        },
        // Escenario 2: NEU procesando las órdenes
        neu_processing_orders: {
            executor: 'constant-arrival-rate',
            rate: 4, // 4 intentos por minuto (1 cada 15 segs)
            timeUnit: '1m',
            duration: '2m', 
            gracefulStop: '7m', 
            preAllocatedVUs: 10,
            maxVUs: 20,
            exec: 'neuScenario'
        }
    },
    thresholds: Environments.SLAs,
};

export function customerScenario() {
    mainFlow();
}

export function neuScenario() {
    neuFlow();
}

export default function () {
    mainFlow();
}

