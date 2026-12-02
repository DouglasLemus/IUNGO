import { mainFlow } from '../src/flows/mainFlow.js';

export const options = {
    vus: 1,
    iterations: 1,
};

export default function () {
    const trackingId = mainFlow();
    console.log(`[CreateSingleOrder] Orden creada con tracking_id: ${trackingId}`);
}
