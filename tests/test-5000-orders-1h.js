import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';
import { driverWebSocketFlow, getSelectedDriversForWs } from '../src/flows/driverWebSocketFlow.js';
import { generateReport } from '../src/helpers/reporter.js';

// Parámetros de la prueba: ~5,000 órdenes inyectadas en 45 min + 20 min de drenaje (65 min total)
const INJECTION_MINUTES = parseInt(__ENV.INJECTION_MINUTES || '45');
const DRAIN_EXTRA_MINUTES = parseInt(__ENV.DRAIN_EXTRA_MINUTES || '20');
const TOTAL_NEU_MINUTES = INJECTION_MINUTES + DRAIN_EXTRA_MINUTES; // 65m
const DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '35');
const NEU_SHARDS = parseInt(__ENV.NEU_SHARDS || '24'); // 12 shards en page=1 + 12 shards en page=2
const STEP_SLEEP_SEC = parseInt(__ENV.STEP_SLEEP || '15');

const driversPool = getSelectedDriversForWs(DRIVERS_PER_BRANCH);
const TOTAL_WS_VUS = driversPool.length > 0 ? driversPool.length : DRIVERS_PER_BRANCH * 4;

export const options = {
    scenarios: {
        // Escenario 1: Presencia WebSocket, login móvil, check-in y telemetría GPS escalonada (140 conductores)
        // Cubre toda la ventana de inyección (45m) + drenaje (20m) = 66m
        driver_websockets: {
            executor: 'constant-vus',
            vus: TOTAL_WS_VUS,
            duration: `${TOTAL_NEU_MINUTES + 1}m`,
            exec: 'driverWebSocketScenario',
            startTime: '0s',
            gracefulStop: '15s'
        },

        // Escenario 2: Clientes generando ~5,000 órdenes en 45 minutos
        // 2m rampa (35 -> 113/min = ~148 órd) + 43m sostenido (113/min = ~4,859 órd) = ~5,007 órdenes
        customers_creating_orders: {
            executor: 'ramping-arrival-rate',
            startRate: 35,
            timeUnit: '1m',
            stages: [
                { target: 113, duration: '2m' },
                { target: 113, duration: `${Math.max(1, INJECTION_MINUTES - 2)}m` },
            ],
            preAllocatedVUs: 55,
            maxVUs: 140,
            exec: 'customerScenario',
            startTime: '65s' // Espera a que los 140 conductores completen su login y check-in escalonado
        },

        // Escenario 3: Cocina y despacho NEU con Sharding en 2 páginas (24 shards = 200 órd/min de techo)
        // Corre durante 65 minutos (45m de inyección + 20m dedicados de drenaje)
        neu_processing_orders: {
            executor: 'constant-vus',
            vus: NEU_SHARDS,
            duration: `${TOTAL_NEU_MINUTES}m`,
            gracefulStop: '3m',
            exec: 'neuScenario',
            startTime: '75s'
        }
    },
    thresholds: Environments.SLAs,
};

export function driverWebSocketScenario() {
    driverWebSocketFlow(DRIVERS_PER_BRANCH, 0.35);
}

export function customerScenario() {
    mainFlow();
}

export function neuScenario() {
    neuFlow(NEU_SHARDS, STEP_SLEEP_SEC, 2);
}

export function handleSummary(data) {
    return generateReport(data, 'reporte_5000_ordenes_1h.html');
}
