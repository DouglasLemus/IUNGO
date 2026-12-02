import { htmlReport } from "https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js";
import { textSummary } from "https://jslib.k6.io/k6-summary/0.0.1/index.js";

export function generateReport(data, filename = 'reporte_k6.html') {
    const result = {};
    
    // Genera el Dashboard HTML interactivo
    result[filename] = htmlReport(data);
    
    // Genera un archivo JSON con los datos completos de métricas para análisis posterior
    result['data/metricas_ejecucion.json'] = JSON.stringify(data, null, 2);

    // Resumen en consola
    let summaryText = textSummary(data, { indent: " ", enableColors: true });

    // Extraemos las métricas de conductores si existen
    if (data.metrics) {
        summaryText += "\n\n=======================================================\n";
        summaryText += " AUDITORÍA DE OPERACIÓN: CHOFERES Y DESPACHOS\n";
        summaryText += "=======================================================\n";
        
        if (data.metrics.driver_trips_completed_total) {
            const trips = data.metrics.driver_trips_completed_total.values;
            summaryText += `* Total de Despachos/Viajes Completados: ${trips.count}\n`;
        }
        if (data.metrics.orders_per_driver_batch) {
            const batch = data.metrics.orders_per_driver_batch.values;
            summaryText += `* Promedio de Órdenes por Viaje: ${batch.avg ? batch.avg.toFixed(2) : 'N/A'}\n`;
            summaryText += `* Máximo de Órdenes en un solo Viaje: ${batch.max || 'N/A'}\n`;
            summaryText += `* Mínimo de Órdenes en un Viaje: ${batch.min || 'N/A'}\n`;
        }
        summaryText += "=======================================================\n";
    }

    result['stdout'] = summaryText;
    return result;
}
