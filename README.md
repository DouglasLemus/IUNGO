# IUNGO — Suite de Pruebas de Carga y Rendimiento (k6)

Suite modular en **k6 (ES Modules)** para simular y certificar el ciclo de vida completo de órdenes de delivery, despacho, presencia WebSocket y telemetría GPS de conductores en el ecosistema **iUNGO / NEU**.

---

## 1. Arquitectura del Proyecto

```text
├── config/
│   └── environments.js          # Carga de URLs, ACCESS_TOKEN (desde env.conf o CLI) y SLAs
├── src/
│   ├── clients/
│   │   └── apiClient.js         # Cliente HTTP centralizado (órdenes, login móvil, check-in, GPS con session_hash)
│   ├── flows/
│   │   ├── driverWebSocketFlow.js # Sesión móvil, check-in, Socket.IO v4 y heartbeat GPS cada 30s
│   │   ├── driverCheckinFlow.js   # Activación por lotes/olas de conductores (usado en pruebas base)
│   │   ├── mainFlow.js            # Creación de órdenes distribuidas equitativamente en 4 sucursales
│   │   └── neuFlow.js             # Procesamiento de cocina/despacho con sharding exclusivo en 2 páginas
│   └── helpers/
│       ├── reporter.js          # Generador de reportes HTML interactivos al finalizar k6
│       └── utils.js             # Generación de tracking_id y coordenadas aleatorias dentro de geocerca
├── tests/
│   ├── create-single-order.js   # Smoke rápido: crea 1 sola orden
│   ├── test-100-orders-1h.js    # 100 órdenes en 1 hora (20 drivers)
│   ├── test-1000-orders-1h.js   # 1,000 órdenes en 1 hora (40 drivers)
│   ├── test-3500-orders-1h.js   # 3,500 órdenes (45m inyección + 20m drenaje, 100 drivers)
│   ├── test-5000-orders-1h.js   # 5,000 órdenes (45m inyección + 20m drenaje, 140 drivers)
│   ├── test-8000-orders-1h.js   # 8,000 órdenes (45m inyección + 20m drenaje, 200 drivers)
│   └── test-prod-profile.js     # Perfil productivo de 18h (05:00 a 23:00, escalable con STAGE_MINUTES)
├── scripts/
│   ├── complete_all_pending.py  # Limpieza paralela (x20) de órdenes activas en DEV
│   ├── check_live_assignment.py # Verifica disponibilidad y block_reason de conductores por sucursal
│   ├── diagnose_stuck_orders.py # Conteo y muestra de órdenes por estado (pending..completed)
│   ├── keep_all_drivers_ready.py# Daemon para mantener 20 pilotos disponibles en Backoffice
│   └── generate_exec_summary_*_pdf.py # Generación de resúmenes ejecutivos en PDF desde reportes HTML
├── env.conf.example             # Plantilla de variables de entorno
└── package.json
```

---

## 2. Prerrequisitos

1. **k6** instalado (`k6 version` debe responder en terminal).
2. **Python 3.10+** (para scripts de diagnóstico, limpieza y generación de PDFs).
   - Opcional para generar PDFs: `pip install reportlab`
3. **Token de acceso vigente** (`ACCESS_TOKEN` Bearer Auth0 para el entorno objetivo).

---

## 3. Configuración Inicial (Antes de Ejecutar)

### Paso 1: Crear `env.conf`
Copia `env.conf.example` como `env.conf` en la raíz del proyecto (este archivo está ignorado en `.gitignore` para no subir credenciales):

```ini
GATEWAY_URL=https://dev.api.sv.gonau.com
DRIVER_SERVICE_DIRECT_URL=https://driver-service-578126443434.us-central1.run.app
ACCESS_TOKEN=eyJ...tu_token_vigente...
```

> **Importante:** Para pruebas de 1 hora o más, asegúrate de que el `ACCESS_TOKEN` tenga vigencia suficiente para cubrir toda la duración de la prueba; de lo contrario las peticiones empezarán a responder `401 Unauthorized`.

### Paso 2: Crear `data/drivers.json`
El directorio `data/` también está ignorado por seguridad. Crea `data/drivers.json` con la lista de conductores de prueba registrados en las 4 sucursales (`133`, `137`, `139`, `140`):

```json
[
  { "id": 326, "branch": 133, "name": "Piloto 1", "email": "piloto1@testmail.com" },
  { "id": 330, "branch": 137, "name": "Piloto 2", "email": "piloto2@testmail.com" },
  { "id": 331, "branch": 139, "name": "Piloto 3", "email": "piloto3@testmail.com" },
  { "id": 335, "branch": 140, "name": "Piloto 4", "email": "piloto4@testmail.com" }
]
```

*(Si no existe `data/drivers.json`, los flujos usan un fallback mínimo de 8 conductores base).*

---

## 4. ¿Cómo Funciona la Prueba por Dentro?

Cada prueba de carga coordina **3 escenarios simultáneos** en k6:

### A. Presencia y Telemetría de Conductores (`driverWebSocketFlow.js`)
1. **Arranque escalonado (*staggered startup*):** Cada VU espera `driverIndex * 0.35s` antes de autenticarse para evitar tormentas de logins simultáneos contra `driver-service`.
2. **Sesión móvil y firma `session_hash`:** Llama a `POST /drivers/mobile/login/verification`, guarda el `session_id` y calcula `session_hash = sha256(session_id)`.
3. **Activación:** Envía `PUT /driver/drivers/{id}/driver-working-status` y `PUT /driver/drivers/{id}/check-in/{branchId}` con el header `x-driver-session`.
4. **WebSocket + GPS continuo:** Conecta a `/socket.io/?EIO=4&transport=websocket&driverId={id}`, responde `ping/pong` (`2` → `3`) y envía `POST /location/locations/driver/{id}` cada **30 segundos** dentro de `< 5m` de la sucursal incluyendo `session_hash` y `status: "available"`. Sin `session_hash`, el backend marca al piloto como `DRIVER_OFFLINE` ("Sin ubicación reciente").

### B. Generación de Órdenes (`mainFlow.js`)
- Inyecta pedidos `POST /order/orders` con `tracking_id` único (`QADL-...`) repartidos equitativamente (25% cada una) entre las 4 sucursales (`DLTEST-01`, `DLTEST-02`, `DLTEST-03`, `DLTEST-04`) con coordenadas aleatorias dentro de un radio de 1 km.
- Incluye reintento controlado en `apiClient.js` (máximo 2 intentos con backoff aleatorio de `2–5s` ante errores `5xx` o `0`).

### C. Cocina, Despacho y Entrega (`neuFlow.js`)
- Un pool fijo de VUs (`constant-vus`) consulta las órdenes en estado `accepted` usando **sharding determinista en 2 páginas** (`page=1` y `page=2` con `pageSize=100`, máximo permitido por la API):
  - Mitad A de VUs consulta `page=1` y filtra `(o.id % mitad) === localShardId`.
  - Mitad B de VUs consulta `page=2` con la misma lógica.
  - Esto garantiza **cero colisiones** entre VUs y duplica la ventana visible a 200 órdenes por ciclo.
- Cada lote (hasta 15 órdenes por shard) avanza por el ciclo completo con telemetría GPS simulada:
  `accepted` → `sorted` → `in_transit` *(GPS a ~1 km)* → `on_site` *(GPS en destino)* → `completed` *(retorno GPS `< 5m` de sucursal)*.

---

## 5. Cómo Ejecutar las Pruebas

### Validación previa (sin enviar tráfico)
```powershell
k6 inspect tests/test-3500-orders-1h.js
```

### Escenarios disponibles

| Escenario | Conductores | Duración | Comando |
| :--- | :---: | :---: | :--- |
| **1 sola orden (Smoke)** | — | < 2s | `k6 run tests/create-single-order.js` |
| **100 órdenes / 1h** | 20 (5/suc) | 60m (+5m stop) | `k6 run tests/test-100-orders-1h.js` |
| **1,000 órdenes / 1h** | 40 (10/suc) | 60m (+5m stop) | `k6 run -e DRIVERS_PER_BRANCH=10 tests/test-1000-orders-1h.js` |
| **3,500 órdenes** | 100 (25/suc) | 45m iny. + 20m drenaje | `k6 run tests/test-3500-orders-1h.js` |
| **5,000 órdenes** | 140 (35/suc) | 45m iny. + 20m drenaje | `k6 run tests/test-5000-orders-1h.js` |
| **8,000 órdenes** | 200 (50/suc) | 45m iny. + 20m drenaje | `k6 run tests/test-8000-orders-1h.js` |
| **Perfil Producción (18h)** | hasta 239 | 18h (o comprimido) | `k6 run tests/test-prod-profile.js` |

#### Modo comprimido del Perfil de Producción (`test-prod-profile.js`)
Para simular la curva completa de `05:00` a `23:00` en menos tiempo manteniendo los mismos picos por minuto:
```powershell
# 3 horas totales (10 min por bloque horario)
k6 run -e STAGE_MINUTES=10 -e STEP_SLEEP=30 tests/test-prod-profile.js

# 54 minutos totales (3 min por bloque horario)
k6 run -e STAGE_MINUTES=3 -e STEP_SLEEP=15 tests/test-prod-profile.js
```

#### Variables de entorno útiles
- `-e STEP_SLEEP=15`: Segundos de espera entre cada transición de estado en `neuFlow.js` (`15s` = ciclo completo de entrega de 1 min; `30s` = ciclo de 2 min).
- `-e DRIVERS_PER_BRANCH=25`: Sobreescribe cuántos conductores por sucursal se conectan.
- `-e NEU_SHARDS=20`: Cantidad de shards paralelos procesando órdenes `accepted`.
- `-e ACCESS_TOKEN=...`: Permite pasar el token por CLI sin editar `env.conf`.

---

## 6. Monitoreo, Limpieza y Reportes

### Verificar estado del entorno DEV
```powershell
# Ver cuántas órdenes hay en pending, accepted, sorted, in_transit, on_site y completed
python -u scripts/diagnose_stuck_orders.py

# Ver conductores conectados, ubicación y razón de bloqueo por sucursal
python -u scripts/check_live_assignment.py
```

### Limpiar órdenes pendientes antes o después de una prueba
```powershell
# Completa en paralelo (x20 hilos) todas las órdenes en pending, accepted, sorted, in_transit y on_site
python -u scripts/complete_all_pending.py
```

### Reportes generados
Al finalizar (o al detener con **`Ctrl + C` una sola vez** esperando que cierre), k6 genera automáticamente un reporte HTML en la raíz del proyecto (`reporte_3500_ordenes_1h.html`, `reporte_5000_ordenes_1h.html`, etc.) con latencias (`p90`, `p95`), tasa de errores y detalle de checks.

---

## 7. Solución de Problemas Frecuentes

| Síntoma | Causa probable | Solución |
| :--- | :--- | :--- |
| **`401 Unauthorized`** | El `ACCESS_TOKEN` en `env.conf` expiró. | Renovar el Bearer token en `env.conf`. |
| **Conductores aparecen `DRIVER_OFFLINE`** | Falta `session_hash` en el ping GPS o han pasado > 2 min sin ubicación. | Verificar que `driverWebSocketFlow` esté activo y usando `acquireMobileSession`. |
| **Órdenes se acumulan en `pending`** | Conductores en `DRIVER_CAPACITY_FULL` (5/5) por órdenes viejas de pruebas anteriores. | Ejecutar `python -u scripts/complete_all_pending.py` antes de iniciar la prueba. |
| **`400 pageSize must not be greater than 100`** | El backend limita `pageSize <= 100`. | No subir `pageSize` arriba de `100`; usar `pagesCount = 2` en `neuFlow` para paginar. |
