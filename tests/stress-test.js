import { sleep } from 'k6';
import { Environments } from '../config/environments.js';
import { mainFlow } from '../src/flows/mainFlow.js';

export const options = {
    // Stress Test: Descubrir el punto de ruptura del sistema
    stages: [
        { duration: '2m', target: 100 }, // Rampa rápida a carga normal (100 VUs)
        { duration: '5m', target: 100 }, // Mantenimiento
        { duration: '2m', target: 200 }, // Rampa al doble de carga esperada
        { duration: '5m', target: 200 }, // Mantenimiento
        { duration: '2m', target: 300 }, // Rampa de ruptura
        { duration: '5m', target: 300 }, // Mantenimiento en estrés
        { duration: '5m', target: 0 },   // Escalar hacia abajo (recovery)
    ],
    thresholds: Environments.SLAs,
};

export default function () {
    // Ejecuta el flujo principal de creación de orden
    mainFlow();
    
    sleep(1);
}
