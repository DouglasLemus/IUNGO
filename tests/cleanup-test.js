import { Environments } from '../config/environments.js';
import { kitchenFlow } from '../src/flows/kitchenFlow.js';

export const options = {
    scenarios: {
        // Solo dejamos a la cocina trabajando para limpiar el rezago
        kitchen_processing_orders: {
            executor: 'constant-arrival-rate',
            rate: 1, // 1 barrido por segundo
            timeUnit: '1s', 
            duration: '10m', // Le damos 10 minutos para asegurar que limpie todas las páginas
            preAllocatedVUs: 10,
            maxVUs: 50,
            exec: 'kitchenScenario'
        }
    },
    // Deshabilitamos los thresholds estrictos temporalmente porque el servidor está muy lento
    // y solo nos interesa que termine de procesar.
    thresholds: {},
};

// Función ejecutada por los VUs Cocina
export function kitchenScenario() {
    kitchenFlow();
}
