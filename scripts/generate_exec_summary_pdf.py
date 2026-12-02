from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.pdfgen import canvas


class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748B"))

        if self._pageNumber > 1:
            self.drawString(40, 760, "iUNGO Delivery — Prueba de Carga k6 (1,000 Órdenes / 1 Hora)")
            self.setStrokeColor(colors.HexColor("#CBD5E1"))
            self.setLineWidth(0.5)
            self.line(40, 754, 572, 754)

        self.drawRightString(572, 24, f"Página {self._pageNumber} de {page_count}")
        self.drawString(40, 24, "Confidencial — Uso Interno | Reporte Técnico de Performance QA (Entorno DEV)")
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.5)
        self.line(40, 34, 572, 34)
        self.restoreState()


def styled_table(data, col_widths, header_bg="#1E293B"):
    t = Table(data, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor(header_bg)),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 8.5),
        ('ALIGN', (0, 0), (-1, 0), 'LEFT'),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 6),
        ('TOPPADDING', (0, 0), (-1, 0), 6),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 8),
        ('TEXTCOLOR', (0, 1), (-1, -1), colors.HexColor('#1E293B')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#CBD5E1')),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 1), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 4),
    ]))
    return t


def build_pdf(filename="Resumen_Ejecutivo_1000_Ordenes_1h.pdf"):
    doc = SimpleDocTemplate(
        filename,
        pagesize=letter,
        leftMargin=40,
        rightMargin=40,
        topMargin=42,
        bottomMargin=45
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'DocTitle', parent=styles['Normal'],
        fontName='Helvetica-Bold', fontSize=17, leading=21, textColor=colors.HexColor('#0F172A')
    )
    subtitle_style = ParagraphStyle(
        'DocSub', parent=styles['Normal'],
        fontName='Helvetica', fontSize=10, leading=14, textColor=colors.HexColor('#475569')
    )
    h2_style = ParagraphStyle(
        'H2', parent=styles['Normal'],
        fontName='Helvetica-Bold', fontSize=11.5, leading=15, textColor=colors.HexColor('#0F172A'),
        spaceBefore=12, spaceAfter=6
    )
    body_style = ParagraphStyle(
        'Body', parent=styles['Normal'],
        fontName='Helvetica', fontSize=9, leading=13, textColor=colors.HexColor('#334155'),
        spaceAfter=6
    )
    bullet_style = ParagraphStyle(
        'Bullet', parent=body_style,
        leftIndent=12, bulletIndent=4, spaceAfter=4
    )

    story = []

    # Title
    story.append(Paragraph("Resumen Ejecutivo — Prueba de Carga k6", title_style))
    story.append(Paragraph("Escenario: 1,000 Órdenes en 1 Hora | Flota: 40 Conductores (4 Sucursales) | Entorno DEV", subtitle_style))
    story.append(Spacer(1, 8))

    meta_data = [
        ["Fecha de Ejecución", "24 de Noviembre de 2026 (08:42 – 09:42)", "Fuente", "reporte_1000_ordenes_1h.html"],
        ["Duración Total", "60 minutos + gracefulStop", "Peticiones HTTP", "19,402 reqs (5.39 req/s)"],
        ["Flota Activa", "40 conductores (10/sucursal: 133, 137, 139, 140)", "Viajes Completados", "935 viajes (prom. 1.07 órd/viaje)"]
    ]
    meta_table = Table(meta_data, colWidths=[95, 195, 95, 147])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), colors.HexColor('#F1F5F9')),
        ('BACKGROUND', (2, 0), (2, -1), colors.HexColor('#F1F5F9')),
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (2, 0), (2, -1), 'Helvetica-Bold'),
        ('FONTNAME', (1, 0), (1, -1), 'Helvetica'),
        ('FONTNAME', (3, 0), (3, -1), 'Helvetica'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.HexColor('#1E293B')),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#CBD5E1')),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(meta_table)

    # Section 1: KPIs
    story.append(Paragraph("1. Indicadores Clave de Desempeño (KPIs)", h2_style))
    story.append(Paragraph(
        "La prueba alcanzó el <b>100% del volumen objetivo</b> (1,001 órdenes creadas y completadas de punta a punta) "
        "sin acumulación en colas pendientes y cumpliendo los SLAs de latencia HTTP (p<sub>95</sub> &lt; 2,000 ms).",
        body_style
    ))

    kpi_data = [
        ["Métrica", "Resultado Obtenido", "Meta / SLA", "Estado"],
        ["Órdenes Creadas (POST /order/orders)", "1,001 / 1,001", "1,000 órdenes", "CUMPLE (100%)"],
        ["Órdenes Asignadas y Completadas", "1,001 / 1,001", "100% ciclo completo", "CUMPLE (100%)"],
        ["Latencia Promedio HTTP (http_req_duration)", "513.97 ms", "< 1,000 ms", "CUMPLE"],
        ["Latencia Percentil 90 (p90)", "1,030.67 ms", "< 1,500 ms", "CUMPLE"],
        ["Latencia Percentil 95 (p95)", "1,233.47 ms", "< 2,000 ms", "CUMPLE"],
        ["Telemetría GPS con session_hash", "1,415 / 1,415", "100% entregas GPS", "CUMPLE (100%)"],
        ["Conexiones WebSocket (Handshake 101)", "440 / 440 (480 ses.)", "Presencia estable", "CUMPLE (100%)"],
        ["Tasa Global HTTP no-200 (http_req_failed)", "7.63% (1,480 / 19,402)", "< 2.00% (SLA)", "OBSERVACIÓN*"]
    ]
    story.append(styled_table(kpi_data, [210, 125, 110, 87]))

    # Section 2: Latencies
    story.append(Paragraph("2. Tiempos de Respuesta y Telemetría WebSocket", h2_style))
    lat_data = [
        ["Métrica (ms)", "Promedio", "Mínimo", "Mediana", "p(90)", "p(95)", "Máximo"],
        ["http_req_duration", "513.97", "75.10", "318.72", "1,030.67", "1,233.47", "31,848.45"],
        ["http_req_waiting (TTFB)", "510.39", "74.71", "314.97", "1,026.07", "1,229.27", "31,843.73"],
        ["http_req_connecting", "1.65", "0.00", "0.00", "0.00", "0.00", "95.46"],
        ["http_req_tls_handshaking", "2.76", "0.00", "0.00", "0.00", "0.00", "294.26"],
        ["ws_connecting", "334.40", "197.71", "266.46", "393.56", "811.57", "2,148.60"],
        ["ws_session_duration", "301,265.85", "301,198.97", "301,253.51", "301,315.23", "301,336.54", "301,646.14"]
    ]
    story.append(styled_table(lat_data, [142, 65, 60, 60, 65, 65, 75]))

    # Section 3: Checks
    story.append(Paragraph("3. Desglose de Validaciones Funcionales (Checks k6)", h2_style))
    checks_data = [
        ["Validación / Check", "Exitosos", "Fallidos", "% Éxito"],
        ["Create Order status is 200 or 201", "1,001", "0", "100.00%"],
        ["Create Order body has tracking_id", "1,001", "0", "100.00%"],
        ["Get Order Assignment is 200", "1,001", "0", "100.00%"],
        ["Batch update to sorted is 200/201", "1,001", "0", "100.00%"],
        ["Batch update to in_transit is 200/201", "1,001", "0", "100.00%"],
        ["Batch update to on_site is 200/201", "1,001", "0", "100.00%"],
        ["Batch update to completed is 200/201", "1,001", "0", "100.00%"],
        ["Get Orders is 200", "408", "0", "100.00%"],
        ["Update Driver Location is 200 or 201", "1,415", "0", "100.00%"],
        ["Get Driver CheckIn Status is 200", "639", "0", "100.00%"],
        ["Driver WebSocket Handshake is 101", "440", "0", "100.00%"],
        ["Check-in Driver is success or already checked-in", "479", "105", "82.02%"],
        ["Update Driver Working Status is 200", "479", "640", "42.81%"]
    ]
    story.append(styled_table(checks_data, [272, 85, 85, 90]))

    # Section 4: Findings & Next Steps
    story.append(Paragraph("4. Hallazgos Técnicos y Acciones Tomadas", h2_style))
    story.append(Paragraph(
        "• <b>Capacidad de Flota Validada:</b> Escalar a 40 conductores (10 por sucursal) eliminó los cuellos de botella en las 4 sucursales, "
        "manteniendo un promedio de 1.07 pedidos por viaje y completando los 1,001 pedidos sin órdenes rezagadas.",
        bullet_style
    ))
    story.append(Paragraph(
        "• <b>*Causa de los 403 en http_req_failed (7.63%):</b> Ninguna orden de cliente ni ping GPS falló. Los 745 fallos en checks "
        "(640 en Working Status y 105 en Check-in) provinieron exclusivamente de llamadas post-entrega en <i>neuFlow.js</i> que no incluían "
        "la cabecera móvil <i>x-driver-session</i>. <b>Ya fue corregido en neuFlow.js</b> delegando la sesión móvil únicamente a <i>driverWebSocketFlow.js</i>.",
        bullet_style
    ))
    story.append(Paragraph(
        "• <b>Siguiente Paso (3,500 Órdenes / 1 Hora):</b> Con el fix aplicado y escalando a 100 conductores (25 por sucursal) en "
        "<i>tests/test-3500-orders-1h.js</i>, la arquitectura queda lista para validar la carga objetivo de 58.33 órdenes/minuto.",
        bullet_style
    ))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF generado exitosamente: {filename}")


if __name__ == "__main__":
    build_pdf()
