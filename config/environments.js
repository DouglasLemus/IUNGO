// Función auxiliar para leer archivo env.conf local
let localToken = '';
let localGateway = '';
let localDriverDirect = '';
try {
    const envContent = __ENV.ACCESS_TOKEN ? '' : open('../env.conf');
    if (envContent) {
        const tokenMatch = envContent.match(/ACCESS_TOKEN=(.*)/);
        if (tokenMatch) localToken = tokenMatch[1].trim();
        
        const gatewayMatch = envContent.match(/GATEWAY_URL=(.*)/);
        if (gatewayMatch) localGateway = gatewayMatch[1].trim();

        const driverDirectMatch = envContent.match(/DRIVER_SERVICE_DIRECT_URL=(.*)/);
        if (driverDirectMatch) localDriverDirect = driverDirectMatch[1].trim();
    }
} catch (e) {
    // Si el archivo no existe o estamos en la nube, ignoramos
}

export const Environments = {
    // Variables de entorno cargadas desde env.conf mediante línea de comandos o del archivo local
    GATEWAY_URL: __ENV.GATEWAY_URL || localGateway || 'https://dev.api.sv.gonau.com',
    DRIVER_SERVICE_DIRECT_URL: __ENV.DRIVER_SERVICE_DIRECT_URL || localDriverDirect || 'https://driver-service-578126443434.us-central1.run.app',
    ACCESS_TOKEN: __ENV.ACCESS_TOKEN || localToken || '',
    
    // Configuración de los thresholds de SLA (Acuerdos de nivel de servicio)
    SLAs: {
        http_req_duration: [
            __ENV.SLA_P95 ? `p(95)<${__ENV.SLA_P95}` : 'p(95)<2000', // 2 segundos en P95 para estrés en DEV
            __ENV.SLA_P99 ? `p(99)<${__ENV.SLA_P99}` : 'p(99)<4000'
        ],
        http_req_failed: ['rate<0.02'], // Menos del 2% de errores bajo estrés extremo
    }
};

// Validación temprana
if (!Environments.ACCESS_TOKEN) {
    console.warn("ADVERTENCIA: No se proveyó un ACCESS_TOKEN ni en consola ni en env.conf.");
}
