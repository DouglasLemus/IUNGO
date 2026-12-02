import { ApiClient } from '../clients/apiClient.js';
import { generateTrackingId, getRandomLocationWithin3Km } from '../helpers/utils.js';
import exec from 'k6/execution';

export function mainFlow() {
    const client = new ApiClient();

    // 1. Generar datos dinámicos
    const trackingId = generateTrackingId();

    // 2. Determinar qué sucursal usar para dividir la carga equitativamente (25% cada una)
    // Usamos el iterationInTest global con módulo 4 para distribuir entre 4 sucursales.
    const branchIndex = exec.scenario.iterationInTest % 4;

    // Definición de las 4 sucursales
    const branches = [
        {
            organization_code: "DLTEST-01",
            address: {
                latitude: 14.7996312715528,
                longitude: -90.1974988435535,
                full_address: "Sanarate, El Progreso",
                street: "San Carlos",
                zip_code: 10001,
                city: "Sanarate"
            }
        },
        {
            organization_code: "DLTEST-02",
            address: {
                latitude: 14.8029904897091,
                longitude: -90.1927007118965,
                full_address: "Sanarate, El Progreso",
                street: "Margaritas",
                zip_code: 10001,
                city: "Sanarate"
            }
        },
        {
            organization_code: "DLTEST-03",
            address: {
                latitude: 14.7948053958215,
                longitude: -90.1973342897613,
                full_address: "Sanarate, El Progreso",
                street: "Parque",
                zip_code: 10004,
                city: "Sanarate"
            }
        },
        {
            organization_code: "DLTEST-04",
            address: {
                latitude: 14.7873850174006,
                longitude: -90.1984786985044,
                full_address: "Sanarate, El Progreso",
                street: "Calzada",
                zip_code: 10010,
                city: "Sanarate"
            }
        }
    ];

    const selectedBranch = branches[branchIndex];

    // Generar ubicación aleatoria en un radio cercano (1.0KM) de la sucursal seleccionada
    // para garantizar que siempre caiga dentro del polígono de cobertura asignado
    const randomLocation = getRandomLocationWithin3Km(selectedBranch.address.latitude, selectedBranch.address.longitude, 1.0);

    // Actualizamos la dirección de la sucursal seleccionada con la coordenada de entrega
    const orderAddress = {
        ...selectedBranch.address,
        latitude: randomLocation.latitude,
        longitude: randomLocation.longitude
    };



    // 3. Armar el payload basado en la especificación
    const orderPayload = {
        "tracking_id": trackingId,
        "subtotal": 100.5,
        "total_delivery_charge": 15,
        "discount": 5,
        "tax": 5,
        "comment": "Leave at the front door.",
        "is_paid": false,
        "currency": "GTQ",
        "order_type": "delivery",
        "paid_with": "cash",
        "duration_ms": 108000,
        "is_external": false,
        "priority": 0,
        "status": "pending",
        "organization_code": selectedBranch.organization_code,
        "customer": {
            "first_name": "JOSE",
            "first_last_name": "PEREZ",
            "full_name": "JOSE PEREZ",
            "is_cell_phone": true,
            "country_code": "+502",
            "phone": "51130327"
        },
        "address": orderAddress
    };

    // 3. Ejecutar la llamada HTTP usando el cliente
    client.createOrder(orderPayload);

    // Podrías retornar el tracking_id o la respuesta si requieres encadenar peticiones
    return trackingId;
}
