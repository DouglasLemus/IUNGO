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
            self.drawString(40, 760, "iUNGO Delivery — Prueba de Carga k6 (3,500 Órdenes / 1 Hora)")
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


def build_pdf(filename="Resumen_Ejecutivo_3500_Ordenes_1h.pdf"):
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

    story.append(Paragraph("Resumen Ejecutivo — Prueba de Carga k6 (3,500 Órdenes)", title_style))
    story.append(Paragraph("Escenario: 3,500 Órdenes en 1 Hora | Flota: 100 Conductores (4 Sucursales) | Entorno DEV", subtitle_style))
    story.append(Spacer(1, 8))

    meta_data = [
        ["Fecha de Ejecución", "24 de Noviembre de 2026 (fin: 11:06)", "Fuente", "reporte_3500_ordenes_1h.html"],
        ["Duración Total", "60 minutos + gracefulStop", "Peticiones HTTP", "52,246 reqs (52,118 OK / 128 fail)"],
        ["Flota Activa", "100 conductores (25/sucursal: 133, 137, 139, 140)", "Viajes Completados", "2,303 viajes (prom. 1.63 órd/viaje)"]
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
        "La prueba superó exitosamente el objetivo de carga de <b>3,500 órdenes en 1 hora</b> (58.33 órdenes/minuto), "
        "completando el 100% de las órdenes generadas (3,501 nuevas + 263 órdenes drenadas en curso = 3,764 entregas) "
        "y cumpliendo todos los SLAs contractuales de latencia (p<sub>95</sub> &lt; 2,000 ms) y tasa de error (&lt; 2.00%).",
        body_style
    ))

    kpi_data = [
        ["Métrica", "Resultado Obtenido", "Meta / SLA", "Estado"],
        ["Órdenes Creadas (POST /order/orders)", "3,501 / 3,501", "3,500 órdenes", "CUMPLE (100%)"],
        ["Órdenes Asignadas y Completadas", "3,764 / 3,764", "100% ciclo completo", "CUMPLE (100%)"],
        ["Tasa de Error HTTP (http_req_failed)", "0.24% (128 / 52,246)", "< 2.00%", "CUMPLE (Óptimo)"],
        ["Latencia Promedio HTTP (http_req_duration)", "677.51 ms", "< 1,000 ms", "CUMPLE"],
        ["Latencia Percentil 90 (p90)", "1,259.85 ms", "< 1,500 ms", "CUMPLE"],
        ["Latencia Percentil 95 (p95)", "1,552.48 ms", "< 2,000 ms", "CUMPLE"],
        ["Telemetría GPS con session_hash", "3,496 / 3,497 (99.97%)", ">= 98%", "CUMPLE"],
        ["Conexiones WebSocket (Handshake 101)", "1,094 / 1,094 (1,194 ses.)", "Presencia estable", "CUMPLE (100%)"]
    ]
    story.append(styled_table(kpi_data, [210, 130, 105, 87]))

    # Section 2: Latencies
    story.append(Paragraph("2. Tiempos de Respuesta y Telemetría WebSocket", h2_style))
    lat_data = [
        ["Métrica (ms)", "Promedio", "Mínimo", "Mediana", "p(90)", "p(95)", "Máximo"],
        ["http_req_duration", "677.51", "139.11", "395.10", "1,259.85", "1,552.48", "60,004.32"],
        ["http_req_waiting (TTFB)", "673.88", "110.23", "389.52", "1,255.39", "1,546.83", "60,004.32"],
        ["http_req_connecting", "1.78", "0.00", "0.00", "0.00", "0.00", "1,051.91"],
        ["http_req_tls_handshaking", "3.54", "0.00", "0.00", "0.00", "0.00", "1,362.50"],
        ["ws_connecting", "330.96", "194.92", "283.63", "401.27", "554.11", "13,459.43"],
        ["ws_session_duration", "302,094.42", "172,344.65", "301,276.83", "301,361.79", "301,462.04", "900,285.43"]
    ]
    story.append(styled_table(lat_data, [142, 65, 60, 60, 65, 65, 75]))

    # Section 3: Checks
    story.append(Paragraph("3. Desglose de Validaciones Funcionales (Checks k6)", h2_style))
    checks_data = [
        ["Validación / Check", "Exitosos", "Fallidos", "% Éxito"],
        ["Create Order status is 200 or 201", "3,501", "0", "100.00%"],
        ["Create Order body has tracking_id", "3,501", "0", "100.00%"],
        ["Get Order Assignment is 200", "3,764", "0", "100.00%"],
        ["Batch update to sorted is 200/201", "3,764", "0", "100.00%"],
        ["Batch update to in_transit is 200/201", "3,764", "0", "100.00%"],
        ["Batch update to on_site is 200/201", "3,764", "0", "100.00%"],
        ["Batch update to completed is 200/201", "3,764", "0", "100.00%"],
        ["Get Orders is 200", "838", "0", "100.00%"],
        ["Driver WebSocket Handshake is 101", "1,094", "0", "100.00%"],
        ["Update Driver Location is 200 or 201", "3,496", "1", "99.97%"],
        ["Update Driver Working Status is 200", "1,188", "6", "99.50%"],
        ["Check-in Driver is success or already checked-in", "1,188", "6", "99.50%"]
    ]
    story.append(styled_table(checks_data, [272, 85, 85, 90]))

    # Section 4: Findings & Conclusions
    story.append(Paragraph("4. Hallazgos Técnicos y Conclusiones", h2_style))
    story.append(Paragraph(
        "• <b>Reducción Drástica de Errores (7.63% → 0.24%):</b> Tras corregir la gestión de <i>x-driver-session</i> en <i>neuFlow.js</i>, "
        "desaparecieron los errores 403. Los checks de estado laboral y check-in subieron al <b>99.50%</b>, y el 100% de las órdenes pasó todas sus fases sin fallos.",
        bullet_style
    ))
    story.append(Paragraph(
        "• <b>Eficiencia de la Flota (100 Conductores):</b> Se completaron <b>2,303 viajes</b> con un promedio de <b>1.63 órdenes por viaje</b> "
        "(p90 = 3, p95 = 4, máximo = 5 órdenes/viaje), absorbiendo las 3,501 órdenes sin saturación ni colas rezagadas.",
        bullet_style
    ))
    story.append(Paragraph(
        "• <b>Comportamiento bajo Carga (3.5x):</b> Pese a multiplicar el volumen por 3.5x respecto a la prueba de 1,000 órdenes, "
        "la latencia p95 solo subió de 1,233 ms a <b>1,552 ms</b> (margen de ~448 ms por debajo del límite SLA de 2,000 ms), y los 1,194 sockets mantuvieron "
        "<b>31,150 mensajes</b> bidireccionales estables (16,769 recibidos / 14,381 enviados).",
        bullet_style
    ))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF generado exitosamente: {filename}")


if __name__ == "__main__":
    build_pdf()
