import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';
import { driverWebSocketFlow, getSelectedDriversForWs } from '../src/flows/driverWebSocketFlow.js';
import { generateReport } from '../src/helpers/reporter.js';

// Parámetros de la prueba: ~8,000 órdenes inyectadas en 45 min + 20 min de drenaje (65 min total)
const INJECTION_MINUTES = parseInt(__ENV.INJECTION_MINUTES || '45');
const DRAIN_EXTRA_MINUTES = parseInt(__ENV.DRAIN_EXTRA_MINUTES || '20');
const TOTAL_NEU_MINUTES = INJECTION_MINUTES + DRAIN_EXTRA_MINUTES; // 65m
const DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '50'); // 50 x 4 = 200 conductores
const NEU_SHARDS = parseInt(__ENV.NEU_SHARDS || '32'); // 16 shards en page=1 + 16 shards en page=2
const STEP_SLEEP_SEC = parseInt(__ENV.STEP_SLEEP || '15');

const driversPool = getSelectedDriversForWs(DRIVERS_PER_BRANCH);
const TOTAL_WS_VUS = driversPool.length > 0 ? driversPool.length : DRIVERS_PER_BRANCH * 4;

export const options = {
    scenarios: {
        // Escenario 1: Presencia WebSocket, login móvil, check-in y telemetría GPS escalonada (200 conductores)
        // Escalonamiento de 0.35s/conductor (~70s para conectar los 200 sin tormenta de logins)
        driver_websockets: {
            executor: 'constant-vus',
            vus: TOTAL_WS_VUS,
            duration: `${TOTAL_NEU_MINUTES + 2}m`,
            exec: 'driverWebSocketScenario',
            startTime: '0s',
            gracefulStop: '15s'
        },

        // Escenario 2: Clientes generando ~8,000 órdenes en 45 minutos (~3.02 órd/s pico)
        // 2m rampa (50 -> 181/min = ~231 órd) + 43m sostenido (181/min = ~7,783 órd) = ~8,014 órdenes
        customers_creating_orders: {
            executor: 'ramping-arrival-rate',
            startRate: 50,
            timeUnit: '1m',
            stages: [
                { target: 181, duration: '2m' },
                { target: 181, duration: `${Math.max(1, INJECTION_MINUTES - 2)}m` },
            ],
            preAllocatedVUs: 80,
            maxVUs: 200,
            exec: 'customerScenario',
            startTime: '85s' // Espera a que los 200 conductores completen su login y check-in escalonado (~70s)
        },

        // Escenario 3: Cocina y despacho NEU con Sharding en 2 páginas (32 shards = 200 órd/min de techo)
        // Corre durante 65 minutos (45m de inyección + 20m dedicados de drenaje)
        neu_processing_orders: {
            executor: 'constant-vus',
            vus: NEU_SHARDS,
            duration: `${TOTAL_NEU_MINUTES}m`,
            gracefulStop: '3m',
            exec: 'neuScenario',
            startTime: '95s'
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
    return generateReport(data, 'reporte_8000_ordenes_1h.html');
}
