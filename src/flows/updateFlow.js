import { sleep } from 'k6';
import { ApiClient } from '../clients/apiClient.js';

const STATUSES = [
    'accepted',
    'sorted',
    'in_transit',
    'on_site',
    'completed'
];

export function updateFlow(orderId, userId = 105) {
    const client = new ApiClient();
    
    for (let i = 0; i < STATUSES.length; i++) {
        const status = STATUSES[i];
        
        const payload = {
            status: status,
            orderId: orderId,
            userId: userId
        };
        
        client.updateOrderStatus(payload);
        
        // Pausa de 5 segundos entre cada cambio de estado,
        // excepto después del último estado ('completed') si no es necesario.
        if (i < STATUSES.length - 1) {
            sleep(5);
        }
    }
}
