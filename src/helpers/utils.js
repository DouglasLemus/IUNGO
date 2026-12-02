/**
 * Utilidades generales para parseo de datos o generación.
 */

// Contador global para simular el autoincremental en memoria durante la prueba
// En K6 esto se instancia por cada Virtual User (VU), por lo que si necesitas que sea
// global entre VUs de manera estricta podrías requerir herramientas externas (Redis)
// Pero para un identificador genérico que simule carga, esto en conjunto con el ID del VU funciona.
import exec from 'k6/execution';

export function generateTrackingId() {
    // Para asegurar la unicidad entre múltiples VUs e iteraciones:
    // Combinamos un prefijo, el ID único del VU, y la iteración actual.
    // Base: QADL001
    
    const vuId = exec.vu.idInTest;
    const iteration = exec.vu.iterationInScenario;
    
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${hours}${minutes}${seconds}`;
    
    // Genera algo como QADL-VU1-IT0-162845
    // Usamos hora, minuto y segundo para hacerlo más corto pero evitar colisiones entre pruebas distintas.
    const trackingId = `QADL-VU${vuId}-IT${iteration}-${timeStr}`;
    
    return trackingId;
}

/**
 * Genera una ubicación aleatoria dentro de un radio de las coordenadas dadas (por defecto 1.2KM).
 * Utiliza aproximación trigonométrica sobre la esfera terrestre garantizando cobertura de la sucursal.
 */
export function getRandomLocationWithin3Km(centerLat, centerLng, radiusInKm = 1.2) {
    const earthRadius = 6371; // Radio de la Tierra en kilómetros

    // Convertir el radio de kilómetros a grados
    const maxRadiusInDegrees = radiusInKm / earthRadius * (180 / Math.PI);

    // Valores aleatorios uniformes
    const u = Math.random();
    const v = Math.random();
    
    // w representa la distancia aleatoria desde el centro
    const w = maxRadiusInDegrees * Math.sqrt(u);
    // t representa el ángulo aleatorio
    const t = 2 * Math.PI * v;
    
    const deltaLat = w * Math.cos(t);
    // Ajustar deltaLng por la latitud (la distancia entre meridianos se encoge hacia los polos)
    const deltaLng = w * Math.sin(t) / Math.cos(centerLat * Math.PI / 180);

    return {
        latitude: parseFloat((centerLat + deltaLat).toFixed(6)),
        longitude: parseFloat((centerLng + deltaLng).toFixed(6))
    };
}

/**
 * Genera una ubicación telemétrica inmediata en la base de la sucursal (máximo a 5 metros).
 * Utilizado para Fase 1 (Check-in) y Fase 4 (Retorno post-entrega).
 * @param {number} branchLat Latitud de la sucursal
 * @param {number} branchLng Longitud de la sucursal
 * @param {number} maxMeters Radio máximo en metros (default: 5)
 */
export function getBranchNearbyLocation(branchLat, branchLng, maxMeters = 5) {
    const earthRadiusMeters = 6371000;
    const maxRadiusDeg = (maxMeters / earthRadiusMeters) * (180 / Math.PI);
    const u = Math.random();
    const v = Math.random();
    const w = maxRadiusDeg * Math.sqrt(u);
    const t = 2 * Math.PI * v;

    const deltaLat = w * Math.cos(t);
    const deltaLng = (w * Math.sin(t)) / Math.cos(branchLat * Math.PI / 180);

    return {
        latitude: parseFloat((branchLat + deltaLat).toFixed(6)),
        longitude: parseFloat((branchLng + deltaLng).toFixed(6))
    };
}

/**
 * Genera una ubicación en ruta hacia el cliente (Fase 2: En tránsito),
 * ubicada a una distancia meta (por defecto 1.0 km) de la sucursal en dirección al destino.
 * @param {number} originLat Latitud de origen (sucursal)
 * @param {number} originLng Longitud de origen (sucursal)
 * @param {number} destLat Latitud de destino (cliente)
 * @param {number} destLng Longitud de destino (cliente)
 * @param {number} targetKm Distancia objetivo en km (default: 1.0)
 */
export function getMidpointLocation(originLat, originLng, destLat, destLng, targetKm = 1.0) {
    const latDiff = destLat - originLat;
    const lngDiff = destLng - originLng;

    // Distancia euclidiana aproximada en km
    const dLatKm = latDiff * 111.32;
    const dLngKm = lngDiff * 111.32 * Math.cos(originLat * Math.PI / 180);
    const totalDistKm = Math.sqrt(dLatKm * dLatKm + dLngKm * dLngKm);

    let ratio = 0.5; // Por defecto a mitad de camino si el trayecto es muy corto
    if (totalDistKm > 0) {
        ratio = Math.min(Math.max(targetKm / totalDistKm, 0.2), 0.85);
    }

    // Leves variaciones laterales aleatorias (~15 metros) para simular navegación real
    const jitter = (Math.random() - 0.5) * 0.00015;

    return {
        latitude: parseFloat((originLat + (latDiff * ratio) + jitter).toFixed(6)),
        longitude: parseFloat((originLng + (lngDiff * ratio) + jitter).toFixed(6))
    };
}


