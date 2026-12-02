import http from 'k6/http';
import { check, sleep } from 'k6';
import execution from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';
import { ApiClient } from '../clients/apiClient.js';
import { getBranchNearbyLocation, getMidpointLocation } from '../helpers/utils.js';

// Métricas personalizadas para auditar el desempeño de los conductores
export const driverTripsCounter = new Counter('driver_trips_completed_total'); // Conteo total de viajes/pedidos tomados
export const ordersPerBatchTrend = new Trend('orders_per_driver_batch'); // Cuántas órdenes llevaba por despacho

export function neuFlow(totalShards = 1, stepSleepOverride = null, pagesCount = 1) {
    const client = new ApiClient();

    // Particionamiento determinista por VU (shard) y por página (1 o 2) para evitar colisiones
    const shardId = totalShards > 1 ? ((execution.vu.idInTest - 1) % totalShards) : 0;
    const effectivePages = (totalShards >= 4 && pagesCount > 1) ? 2 : 1;
    const groupSize = effectivePages > 1 ? Math.floor(totalShards / effectivePages) : totalShards;
    const page = effectivePages > 1 ? (shardId < groupSize ? 1 : 2) : 1;
    const localShardId = effectivePages > 1 ? (shardId % groupSize) : shardId;

    // 1. Obtenemos un lote de órdenes ÚNICAMENTE en estado 'accepted' (sin consultar otros estados)
    let res;
    let json = null;
    let attempts = 0;
    const maxAttempts = 2;

    while (attempts < maxAttempts) {
        res = client.getOrdersByStatus('accepted', page, 100);
        if (res && res.status === 200) {
            try {
                json = res.json();
                const itms = json && (json.data || json.items || json);
                if (Array.isArray(itms) && itms.length > 0) break;
            } catch (err) {}
        }
        attempts++;
        if (attempts < maxAttempts) {
            sleep(1.5 + Math.random() * 1.5);
        }
    }

    if (!json) {
        if (totalShards > 1) sleep(2 + Math.random() * 2);
        return; // No hay órdenes en 'accepted' en este momento
    }
    
    const items = json.data || json.items || json;
    if (!Array.isArray(items) || items.length === 0) {
        if (totalShards > 1) sleep(2 + Math.random() * 2);
        return;
    }

    const qadlItems = items.filter(o => o.tracking_id && o.tracking_id.includes('QADL-'));
    const validItems = (groupSize > 1
        ? qadlItems.filter(o => (o.id % groupSize) === localShardId)
        : qadlItems
    ).slice(0, 15);

    if (validItems.length === 0) {
        if (totalShards > 1) sleep(2 + Math.random() * 2);
        return; // No hay órdenes pendientes para este shard en este momento
    }

    // Helper para actualizar un lote de órdenes
    const updateBatch = (orders, nextStatus) => {
        const batchRequests = orders.map(order => {
            const payload = {
                status: nextStatus,
                orderId: order.id,
                userId: 105
            };

            return {
                method: 'POST',
                url: `${client.baseUrl}/order/orders/statusupdate`,
                body: JSON.stringify(payload),
                params: {
                    headers: client.defaultHeaders,
                    tags: { name: `UpdateBatch_${nextStatus}` }
                }
            };
        });

        if (batchRequests.length > 0) {
            const batchResponses = http.batch(batchRequests);
            batchResponses.forEach(r => {
                check(r, {
                    [`Batch update to ${nextStatus} is 200/201`]: (resp) => resp.status === 200 || resp.status === 201,
                });
            });
        }
    };

    // --- CICLO DE VIDA DE LA ORDEN ---

    // OPTIMIZACIÓN ARQUITECTÓNICA: Consulta de asignaciones en PARALELO con http.batch()
    // Reemplaza el bucle N+1 síncrono que bloqueaba a los VUs durante 10-20 segundos
    const assignments = {};
    const assignmentRequests = validItems.map(order => ({
        method: 'GET',
        url: `${client.baseUrl}/assignment/assignments/order/${order.id}`,
        params: {
            headers: client.defaultHeaders,
            tags: { name: 'GetOrderAssignment' }
        }
    }));

    if (assignmentRequests.length > 0) {
        const assignmentResponses = http.batch(assignmentRequests);
        assignmentResponses.forEach((assignmentRes, idx) => {
            const order = validItems[idx];
            check(assignmentRes, {
                'Get Order Assignment is 200': (r) => r.status === 200,
            });

            if (assignmentRes && assignmentRes.status === 200) {
                try {
                    const body = assignmentRes.json();
                    let data = Array.isArray(body) ? body[0] : body;
                    if (data && data.data && Array.isArray(data.data)) {
                        data = data.data[0];
                    } else if (data && data.data) {
                        data = data.data;
                    }

                    if (data) {
                        const driverId = data.driver_id || data.driverId || (data.driver && data.driver.id);
                        const branchId = (data.driver && data.driver.branch_id) || data.branch_id || data.branchId;
                        if (driverId && branchId) {
                            assignments[order.id] = { driverId, branchId };
                        }
                    }
                } catch (e) {}
            }
        });
    }

    // Coordenadas oficiales de las sucursales
    const BRANCH_COORDS = {
        133: { latitude: 14.799631, longitude: -90.197498 },
        137: { latitude: 14.802990, longitude: -90.192700 },
        139: { latitude: 14.794805, longitude: -90.197334 },
        140: { latitude: 14.787385, longitude: -90.198478 }
    };

    // Tiempos de actualización por estado (por defecto 30 segundos, o override por escenario)
    const stepSleep = stepSleepOverride !== null ? stepSleepOverride : parseInt(__ENV.STEP_SLEEP || '30');

    // Secuencia de estados: avanzamos en segundo plano cada 30 segundos
    updateBatch(validItems, 'sorted');
    if (stepSleep > 0) sleep(stepSleep);

    // 1. Cambio a in_transit
    updateBatch(validItems, 'in_transit');

    // FASE 2: Telemetría GPS en ruta (~1 km de la sucursal hacia el destino con orderId)
    const transitLocationReqs = validItems
        .filter(order => assignments[order.id] && assignments[order.id].driverId)
        .map(order => {
            const assignment = assignments[order.id];
            const branchCoord = BRANCH_COORDS[assignment.branchId] || { latitude: 14.799631, longitude: -90.197498 };
            const destLat = (order.address && parseFloat(order.address.latitude)) || (branchCoord.latitude + 0.009);
            const destLng = (order.address && parseFloat(order.address.longitude)) || (branchCoord.longitude + 0.009);
            const midCoord = getMidpointLocation(branchCoord.latitude, branchCoord.longitude, destLat, destLng, 1.0);

            return {
                method: 'POST',
                url: `${client.baseUrl}/location/locations/driver/${assignment.driverId}`,
                body: JSON.stringify({
                    latitude: midCoord.latitude,
                    longitude: midCoord.longitude,
                    orderId: String(order.id),
                    status: 'active'
                }),
                params: { headers: client.defaultHeaders, tags: { name: 'UpdateDriverLocation_Transit' } }
            };
        });

    if (transitLocationReqs.length > 0) {
        http.batch(transitLocationReqs);
    }
    if (stepSleep > 0) sleep(stepSleep);

    // FASE 3: Telemetría GPS en el punto de entrega exacto del cliente con orderId
    const deliveryLocationReqs = validItems
        .filter(order => assignments[order.id] && assignments[order.id].driverId)
        .map(order => {
            const assignment = assignments[order.id];
            const branchCoord = BRANCH_COORDS[assignment.branchId] || { latitude: 14.799631, longitude: -90.197498 };
            const destLat = (order.address && parseFloat(order.address.latitude)) || branchCoord.latitude;
            const destLng = (order.address && parseFloat(order.address.longitude)) || branchCoord.longitude;

            return {
                method: 'POST',
                url: `${client.baseUrl}/location/locations/driver/${assignment.driverId}`,
                body: JSON.stringify({
                    latitude: destLat,
                    longitude: destLng,
                    orderId: String(order.id),
                    status: 'active'
                }),
                params: { headers: client.defaultHeaders, tags: { name: 'UpdateDriverLocation_Delivered' } }
            };
        });

    if (deliveryLocationReqs.length > 0) {
        http.batch(deliveryLocationReqs);
    }

    updateBatch(validItems, 'on_site');
    if (stepSleep > 0) sleep(stepSleep);

    // Finalmente todas las órdenes alcanzan 'completed'
    updateBatch(validItems, 'completed');
    if (stepSleep > 0) sleep(stepSleep);
    
    // Contabilizamos cuántas órdenes llevó cada conductor en este despacho/viaje
    const ordersByDriver = {};
    const uniqueDrivers = {};

    validItems.forEach(order => {
        const assignment = assignments[order.id];
        if (assignment && assignment.driverId) {
            ordersByDriver[assignment.driverId] = (ordersByDriver[assignment.driverId] || 0) + 1;
            if (!uniqueDrivers[assignment.driverId]) {
                uniqueDrivers[assignment.driverId] = assignment;
            }
        }
    });

    // Registramos las métricas de k6
    Object.keys(ordersByDriver).forEach(driverId => {
        const ordersCount = ordersByDriver[driverId];
        const tags = { driver_id: String(driverId), branch_id: String(uniqueDrivers[driverId].branchId) };
        
        // Cada viaje completado suma 1 viaje a este piloto
        driverTripsCounter.add(1, tags);
        // Cantidad de órdenes que llevaba en este viaje (1, 2, 3...)
        ordersPerBatchTrend.add(ordersCount, tags);
    });

    // POST-ENTREGA: Fase 4: Retorno a sucursal (< 5 metros)
    // Nota: El estado driver_working y el check-in móvil son gestionados exclusivamente
    // por driverWebSocketFlow con su x-driver-session para evitar errores 403.
    Object.values(uniqueDrivers).forEach(assignment => {
        const baseCoord = BRANCH_COORDS[assignment.branchId] || { latitude: 14.799631, longitude: -90.197498 };
        const returnCoord = getBranchNearbyLocation(baseCoord.latitude, baseCoord.longitude, 5);

        // FASE 4: Actualización en Location Service a < 5m de la sucursal
        client.updateDriverLocation(assignment.driverId, returnCoord.latitude, returnCoord.longitude, null, 'available');
    });
}


