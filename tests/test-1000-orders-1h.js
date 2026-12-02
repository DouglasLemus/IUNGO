import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';
import { driverCheckinFlow } from '../src/flows/driverCheckinFlow.js';
import { driverWebSocketFlow, selectedDriversForWs } from '../src/flows/driverWebSocketFlow.js';
import { generateReport } from '../src/helpers/reporter.js';

// Parámetros de la prueba: 1,000 órdenes distribuidas a lo largo de 1 hora (60 minutos)
const TARGET_ORDERS = parseInt(__ENV.ORDERS || '1000');
const DURATION_MINUTES = parseInt(__ENV.DURATION_MINUTES || '60');
const DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '10');

// Tasa de inyección: 1,000 órdenes en 60 minutos (~16.67 órdenes por minuto)
const ORDER_RATE = TARGET_ORDERS; // 1,000 por hora
const ORDER_TIME_UNIT = `${DURATION_MINUTES}m`; // 60m

// Frecuencia de drenaje de cocina: 6 barridos por minuto (1 barrido cada 10s = 360 lotes en la hora)
// Permite drenar 16.67 órdenes/min con lotes pequeños y balanceados sin saturar
const DRAIN_RATE = parseInt(__ENV.DRAIN_RATE || '6');

// Flota de conductores para WebSocket: 10 por sucursal = 40 conductores
const TOTAL_WS_DRIVERS = DRIVERS_PER_BRANCH * 4;

export const options = {
    scenarios: {
        // Escenario 1: Alta y check-in de conductores (10 por sucursal = 40 conductores)
        // Se ejecuta al inicio en t=0s para dejar la flota completa lista antes de inyectar pedidos
        driver_setup: {
            executor: 'shared-iterations',
            vus: 1,
            iterations: 1,
            maxDuration: '5m',
            exec: 'driverScenario',
            startTime: '0s'
        },

        // Escenario 2: Clientes generando exactamente 1,000 órdenes distribuidas uniformemente en 1 hora
        customers_creating_orders: {
            executor: 'constant-arrival-rate',
            rate: ORDER_RATE,
            timeUnit: ORDER_TIME_UNIT,
            duration: `${DURATION_MINUTES}m`,
            preAllocatedVUs: 15,
            maxVUs: 35,
            exec: 'customerScenario',
            startTime: '30s' // Arranca a los 30 segundos una vez el setup de drivers esté activo
        },

        // Escenario 3: Cocina y asignación NEU procesando los pedidos continuamente
        neu_processing_orders: {
            executor: 'constant-arrival-rate',
            rate: DRAIN_RATE,
            timeUnit: '1m',
            duration: `${DURATION_MINUTES}m`,
            gracefulStop: '5m', // Colchón de 5 minutos al final para completar las últimas órdenes
            preAllocatedVUs: 15,
            maxVUs: 35,
            exec: 'neuScenario',
            startTime: '45s' // Arranca tras las primeras órdenes
        },

        // Escenario 4: Mantenimiento de presencia y conexión WebSocket activa para cada conductor
        // Mantiene 40 conexiones WebSocket simultáneas (10 por sucursal) respondiendo ping/pong
        // para garantizar que los conductores permanezcan ONLINE y asignables durante toda la prueba
        driver_websockets: {
            executor: 'constant-vus',
            vus: selectedDriversForWs.length > 0 ? selectedDriversForWs.length : TOTAL_WS_DRIVERS,
            duration: `${DURATION_MINUTES}m`,
            exec: 'driverWebSocketScenario',
            startTime: '10s', // Arranca una vez iniciado el setup de conductores
            gracefulStop: '10s'
        }
    },
    thresholds: Environments.SLAs,
};

export function driverScenario() {
    console.log(`[Setup] Iniciando activación de conductores (${DRIVERS_PER_BRANCH} por sucursal = ${DRIVERS_PER_BRANCH * 4} total)...`);
    driverCheckinFlow();
}

export function driverWebSocketScenario() {
    driverWebSocketFlow();
}

export function customerScenario() {
    mainFlow();
}

export function neuScenario() {
    neuFlow();
}

export function handleSummary(data) {
    return generateReport(data, 'reporte_1000_ordenes_1h.html');
}
