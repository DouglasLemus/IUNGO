import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';
import { neuFlow } from '../src/flows/neuFlow.js';
import { generateReport } from '../src/helpers/reporter.js';
import { driverCheckinFlow } from '../src/flows/driverCheckinFlow.js';

// Configuración dinámica y autoescalable de órdenes para pruebas de carga (Soporta desde 1,000 hasta 10,000+ órdenes)
const TARGET_ORDERS = parseInt(__ENV.ORDERS || '3500'); // Por defecto 3,500 órdenes
const CREATION_MINUTES = parseInt(__ENV.CREATION_MINUTES || '40'); // Ventana de inyección de órdenes (minutos)
const TOTAL_DURATION_MINUTES = parseInt(__ENV.TOTAL_DURATION_MINUTES || '60'); // Duración total de la prueba
const ORDER_RATE = Math.round(TARGET_ORDERS / CREATION_MINUTES); // Órdenes por minuto (ej: 88/min para 3.5k, 250/min para 10k)

// Cálculo dinámico para garantizar CERO órdenes pendientes:
// La meta: Drenar a un ritmo superior a la inyección (margen de seguridad del 30%)
// Si entran 5,000 órdenes en 50 min => 100 órdenes/minuto.
// Para drenar 100 órdenes/minuto con lotes promedio de 5 órdenes/lote => se requieren al menos 20 lotes/min.
// Con DRAIN_MARGIN de 1.3 => 26 lotes/min.
const DRAIN_MARGIN = parseFloat(__ENV.DRAIN_MARGIN || '1.35'); // 35% de sobrecapacidad para vaciar la cola
const ORDERS_PER_BATCH_ESTIMATE = parseInt(__ENV.BATCH_SIZE_ESTIMATE || '5'); 
const CALCULATED_DRAIN_RATE = Math.ceil((ORDER_RATE / ORDERS_PER_BATCH_ESTIMATE) * DRAIN_MARGIN);
const DRAIN_RATE = parseInt(__ENV.DRAIN_RATE || String(Math.max(20, CALCULATED_DRAIN_RATE)));

// VUs autoescalables para clientes y cocina
const MAX_CUSTOMER_VUS = Math.min(250, Math.max(80, Math.round(ORDER_RATE * 0.9)));
// Cada VU de cocina tarda ~STEP_SLEEP*4 seg + latencia de red en completar su iteración.
// Si STEP_SLEEP=5s, una iteración tarda ~25s. Para DRAIN_RATE de 25 lotes/min se requieren ~15-25 VUs activos con margen.
const MAX_NEU_VUS = Math.min(250, Math.max(90, Math.round(DRAIN_RATE * 3.5)));

export const options = {
    scenarios: {
        // Escenario 1: Inyección continua de órdenes (Arranca de inmediato en t=0s)
        customers_creating_orders: {
            executor: 'constant-arrival-rate',
            rate: ORDER_RATE,
            timeUnit: '1m',
            duration: `${CREATION_MINUTES}m`,
            preAllocatedVUs: Math.round(MAX_CUSTOMER_VUS * 0.4), 
            maxVUs: MAX_CUSTOMER_VUS,
            exec: 'customerScenario',
            startTime: '0s' // Empieza a llenar órdenes de primero
        },

        // Escenario de configuración: Alta y check-in de conductores (Arranca a los 5 segundos)
        driver_setup: {
            executor: 'shared-iterations',
            vus: 1,
            iterations: 1,
            maxDuration: '15m',
            gracefulStop: '1m',
            exec: 'driverScenario',
            startTime: '5s' // 5 segundos después de empezar a llenar órdenes
        },

        // Escenario 2: Procesamiento continuo y drenaje de cocina (Arranca a los 10 segundos)
        neu_processing_orders: {
            executor: 'constant-arrival-rate',
            rate: DRAIN_RATE, // Tasa dinámica adaptativa garantizada
            timeUnit: '1m',
            duration: `${TOTAL_DURATION_MINUTES}m`,
            gracefulStop: '10m', // 10 minutos de colchón final para asegurar 100% completadas
            preAllocatedVUs: Math.round(MAX_NEU_VUS * 0.4),
            maxVUs: MAX_NEU_VUS,
            exec: 'neuScenario',
            startTime: '10s'
        }

    },
    thresholds: Environments.SLAs,
};

// Función ejecutada para el check-in de conductores
export function driverScenario() {
    driverCheckinFlow();
}

// Función ejecutada por los VUs Clientes
export function customerScenario() {
    mainFlow();
}

// Función ejecutada por los VUs de Cocina
export function neuScenario() {
    neuFlow();
}

// Generación del reporte
export function handleSummary(data) {
    return generateReport(data, 'reporte_kitchen_test.html');
}
