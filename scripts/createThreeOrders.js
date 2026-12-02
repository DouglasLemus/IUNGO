import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Cargar credenciales desde env.conf
const envPath = path.join(__dirname, '../env.conf');
const envFile = fs.readFileSync(envPath, 'utf8');
const tokenMatch = envFile.match(/ACCESS_TOKEN=(.*)/);
const gatewayMatch = envFile.match(/GATEWAY_URL=(.*)/);

const token = tokenMatch ? tokenMatch[1].trim() : '';
const gatewayUrl = gatewayMatch ? gatewayMatch[1].trim() : 'https://dev.api.sv.gonau.com';

if (!token) {
  console.error('Error: No se encontró ACCESS_TOKEN en env.conf');
  process.exit(1);
}

// 2. Definición de la sucursal TEST Douglas (DLTEST-01 / Branch 133)
const branch = {
  name: 'TEST Douglas',
  organization_code: 'DLTEST-01',
  center: {
    latitude: 14.7996312715528,
    longitude: -90.1974988435535,
    full_address: 'Sanarate, El Progreso',
    city: 'Sanarate'
  }
};

// Puntos dispersos y representativos en distintos cuadrantes dentro de la cobertura de Sanarate
// (Norte, Sur, Este, Oeste y Centro-Periferia con sus respectivas referencias de calles)
const dispersedZones = [
  {
    sector: 'Norte (Zona 1 / Salida a Jalapa)',
    street: '1ra Avenida y Callejón El Sauce',
    zip_code: '10001',
    distanceKm: 0.9,
    angleDeg: 30
  },
  {
    sector: 'Este (Barrio El Trébol / San Carlos)',
    street: '3ra Calle Barrio El Trébol',
    zip_code: '10002',
    distanceKm: 1.1,
    angleDeg: 110
  },
  {
    sector: 'Sur (Caserío Los Cerritos)',
    street: 'Sector Los Cerritos, Calle Principal',
    zip_code: '10003',
    distanceKm: 1.3,
    angleDeg: 195
  },
  {
    sector: 'Oeste (Barrio Minerva / Campo de la Feria)',
    street: 'Avenida Minerva Lote 14',
    zip_code: '10004',
    distanceKm: 1.0,
    angleDeg: 285
  },
  {
    sector: 'Nor-Oeste (Colonia Santa Rosa)',
    street: 'Calle Real Colonia Santa Rosa',
    zip_code: '10005',
    distanceKm: 1.2,
    angleDeg: 340
  }
];

// Nombres y teléfonos variados para que cada orden sea independiente
const sampleCustomers = [
  { first_name: 'JOSE', last_name: 'PEREZ', phone: '51130327' },
  { first_name: 'MARIA', last_name: 'GONZALEZ', phone: '54219876' },
  { first_name: 'CARLOS', last_name: 'RODRIGUEZ', phone: '58901234' },
  { first_name: 'ANA', last_name: 'LOPEZ', phone: '53112233' },
  { first_name: 'PEDRO', last_name: 'MARTINEZ', phone: '57654321' }
];

/**
 * Calcula coordenadas dispersas en un cuadrante específico con una pequeña variación natural.
 */
function getDispersedCoordinates(centerLat, centerLng, distanceKm, angleDeg) {
  const earthRadius = 6371; // km
  // Variación pequeña de +-100m para mantener dispersión sin salirse de la zona
  const jitterDist = distanceKm + (Math.random() - 0.5) * 0.15;
  const jitterAngle = angleDeg + (Math.random() - 0.5) * 20;

  const radAngle = (jitterAngle * Math.PI) / 180;
  const radiusInDeg = (jitterDist / earthRadius) * (180 / Math.PI);

  const dLat = radiusInDeg * Math.cos(radAngle);
  const dLng = (radiusInDeg * Math.sin(radAngle)) / Math.cos((centerLat * Math.PI) / 180);

  return {
    latitude: parseFloat((centerLat + dLat).toFixed(7)),
    longitude: parseFloat((centerLng + dLng).toFixed(7))
  };
}

async function createOrders(count = 5) {
  console.log(`\n======================================================`);
  console.log(` Creando ${count} órdenes DISPERSAS para: ${branch.name} (${branch.organization_code})`);
  console.log(`======================================================\n`);

  for (let i = 1; i <= count; i++) {
    const timestamp = Date.now().toString().slice(-6);
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const trackingId = `QADL${timestamp}${randomSuffix}`;

    const zone = dispersedZones[(i - 1) % dispersedZones.length];
    const customer = sampleCustomers[(i - 1) % sampleCustomers.length];
    const coords = getDispersedCoordinates(
      branch.center.latitude,
      branch.center.longitude,
      zone.distanceKm,
      zone.angleDeg
    );

    const payload = {
      tracking_id: trackingId,
      subtotal: parseFloat((85 + Math.random() * 40).toFixed(2)),
      total_delivery_charge: 15,
      discount: 5,
      tax: 5,
      comment: `Entrega dispersa #${i} - ${zone.sector}`,
      is_paid: false,
      currency: 'GTQ',
      order_type: 'delivery',
      paid_with: 'cash',
      duration_ms: 108000,
      is_external: false,
      priority: 0,
      status: 'pending',
      organization_code: branch.organization_code,
      customer: {
        first_name: customer.first_name,
        first_last_name: customer.last_name,
        full_name: `${customer.first_name} ${customer.last_name}`,
        is_cell_phone: true,
        country_code: '+502',
        phone: customer.phone
      },
      address: {
        city: branch.center.city,
        street: zone.street,
        zip_code: zone.zip_code,
        full_address: `${zone.street}, ${branch.center.full_address}`,
        latitude: coords.latitude,
        longitude: coords.longitude
      }
    };

    try {
      const res = await fetch(`${gatewayUrl}/order/orders`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.status === 200 || res.status === 201) {
        const orderId = data.data ? data.data.id : data.id;
        const publicId = data.data ? data.data.public_id : data.public_id;
        console.log(` [✓ Éxito #${i}] ID: ${orderId} | Public: ${publicId} | Tracking: ${trackingId}`);
        console.log(`     📍 Sector: ${zone.sector} (${coords.latitude}, ${coords.longitude})`);
        console.log(`     🏠 Dirección: ${zone.street}`);
      } else {
        console.error(` [✗ Error #${i}] Status: ${res.status} | Detalle:`, data);
      }
    } catch (err) {
      console.error(` [✗ Excepción #${i}] Error de conexión: ${err.message}`);
    }

    // Pequeña pausa entre creaciones
    await new Promise(r => setTimeout(r, 200));
  }

  console.log(`\n======================================================`);
  console.log(` Proceso finalizado exitosamente.`);
  console.log(`======================================================\n`);
}

const countArg = parseInt(process.argv[2], 10);
const orderCount = !isNaN(countArg) && countArg > 0 ? countArg : 15;
createOrders(orderCount);
