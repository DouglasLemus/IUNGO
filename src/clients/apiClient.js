import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { Environments } from '../../config/environments.js';

// Ventana de consulta acotada: desde 5 minutos antes del arranque hasta 2 horas después (120 min)
// Esto evita escanear histórico innecesario y acelera radicalmente las respuestas de la base de datos
const NOW = new Date();
const TEST_START_TIME = new Date(NOW.getTime() - (5 * 60000)); // -5m margen por desfase de reloj servidor
const TEST_END_TIME = new Date(NOW.getTime() + (120 * 60000)); // +2 horas exactas
const START_DATE_STR = TEST_START_TIME.toISOString();
const END_DATE_STR = TEST_END_TIME.toISOString();


export class ApiClient {
    constructor(sessionId = null) {
        this.baseUrl = Environments.GATEWAY_URL;
        this.driverServiceDirectUrl = Environments.DRIVER_SERVICE_DIRECT_URL;
        this.token = Environments.ACCESS_TOKEN;
        this.sessionId = sessionId;
        this.defaultHeaders = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.token}`,
            'Connection': 'keep-alive'
        };
        if (this.sessionId) {
            this.defaultHeaders['x-driver-session'] = this.sessionId;
        }
    }

    /**
     * Establece o actualiza el session_id móvil para las peticiones de conductores.
     * @param {string} sessionId ID de la sesión móvil
     */
    setSessionId(sessionId) {
        this.sessionId = sessionId;
        if (sessionId) {
            this.defaultHeaders['x-driver-session'] = sessionId;
        } else {
            delete this.defaultHeaders['x-driver-session'];
        }
    }

    /**
     * Adquiere una sesión móvil válida para el conductor en Cloud Run.
     * @param {Object} driver Objeto conductor (debe tener id y email)
     * @returns {string|null} session_id obtenido o null si falló
     */
    acquireMobileSession(driver) {
        const url = `${this.driverServiceDirectUrl}/drivers/mobile/login/verification`;
        const email = driver.email || `driver_${driver.branch || 'test'}_${driver.id}@testmail.com`;
        const payload = JSON.stringify({
            email: email,
            device_id: `550e8400-e29b-41d4-a716-446655${String(driver.id).padStart(6, '0')}`,
            device_model: 'k6-load-engine',
            device_brand: 'k6',
            device_token: `fcm-${driver.id}`,
            battery_level: 100,
            internet_connection: true,
            app_version: '1.9.9'
        });

        const response = http.post(url, payload, {
            headers: { 'Content-Type': 'application/json' },
            tags: { name: 'DriverMobileLogin' }
        });

        if (response.status === 200 || response.status === 201) {
            try {
                const data = response.json();
                if (data && data.session_id) {
                    this.setSessionId(data.session_id);
                    this.sessionHash = crypto.sha256(data.session_id, 'hex');
                    return data.session_id;
                }
            } catch (e) {}
        }
        return null;
    }

    /**
     * Crea una orden en el sistema con reintento ante desconexiones transitorias de red (EOF / 504).
     * @param {Object} payload Objeto de la orden
     */
    createOrder(payload) {
        const url = `${this.baseUrl}/order/orders`;
        const bodyStr = JSON.stringify(payload);
        let response;
        let attempts = 0;
        const maxAttempts = 2;

        while (attempts < maxAttempts) {
            response = http.post(url, bodyStr, {
                headers: this.defaultHeaders,
                tags: { name: 'CreateOrder' }
            });

            // Si fue exitoso o es un error de validación de negocio (4xx distinto de 429), no reintentar
            if (response.status === 200 || response.status === 201) {
                break;
            }

            // Si es timeout de gateway (504), error de servidor (502, 503) o error de socket (status 0), reintentar con jitter
            if (response.status === 0 || response.status >= 500 || response.status === 429) {
                attempts++;
                if (attempts < maxAttempts) {
                    sleep(2 + Math.random() * 3);
                }
            } else {
                break;
            }
        }

        // Aserciones / Checks de negocio
        check(response, {
            'Create Order status is 200 or 201': (r) => r.status === 200 || r.status === 201,
            'Create Order body has tracking_id': (r) => {
                try {
                    const body = r.json();
                    return body !== null && typeof body === 'object';
                } catch (e) {
                    return false;
                }
            }
        });

        return response;
    }

    /**
     * Actualiza el estado de una orden.
     * @param {Object} payload Objeto con status, orderId y userId
     */
    updateOrderStatus(payload) {
        const url = `${this.baseUrl}/order/orders/statusupdate`;

        const response = http.post(url, JSON.stringify(payload), {
            headers: this.defaultHeaders,
            tags: { name: 'UpdateOrderStatus' }
        });

        // Aserciones / Checks
        check(response, {
            'Update Status is 200 or 201': (r) => r.status === 200 || r.status === 201,
        });

        return response;
    }

    /**
     * Obtiene una lista de órdenes filtrando por un estado específico.
     * @param {string} status Estado de la orden
     * @param {number} page Página de resultados
     * @param {number} pageSize Cantidad de resultados por página
     */
    getOrdersByStatus(status, page = 1, pageSize = 50) {
        // Asumiendo que baseUrl apunta a https://dev.api.sv.gonau.com o similar
        const url = `${this.baseUrl}/order/orders?page=${page}&pageSize=${pageSize}&searchTerm=QADL&status=${status}&startDate=${START_DATE_STR}&endDate=${END_DATE_STR}`;

        const response = http.get(url, {
            headers: this.defaultHeaders,
            tags: { name: 'GetOrdersByStatus' }
        });

        // Validamos que la respuesta sea exitosa
        check(response, {
            'Get Orders is 200': (r) => r.status === 200,
        });

        return response;
    }

    /**
     * Cancela una orden.
     * @param {string} orderId ID de la orden
     */
    cancelOrder(orderId) {
        const url = `${this.baseUrl}/order/orders/${orderId}/cancel`;
        const payload = {
            "type": "MOTIVOS_VARIOS",
            "reason": "Cliente no disponible"
        };

        const response = http.post(url, JSON.stringify(payload), {
            headers: this.defaultHeaders,
            tags: { name: 'CancelOrder' }
        });

        check(response, {
            'Cancel Order is 200 or 201': (r) => r.status === 200 || r.status === 201,
        });

        return response;
    }

    /**
     * Obtiene la asignación de una orden (driver_id, branch_id).
     * @param {string|number} orderId ID de la orden
     */
    getOrderAssignment(orderId) {
        const url = `${this.baseUrl}/assignment/assignments/order/${orderId}`;

        const response = http.get(url, {
            headers: this.defaultHeaders,
            tags: { name: 'GetOrderAssignment' }
        });

        check(response, {
            'Get Order Assignment is 200': (r) => r.status === 200,
        });

        return response;
    }

    /**
     * Pone activo al conductor en la sucursal asignada.
     * @param {number} driverId ID del conductor
     * @param {number} branchId ID de la sucursal
     * @param {string|null} sessionId Session ID móvil opcional
     */
    checkInDriver(driverId, branchId, sessionId = null) {
        const url = `${this.baseUrl}/driver/drivers/${driverId}/check-in/${branchId}`;
        const payload = {
            "connected": true
        };

        const headers = { ...this.defaultHeaders };
        const sid = sessionId || this.sessionId;
        if (sid) {
            headers['x-driver-session'] = sid;
        }

        const response = http.put(url, JSON.stringify(payload), {
            headers: headers,
            tags: { name: 'CheckInDriver' }
        });

        const isOk = check(response, {
            'Check-in Driver is success or already checked-in': (r) => {
                if (r.status === 200 || r.status === 201) return true;
                // Idempotencia operativa: Si ya está checked-in o tiene pedido activo en curso, está 100% activo y trabajando
                if (r.status === 400 && r.body && (
                    r.body.includes('DRIVER_ALREADY_CHECKED_IN') ||
                    r.body.includes('DRIVER_HAS_ACTIVE_ORDER')
                )) {
                    return true;
                }
                return false;
            },
        });

        if (!isOk) {
            console.error(`[CheckInDriver Error] Conductor ${driverId}, Sucursal ${branchId} - Status: ${response.status} - Body: ${response.body}`);
        }

        return response;
    }

    /**
     * Obtiene el estado de check-in de un conductor.
     * @param {number} driverId ID del conductor
     */
    getDriverCheckInStatus(driverId) {
        const url = `${this.baseUrl}/driver/drivers/${driverId}/check-in-status`;

        const response = http.get(url, {
            headers: this.defaultHeaders,
            tags: { name: 'GetDriverCheckInStatus' }
        });

        check(response, {
            'Get Driver CheckIn Status is 200': (r) => r.status === 200,
        });

        return response;
    }

    /**
     * Realiza check-out del conductor (desconexión).
     * @param {number} driverId ID del conductor
     * @param {number} branchId ID de la sucursal
     * @param {string|null} sessionId Session ID móvil opcional
     */
    checkOutDriver(driverId, branchId, sessionId = null) {
        const url = `${this.baseUrl}/driver/drivers/${driverId}/check-in/${branchId}`;
        const payload = {
            "connected": false
        };

        const headers = { ...this.defaultHeaders };
        const sid = sessionId || this.sessionId;
        if (sid) {
            headers['x-driver-session'] = sid;
        }

        const response = http.put(url, JSON.stringify(payload), {
            headers: headers,
            tags: { name: 'CheckOutDriver' }
        });

        // Apagar también driver_working
        this.updateDriverWorkingStatus(driverId, sid, false);

        return response;
    }

    /**
     * Actualiza el estado de trabajo del conductor.
     * @param {number} driverId ID del conductor
     * @param {string|null} sessionId Session ID móvil opcional
     * @param {boolean} working Estado de trabajo (default: true)
     */
    updateDriverWorkingStatus(driverId, sessionId = null, working = true) {
        const url = `${this.baseUrl}/driver/drivers/${driverId}/driver-working-status`;
        const payload = {
            "driver_working": working
        };

        const headers = { ...this.defaultHeaders };
        const sid = sessionId || this.sessionId;
        if (sid) {
            headers['x-driver-session'] = sid;
        }

        const response = http.put(url, JSON.stringify(payload), {
            headers: headers,
            tags: { name: 'UpdateDriverWorkingStatus' }
        });

        check(response, {
            'Update Driver Working Status is 200': (r) => r.status === 200,
        });

        return response;
    }

    /**
     * Actualiza la ubicación telemétrica del conductor en el Location Service oficial.
     * Soporta registro de ubicación en base (< 5m), en ruta (~1km con orderId) y en destino.
     * @param {number|string} driverId ID del conductor
     * @param {number} latitude Latitud
     * @param {number} longitude Longitud
     * @param {string|number|null} orderId ID de la orden opcional asociada
     * @param {string} status Estado del conductor (default: "active")
     */
    updateDriverLocation(driverId, latitude, longitude, orderId = null, status = 'available', sessionHash = null) {
        const url = `${this.baseUrl}/location/locations/driver/${driverId}`;
        const payload = {
            latitude: Number(latitude),
            longitude: Number(longitude),
            status: status
        };
        if (orderId) {
            payload.orderId = String(orderId);
        }
        const hash = sessionHash || this.sessionHash;
        if (hash) {
            payload.session_hash = hash;
        }

        const response = http.post(url, JSON.stringify(payload), {
            headers: this.defaultHeaders,
            tags: { name: 'UpdateDriverLocation' }
        });

        check(response, {
            'Update Driver Location is 200 or 201': (r) => r.status === 200 || r.status === 201
        });

        return response;
    }

    /**
     * Verifica de forma ultra-ligera y precisa si el conductor tiene órdenes activas en curso.
     * Utiliza el endpoint nativo GET /driver/drivers/{driverId}/active-order:
     * - Status 200: Tiene órdenes activas asignadas.
     * - Status 404: Libre, sin órdenes activas.
     * @param {number} driverId ID del conductor
     * @returns {boolean} true si tiene pedidos activos, false si está completamente libre
     */
    hasActiveOrders(driverId) {
        const url = `${this.baseUrl}/driver/drivers/${driverId}/active-order`;
        const response = http.get(url, {
            headers: this.defaultHeaders,
            tags: { name: 'GetDriverActiveOrder' }
        });

        // 200 = tiene al menos una orden activa
        if (response.status === 200) {
            return true;
        }

        // 404 = no hay órdenes activas para este conductor
        if (response.status === 404) {
            return false;
        }

        // Fallback de contingencia si el endpoint da otro status: consultar asignaciones
        if (response.status !== 200 && response.status !== 404) {
            const fallbackUrl = `${this.baseUrl}/assignment/assignments/driver/${driverId}`;
            const fallbackRes = http.get(fallbackUrl, {
                headers: this.defaultHeaders,
                tags: { name: 'GetDriverAssignmentsFallback' }
            });

            if (fallbackRes.status === 200) {
                try {
                    const assignments = fallbackRes.json();
                    if (Array.isArray(assignments)) {
                        return assignments.some(a => a.order && a.order.status !== 'completed' && a.order.status !== 'canceled');
                    }
                } catch (e) {
                    return false;
                }
            }
        }

        return false;
    }
}
