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
            self.drawString(40, 760, "iUNGO Delivery — Prueba de Carga k6 (8,000 Órdenes / 45m Inyección + 20m Drenaje)")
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


def build_pdf(filename="Resumen_Ejecutivo_8000_Ordenes_1h.pdf"):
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

    story.append(Paragraph("Resumen Ejecutivo — Prueba de Carga k6 (8,000 Órdenes)", title_style))
    story.append(Paragraph("Escenario: 8,000 Órdenes en 45m + 20m Drenaje | Flota: 200 Conductores (4 Sucursales) | Entorno DEV", subtitle_style))
    story.append(Spacer(1, 8))

    meta_data = [
        ["Fecha de Ejecución", "25 de Noviembre de 2026 (fin: 16:54)", "Fuente", "reporte_8000_ordenes_1h.html"],
        ["Duración Ejecutada", "65 min (45m inyección + 20m drenaje)", "Peticiones HTTP", "104,426 reqs (99,099 OK / 5,327 fail)"],
        ["Flota Activa", "200 conductores (50/sucursal: 133, 137, 139, 140)", "Viajes Completados", "6,630 viajes (prom. 1.03 órd/viaje)"]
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
        "Se inyectaron <b>7,982 órdenes</b> (7,627 HTTP 200/201, 95.55%) con <b>200 conductores activos</b> y 32 shards en 2 páginas. "
        "Se completaron <b>6,721 órdenes</b> en 6,630 viajes. Bajo esta carga extrema (181 órd/min pico), la mediana HTTP se mantuvo en "
        "<b>577 ms</b>, pero las colas p<sub>90</sub>/p<sub>95</sub> superaron el SLA (p<sub>95</sub> = 11,881 ms &gt; 2,000 ms) por saturación de infraestructura DEV.",
        body_style
    ))

    kpi_data = [
        ["Métrica", "Resultado Obtenido", "Meta / SLA", "Estado"],
        ["Órdenes Intentadas / Creadas OK", "7,982 / 7,627 (95.55%)", "8,000 órdenes", "PARCIAL (355 fallos)"],
        ["Órdenes Asignadas (Get Assignment)", "6,818 / 6,818 (100.00%)", "100% asignadas", "CUMPLE"],
        ["Órdenes Completadas (completed)", "6,721 / 6,818 (98.58%)", "100% ciclo completo", "CUMPLE (98.6%)"],
        ["Latencia Mediana / Promedio HTTP", "577.43 ms / 2,578.07 ms", "< 1,000 ms avg", "SUPERA UMBRAL"],
        ["Latencia Percentil 90 / 95 (p90 / p95)", "8,335 ms / 11,881 ms", "p95 < 2,000 ms", "EXCEDE SLA"],
        ["Telemetría GPS con session_hash", "9,229 / 9,229 (100.00%)", ">= 98%", "CUMPLE (100%)"],
        ["Check-in / Working Status (200 drivers)", "98.19% / 99.38%", ">= 98%", "CUMPLE"],
        ["Conexiones WebSocket (Handshake 101)", "2,403 / 2,403 (2,599 ses.)", "Presencia estable", "CUMPLE (100%)"],
        ["Tasa de Error HTTP (http_req_failed)", "5.10% (5,327 / 104,426)", "< 2.00%", "EXCEDE SLA*"]
    ]
    story.append(styled_table(kpi_data, [210, 135, 100, 87]))

    # Section 2: Latencies
    story.append(Paragraph("2. Tiempos de Respuesta y Telemetría WebSocket", h2_style))
    lat_data = [
        ["Métrica (ms)", "Promedio", "Mínimo", "Mediana", "p(90)", "p(95)", "Máximo"],
        ["http_req_duration", "2,578.07", "139.30", "577.43", "8,335.03", "11,881.45", "31,361.79"],
        ["http_req_waiting (TTFB)", "2,571.16", "138.76", "567.46", "8,330.10", "11,876.58", "31,359.77"],
        ["http_req_connecting", "2.19", "0.00", "0.00", "0.00", "0.00", "2,163.40"],
        ["http_req_tls_handshaking", "4.79", "0.00", "0.00", "0.00", "0.00", "7,061.76"],
        ["ws_connecting", "382.15", "194.31", "304.08", "505.67", "686.79", "9,907.37"],
        ["ws_session_duration", "301,701.47", "233,777.69", "301,309.91", "301,594.02", "302,059.72", "900,232.61"]
    ]
    story.append(styled_table(lat_data, [142, 65, 60, 60, 65, 65, 75]))

    # Section 3: Checks
    story.append(Paragraph("3. Desglose de Validaciones Funcionales (Checks k6)", h2_style))
    checks_data = [
        ["Validación / Check", "Exitosos", "Fallidos", "% Éxito"],
        ["Create Order body has tracking_id", "7,982", "0", "100.00%"],
        ["Create Order status is 200 or 201", "7,627", "355", "95.55%"],
        ["Get Order Assignment is 200", "6,818", "0", "100.00%"],
        ["Batch update to sorted is 200/201", "6,749", "69", "98.99%"],
        ["Batch update to in_transit is 200/201", "6,577", "241", "96.47%"],
        ["Batch update to on_site is 200/201", "6,726", "92", "98.65%"],
        ["Batch update to completed is 200/201", "6,721", "97", "98.58%"],
        ["Update Driver Location is 200 or 201", "9,229", "0", "100.00%"],
        ["Driver WebSocket Handshake is 101", "2,403", "0", "100.00%"],
        ["Update Driver Working Status is 200", "2,583", "16", "99.38%"],
        ["Check-in Driver is success or already checked-in", "2,552", "47", "98.19%"],
        ["Get Orders is 200", "2,059", "3,809", "35.09%"]
    ]
    story.append(styled_table(checks_data, [272, 85, 85, 90]))

    # Section 4: Findings & Conclusions
    story.append(Paragraph("4. Hallazgos Técnicos y Conclusiones", h2_style))
    story.append(Paragraph(
        "• <b>Comportamiento de la Flota (200 Conductores):</b> Los 200 pilotos mantuvieron <b>98.19% de check-in</b>, <b>100% GPS</b> "
        "(9,229 pings) y <b>67,124 mensajes WebSocket</b> en 2,599 sesiones, completando 6,630 viajes sin colapsar.",
        bullet_style
    ))
    story.append(Paragraph(
        "• <b>*Techo de Infraestructura DEV (p95 = 11.88 s):</b> Aunque la mediana fue de 577 ms, la cola p95 subió a 11.88 s y el "
        "<b>71.5% de los errores HTTP</b> (3,809 de 5,327) se concentró en <i>GET /order/orders</i> (35.09% éxito), lo que limitó la lectura "
        "de órdenes asignadas (6,818 leídas de 7,627 creadas).",
        bullet_style
    ))
    story.append(Paragraph(
        "• <b>Conclusión de Capacidad:</b> El entorno DEV cumple SLAs cómodamente hasta <b>3,500 órd/h</b> (p95 = 1.46 s), roza el límite en "
        "<b>5,000 órd/h</b> (p95 = 2.10 s) y presenta degradación en la consulta de listados y cola p95 a <b>8,000 órd/h</b> (181 órd/min pico), "
        "requiriendo escalar réplicas/DB en Cloud Run si se busca certificar 8,000 órd/h bajo SLA &lt; 2 s.",
        bullet_style
    ))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF generado exitosamente: {filename}")


if __name__ == "__main__":
    build_pdf()
