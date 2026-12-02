import http from 'k6/http';
import { check } from 'k6';
import { Environments } from '../config/environments.js';

export const options = {
    vus: 1, // Con 1 VU basta porque paginaremos secuencialmente
    iterations: 1,
};

export default function () {
    const baseUrl = Environments.GATEWAY_URL;
    const token = Environments.ACCESS_TOKEN;
    const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
    };

    // Estados posibles en los que se pudieron quedar atascadas las órdenes (no incluye completed ni canceled)
    const statuses = ['pending', 'accepted', 'sorted', 'in_transit', 'on_site'];
    
    statuses.forEach(status => {
        let page = 1;
        let hasMore = true;
        let totalUpdated = 0;

        console.log(`Buscando órdenes atascadas en estado: ${status}...`);

        while (hasMore) {
            // Nota: Aquí NO inyectamos startDate ni endDate, para agarrar TODA la historia
            const url = `${baseUrl}/order/orders?page=${page}&pageSize=100&searchTerm=QADL&status=${status}`;
            const res = http.get(url, { headers });
            
            const json = res.json();
            if (!json || res.status !== 200) {
                console.log(`Error o fin de resultados en la página ${page} para el estado ${status}.`);
                hasMore = false;
                break;
            }

            const items = json.data || json.items || json;
            if (!Array.isArray(items) || items.length === 0) {
                hasMore = false;
                break;
            }

            // Filtramos explícitamente para asegurar que solo tocamos las de nuestra prueba
            const validItems = items.filter(o => o.tracking_id && o.tracking_id.includes('QADL-'));

            if (validItems.length > 0) {
                console.log(`Página ${page} (${status}): Encontradas ${validItems.length} órdenes. Pasando a 'completed'...`);
                
                // Las pasamos directo a completed sin importar en qué estado intermedio estaban
                const batchRequests = validItems.map(order => {
                    const payload = {
                        status: 'completed',
                        orderId: order.id,
                        userId: 105
                    };
                    return {
                        method: 'POST',
                        url: `${baseUrl}/order/orders/statusupdate`,
                        body: JSON.stringify(payload),
                        params: { headers }
                    };
                });

                // Mandamos el lote en paralelo
                const batchResponses = http.batch(batchRequests);
                batchResponses.forEach(r => {
                    check(r, { 'Force complete is 200 or 201': resp => resp.status === 200 || resp.status === 201 });
                });
                
                totalUpdated += validItems.length;
            }

            // Si el arreglo original trajo menos de 100 elementos, asumimos que es la última página
            if (items.length < 100) {
                hasMore = false;
            } else {
                page++;
            }
        }
        
        console.log(`=== Total de órdenes ${status} pasadas a completed: ${totalUpdated} ===`);
    });
}
