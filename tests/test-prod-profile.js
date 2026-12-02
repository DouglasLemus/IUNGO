import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';
import { driverWebSocketFlow, getSelectedDriversForWs } from '../src/flows/driverWebSocketFlow.js';
import { generateReport } from '../src/helpers/reporter.js';

/**
 * Simulación del Perfil Real de Producción (05:00 a 23:00 = 18 horas)
 * Basado en las 3 gráficas operativas:
 *  - Imagen 1: Curva de drivers conectados (pico 729 a las 13:00)
 *  - Imagen 2: Curva de órdenes por hora (pico ~1,840 a las 13:00)
 *  - Imagen 3: Distribución de tiempos de entrega (promedio ponderado ~25.5 min)
 *
 * Modos de ejecución:
 *  - Día completo real (18h):  k6 run tests/test-prod-profile.js
 *  - Comprimido en 3h (10m/h): k6 run -e STAGE_MINUTES=10 tests/test-prod-profile.js
 *  - Comprimido en 1h (3m/h):  k6 run -e STAGE_MINUTES=3 tests/test-prod-profile.js
 */

const STAGE_MINUTES = parseInt(__ENV.STAGE_MINUTES || '60'); // 60m = 18h reales; 10m = 3h; 3m = 54m
const MAX_DEV_DRIVERS_PER_BRANCH = parseInt(__ENV.DRIVERS_PER_BRANCH || '60'); // data/drivers.json tiene ~60/sucursal (240 total)
const driversPool = getSelectedDriversForWs(MAX_DEV_DRIVERS_PER_BRANCH);
const MAX_AVAILABLE_DRIVERS = driversPool.length > 0 ? driversPool.length : 240;

// Curva horaria real de drivers (Imagen 1: 05:00 -> 23:00)
const PROD_DRIVERS_BY_HOUR = [
    { hour: '05:00', prodDrivers: 0,   ordersPerHour: 0 },
    { hour: '06:00', prodDrivers: 87,  ordersPerHour: 172 },
    { hour: '07:00', prodDrivers: 289, ordersPerHour: 710 },
    { hour: '08:00', prodDrivers: 417, ordersPerHour: 1305 },
    { hour: '09:00', prodDrivers: 468, ordersPerHour: 1360 },
    { hour: '10:00', prodDrivers: 443, ordersPerHour: 1038 },
    { hour: '11:00', prodDrivers: 379, ordersPerHour: 744 },
    { hour: '12:00', prodDrivers: 597, ordersPerHour: 1319 },
    { hour: '13:00', prodDrivers: 729, ordersPerHour: 1840 }, // Pico máximo del día
    { hour: '14:00', prodDrivers: 648, ordersPerHour: 1456 },
    { hour: '15:00', prodDrivers: 495, ordersPerHour: 1037 },
    { hour: '16:00', prodDrivers: 396, ordersPerHour: 745 },
    { hour: '17:00', prodDrivers: 370, ordersPerHour: 731 },
    { hour: '18:00', prodDrivers: 467, ordersPerHour: 1082 },
    { hour: '19:00', prodDrivers: 491, ordersPerHour: 1310 },
    { hour: '20:00', prodDrivers: 423, ordersPerHour: 1145 },
    { hour: '21:00', prodDrivers: 253, ordersPerHour: 587 },
    { hour: '22:00', prodDrivers: 2,   ordersPerHour: 31 },
    { hour: '23:00', prodDrivers: 0,   ordersPerHour: 1 },
];

const PEAK_PROD_DRIVERS = 729;
const DRIVER_SCALE = Math.min(1, MAX_AVAILABLE_DRIVERS / PEAK_PROD_DRIVERS);

// Etapas de VUs de conductores escaladas proporcionalmente al máximo disponible en DEV (240)
const driverStages = PROD_DRIVERS_BY_HOUR.slice(1).map((pt) => ({
    target: Math.max(pt.prodDrivers > 0 ? 1 : 0, Math.round(pt.prodDrivers * DRIVER_SCALE)),
    duration: `${STAGE_MINUTES}m`,
}));

// Etapas de tasa de órdenes por minuto (Imagen 2: ordersPerHour / 60)
const orderStages = PROD_DRIVERS_BY_HOUR.slice(1).map((pt) => ({
    target: Math.max(0, Math.round(pt.ordersPerHour / 60)),
    duration: `${STAGE_MINUTES}m`,
}));

const TOTAL_HOURS_SLOTS = PROD_DRIVERS_BY_HOUR.length - 1; // 18 bloques horarios (06:00 a 23:00)
const TOTAL_TEST_MINUTES = TOTAL_HOURS_SLOTS * STAGE_MINUTES;

// Tiempo de entrega (Imagen 3: promedio real ~25.5 min = 1,530s -> stepSleep = 382s).
// Al usar 240 drivers en DEV en vez de 729 (escala 0.33), escalamos el ciclo a ~8.4 min (stepSleep = 125s)
// para conservar exactamente la misma rotación y utilización por driver. Sobreescribible con -e STEP_SLEEP=...
const DEFAULT_STEP_SLEEP = Math.max(15, Math.round(382 * DRIVER_SCALE));
const STEP_SLEEP_SEC = parseInt(__ENV.STEP_SLEEP || String(DEFAULT_STEP_SLEEP));
const NEU_SHARDS = parseInt(__ENV.NEU_SHARDS || '40'); // 20 shards en page=1 + 20 en page=2

export const options = {
    scenarios: {
        // Escenario 1: Curva dinámica de conductores conectados (ramping-vus según Imagen 1)
        driver_websockets: {
            executor: 'ramping-vus',
            startVUs: 0,
            stages: driverStages,
            gracefulRampDown: '30s',
            exec: 'driverWebSocketScenario',
            startTime: '0s'
        },

        // Escenario 2: Curva dinámica de órdenes por minuto (ramping-arrival-rate según Imagen 2)
        customers_creating_orders: {
            executor: 'ramping-arrival-rate',
            startRate: 0,
            timeUnit: '1m',
            stages: orderStages,
            preAllocatedVUs: 20,
            maxVUs: 80,
            exec: 'customerScenario',
            startTime: '15s'
        },

        // Escenario 3: Cocina y despacho NEU siguiendo la distribución de tiempos de entrega (Imagen 3)
        neu_processing_orders: {
            executor: 'constant-vus',
            vus: NEU_SHARDS,
            duration: `${TOTAL_TEST_MINUTES}m`,
            gracefulStop: '10m',
            exec: 'neuScenario',
            startTime: '20s'
        }
    },
    thresholds: Environments.SLAs,
};

export function driverWebSocketScenario() {
    driverWebSocketFlow(MAX_DEV_DRIVERS_PER_BRANCH, 0.25);
}

export function customerScenario() {
    mainFlow();
}

export function neuScenario() {
    neuFlow(NEU_SHARDS, STEP_SLEEP_SEC, 2);
}

export function handleSummary(data) {
    return generateReport(data, 'reporte_perfil_produccion.html');
}
