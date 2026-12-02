import json
import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

def build_excel():
    json_path = os.path.join(os.path.dirname(__file__), '../data/driver_trips_data.json')
    with open(json_path, 'r', encoding='utf-8') as f:
        drivers_data = json.load(f)

    # Ordenar conductores por sucursal y luego ID
    drivers_data.sort(key=lambda x: (x.get('branch', 0), x.get('driverId', 0)))

    wb = Workbook()
    
    # -------------------------------------------------------------
    # PESTAÑA 1: Resumen por Chofer (Formato solicitado)
    # "Chofer 1 | Viaje 1 : pedidos 3 | Viaje 2 : pedidos 1..."
    # -------------------------------------------------------------
    ws_resumen = wb.active
    ws_resumen.title = "Resumen Choferes y Viajes"
    ws_resumen.views.sheetView[0].showGridLines = True

    # Paleta de colores ejecutiva (Azul Marino / Slate)
    c_navy = "1B365D"
    c_blue_light = "E8EEF5"
    c_accent = "2B6CB0"
    c_gray_light = "F7FAFC"
    c_border = "CBD5E0"

    font_title = Font(name="Calibri", size=15, bold=True, color="1B365D")
    font_subtitle = Font(name="Calibri", size=10, italic=True, color="4A5568")
    font_header = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    font_bold = Font(name="Calibri", size=10, bold=True)
    font_regular = Font(name="Calibri", size=10)
    font_badge = Font(name="Calibri", size=10, bold=True, color="1B365D")

    fill_header = PatternFill(start_color=c_navy, end_color=c_navy, fill_type="solid")
    fill_sub_header = PatternFill(start_color=c_accent, end_color=c_accent, fill_type="solid")
    fill_zebra = PatternFill(start_color=c_gray_light, end_color=c_gray_light, fill_type="solid")
    fill_badge = PatternFill(start_color=c_blue_light, end_color=c_blue_light, fill_type="solid")

    thin_border = Border(
        left=Side(style='thin', color=c_border),
        right=Side(style='thin', color=c_border),
        top=Side(style='thin', color=c_border),
        bottom=Side(style='thin', color=c_border)
    )

    # Título principal
    ws_resumen["A1"] = "AUDITORÍA OPERACIONAL: DESPACHOS Y VIAJES POR CONDUCTOR"
    ws_resumen["A1"].font = font_title
    ws_resumen["A2"] = "Prueba de Carga: 3,500 Órdenes en 60 minutos | Registro individual de viajes y órdenes entregadas"
    ws_resumen["A2"].font = font_subtitle

    # Tarjetas de KPI resumidas arriba
    total_conductores = len(drivers_data)
    total_viajes = sum(d.get('tripsCount', 0) for d in drivers_data)
    total_pedidos = sum(d.get('totalOrders', 0) for d in drivers_data)
    promedio_batch = total_pedidos / total_viajes if total_viajes > 0 else 0

    kpis = [
        ("Conductores Operativos", total_conductores, "A4:B5"),
        ("Total Despachos/Viajes", total_viajes, "C4:D5"),
        ("Total Pedidos Llevados", total_pedidos, "E4:F5"),
        ("Promedio Pedidos / Viaje", f"{promedio_batch:.2f}", "G4:H5")
    ]

    for label, val, rng in kpis:
        c_start, c_end = rng.split(":")
        ws_resumen.merge_cells(rng)
        cell = ws_resumen[c_start]
        cell.value = f"{label}\n{val}"
        cell.font = Font(name="Calibri", size=11, bold=True, color="1B365D")
        cell.fill = fill_badge
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        # Aplicar borde a rango
        for row in ws_resumen[rng]:
            for c in row:
                c.border = thin_border

    # Encabezados de tabla
    headers_resumen = [
        "ID Chofer",
        "Nombre del Chofer",
        "Sucursal",
        "Total Viajes",
        "Total Pedidos",
        "Prom. Ped/Viaje",
        "Detalle Secuencial de Viajes y Pedidos (Formato Solicitado)"
    ]

    header_row = 7
    for col_idx, h in enumerate(headers_resumen, 1):
        cell = ws_resumen.cell(row=header_row, column=col_idx, value=h)
        cell.font = font_header
        cell.fill = fill_header
        cell.alignment = Alignment(horizontal="center" if col_idx not in [2, 7] else "left", vertical="center")
        cell.border = thin_border

    # Llenar datos
    current_row = 8
    for i, d in enumerate(drivers_data):
        trips = d.get('trips', [])
        # Formato exacto solicitado: "Viaje 1 : pedidos X | Viaje 2 : pedidos Y | ..."
        detalle_str = " | ".join([f"Viaje {t['tripIndex']} : pedidos {t['orderCount']}" for t in trips])
        
        ws_resumen.cell(row=current_row, column=1, value=d.get('driverId')).alignment = Alignment(horizontal="center")
        ws_resumen.cell(row=current_row, column=2, value=d.get('driverName')).alignment = Alignment(horizontal="left")
        ws_resumen.cell(row=current_row, column=3, value=f"Sucursal {d.get('branch')}").alignment = Alignment(horizontal="center")
        ws_resumen.cell(row=current_row, column=4, value=d.get('tripsCount')).alignment = Alignment(horizontal="center")
        ws_resumen.cell(row=current_row, column=5, value=d.get('totalOrders')).alignment = Alignment(horizontal="center")
        
        prom_d = d.get('totalOrders', 0) / d.get('tripsCount', 1) if d.get('tripsCount', 0) > 0 else 0
        ws_resumen.cell(row=current_row, column=6, value=round(prom_d, 2)).alignment = Alignment(horizontal="center")
        
        c7 = ws_resumen.cell(row=current_row, column=7, value=detalle_str)
        c7.alignment = Alignment(horizontal="left")

        # Formato de fila
        fill_curr = fill_zebra if i % 2 == 1 else None
        for col_idx in range(1, 8):
            c = ws_resumen.cell(row=current_row, column=col_idx)
            c.font = font_regular
            c.border = thin_border
            if fill_curr:
                c.fill = fill_curr

        current_row += 1

    # Autoajuste de columnas
    for col in ws_resumen.columns:
        col_letter = get_column_letter(col[0].column)
        if col_letter == 'G':
            ws_resumen.column_dimensions[col_letter].width = 90
        elif col_letter == 'B':
            ws_resumen.column_dimensions[col_letter].width = 30
        elif col_letter in ['A', 'C', 'D', 'E', 'F']:
            ws_resumen.column_dimensions[col_letter].width = 16
        else:
            ws_resumen.column_dimensions[col_letter].width = 20

    # -------------------------------------------------------------
    # PESTAÑA 2: Detalle Desglosado Fila por Fila (Base de Datos / Pivot)
    # -------------------------------------------------------------
    ws_detalle = wb.create_sheet(title="Desglose por Viaje")
    ws_detalle.views.sheetView[0].showGridLines = True

    ws_detalle["A1"] = "REGISTRO TRANSACCIONAL DETALLADO DE VIAJES"
    ws_detalle["A1"].font = font_title
    ws_detalle["A2"] = "Cada fila representa un viaje individual con los IDs de órdenes asignadas y tracking"
    ws_detalle["A2"].font = font_subtitle

    headers_detalle = [
        "ID Chofer",
        "Nombre Chofer",
        "Sucursal",
        "Nº de Viaje",
        "Cantidad Pedidos",
        "Hora Asignación (UTC)",
        "Estado del Viaje",
        "IDs de Órdenes",
        "Códigos de Tracking"
    ]

    header_row_det = 4
    for col_idx, h in enumerate(headers_detalle, 1):
        cell = ws_detalle.cell(row=header_row_det, column=col_idx, value=h)
        cell.font = font_header
        cell.fill = fill_sub_header
        cell.alignment = Alignment(horizontal="center" if col_idx not in [2, 8, 9] else "left", vertical="center")
        cell.border = thin_border

    det_row = 5
    for d in drivers_data:
        for t in d.get('trips', []):
            ws_detalle.cell(row=det_row, column=1, value=d.get('driverId')).alignment = Alignment(horizontal="center")
            ws_detalle.cell(row=det_row, column=2, value=d.get('driverName')).alignment = Alignment(horizontal="left")
            ws_detalle.cell(row=det_row, column=3, value=d.get('branch')).alignment = Alignment(horizontal="center")
            ws_detalle.cell(row=det_row, column=4, value=f"Viaje {t['tripIndex']}").alignment = Alignment(horizontal="center")
            ws_detalle.cell(row=det_row, column=5, value=t.get('orderCount')).alignment = Alignment(horizontal="center")
            ws_detalle.cell(row=det_row, column=6, value=t.get('timestamp')).alignment = Alignment(horizontal="center")
            
            estado_es = "Completado" if t.get('status') == 'completed' else "En Curso"
            c_est = ws_detalle.cell(row=det_row, column=7, value=estado_es)
            c_est.alignment = Alignment(horizontal="center")
            c_est.font = Font(name="Calibri", size=10, bold=True, color="2E7D32" if estado_es == "Completado" else "C67D00")

            ws_detalle.cell(row=det_row, column=8, value=", ".join(map(str, t.get('orders', [])))).alignment = Alignment(horizontal="left")
            ws_detalle.cell(row=det_row, column=9, value=", ".join(t.get('trackingIds', []))).alignment = Alignment(horizontal="left")

            for c_idx in range(1, 10):
                c = ws_detalle.cell(row=det_row, column=c_idx)
                c.border = thin_border
                if not c.font.bold:
                    c.font = font_regular

            det_row += 1

    # Ajuste anchos pestaña 2
    for col in ws_detalle.columns:
        col_letter = get_column_letter(col[0].column)
        if col_letter in ['B', 'F']:
            ws_detalle.column_dimensions[col_letter].width = 28
        elif col_letter in ['H', 'I']:
            ws_detalle.column_dimensions[col_letter].width = 45
        else:
            ws_detalle.column_dimensions[col_letter].width = 16

    # -------------------------------------------------------------
    # PESTAÑA 3: Diagnóstico y Auditoría de Órdenes Sin Completar
    # -------------------------------------------------------------
    ws_diag = wb.create_sheet(title="Auditoría 1200 Órdenes")
    ws_diag.views.sheetView[0].showGridLines = True

    ws_diag["A1"] = "ANÁLISIS DE CAUSA RAÍZ: ÓRDENES SIN COMPLETAR EN K6"
    ws_diag["A1"].font = font_title
    ws_diag["A2"] = "Evaluación de cuellos de botella en pasarela API y estado final del pipeline"
    ws_diag["A2"].font = font_subtitle

    filas_analisis = [
        ("Métrica Evaluada", "Resultado K6", "Impacto Operativo", "Causa Raíz Identificada"),
        ("Creación de Órdenes (POST /order/orders)", "52% éxito (1,842 OK / 1,676 Fail)", "3,500 órdenes solicitadas pero ~1,676 rechazadas", "La API devolvió unexpected EOF y resets TCP por saturación"),
        ("Conexiones y Gateway Timeout (504)", "9,638 peticiones fallidas (11.46%)", "Latencia p(95) subió a 19.15s (límite gateway)", "El servidor saturó el pool de conexiones del microservicio"),
        ("Drenaje de Órdenes (neuScenario)", "683 en accepted / 625 en pending", "~1,308 órdenes quedaron rezagadas", "Tasa de extracción (DRAIN_RATE=11) fue inferior al tráfico de entrada"),
        ("Pausas de Ciclo (STEP_SLEEP)", "15 segundos x 4 transiciones = 60s", "Cada lote tarda 1 minuto en procesarse", "Los VUs pasaban el 80% del tiempo durmiendo en lugar de completar lotes"),
        ("Check-in Concurrente de Flota", "240 choferes (4 olas de 60)", "Rechazos por DRIVER_HAS_ACTIVE_ORDER", "Reintentos de check-in en conductores que ya tenían pedidos asignados")
    ]

    diag_start_row = 4
    for r_idx, row_data in enumerate(filas_analisis):
        for c_idx, val in enumerate(row_data, 1):
            cell = ws_diag.cell(row=diag_start_row + r_idx, column=c_idx, value=val)
            cell.border = thin_border
            if r_idx == 0:
                cell.font = font_header
                cell.fill = fill_header
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.font = font_regular
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
                if r_idx % 2 == 1:
                    cell.fill = fill_zebra

    for col in ws_diag.columns:
        col_letter = get_column_letter(col[0].column)
        if col_letter in ['A', 'B']:
            ws_diag.column_dimensions[col_letter].width = 35
        elif col_letter in ['C', 'D']:
            ws_diag.column_dimensions[col_letter].width = 50

    output_path = os.path.join(os.path.dirname(__file__), '../Auditoria_Choferes_Viajes_3500.xlsx')
    wb.save(output_path)
    print(f"Excel generado exitosamente en: {output_path}")

if __name__ == '__main__':
    build_excel()
