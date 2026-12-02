import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';
import { ApiClient } from '../src/clients/apiClient.js';
import { generateReport } from '../src/helpers/reporter.js';

export const options = {
    scenarios: {
        // Escenario 1: Clientes generando órdenes (10,000 en 1 hora = ~167 por minuto)
        customers_creating_orders: {
            executor: 'constant-arrival-rate',
            rate: 167, // 167 órdenes por minuto
            timeUnit: '1m',
            duration: '1h',
            preAllocatedVUs: 20, 
            maxVUs: 100,
            exec: 'customerScenario'
        },
        // Escenario 2: NEU procesando órdenes
        neu_processing_orders: {
            executor: 'constant-arrival-rate',
            rate: 4, // 4 lotes por minuto (1 cada 15 segs). Menos estrés al GET, pero barren de a 100 órdenes.
            timeUnit: '1m',
            duration: '1h05m',
            gracefulStop: '7m', 
            preAllocatedVUs: 20, // 4 VUs/minuto * 5 minutos = 20 VUs concurrentes estables
            maxVUs: 50,
            exec: 'neuScenario'
        },
        // Escenario 3: Cancelaciones (10 órdenes cada 10 minutos)
        cancel_orders: {
            executor: 'constant-arrival-rate',
            rate: 1, 
            timeUnit: '10m',
            duration: '1h',
            preAllocatedVUs: 1,
            maxVUs: 2,
            exec: 'cancelScenario'
        }
    },
    thresholds: Environments.SLAs,
};

// Función ejecutada por los VUs Clientes
export function customerScenario() {
    mainFlow();
}

// Función ejecutada por los VUs NEU
export function neuScenario() {
    neuFlow();
}

// Función ejecutada para cancelar órdenes
export function cancelScenario() {
    const client = new ApiClient();
    const res = client.getOrdersByStatus('pending', 1, 10);
    const json = res.json();
    if (!json) return;
    const items = json.data || json.items || json;
    if (!Array.isArray(items) || items.length === 0) return;
    
    items.forEach(order => {
        client.cancelOrder(order.id);
    });
}

// Hook de K6 que se ejecuta al finalizar la prueba para generar el reporte
export function handleSummary(data) {
    return generateReport(data, 'reporte_load_test.html');
}
