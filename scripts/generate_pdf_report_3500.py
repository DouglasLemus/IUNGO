import os
import shutil
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
)
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    """Canvas de dos pasadas para calcular y numerar 'Página X de Y'."""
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
        
        # Header (páginas > 1)
        if self._pageNumber > 1:
            self.drawString(54, letter[1] - 36, "IUNGO Platform — Reporte Ejecutivo de Estrés K6 (3,500 Órdenes / 80 Pilotos)")
            self.setStrokeColor(colors.HexColor("#E2E8F0"))
            self.setLineWidth(0.5)
            self.line(54, letter[1] - 42, letter[0] - 54, letter[1] - 42)
        
        # Footer
        page_text = f"Página {self._pageNumber} de {page_count}"
        self.drawRightString(letter[0] - 54, 30, page_text)
        self.drawString(54, 30, "Confidencial — Para uso interno | Gonau / IUNGO Performance Engineering")
        self.setStrokeColor(colors.HexColor("#E2E8F0"))
        self.setLineWidth(0.5)
        self.line(54, 40, letter[0] - 54, 40)
        self.restoreState()

def build_pdf(filename="resumen ejecutivo 3500 ordenes 1 hora 80 pilotos.pdf"):
    doc = SimpleDocTemplate(
        filename,
        pagesize=letter,
        leftMargin=44,
        rightMargin=44,
        topMargin=46,
        bottomMargin=46
    )

    styles = getSampleStyleSheet()
    
    # Paleta de colores ejecutiva
    c_primary = colors.HexColor("#0F172A")    # Slate 900
    c_secondary = colors.HexColor("#1E293B")  # Slate 800
    c_accent = colors.HexColor("#0284C7")     # Sky 600
    c_warning_text = colors.HexColor("#B45309") # Amber 700
    c_warning_bg = colors.HexColor("#FEF3C7")   # Amber 100
    c_warning_border = colors.HexColor("#F59E0B") # Amber 500
    c_bg_light = colors.HexColor("#F8FAFC")   # Slate 50
    c_border = colors.HexColor("#E2E8F0")     # Slate 200
    c_text = colors.HexColor("#334155")       # Slate 700
    c_muted = colors.HexColor("#64748B")      # Slate 500

    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=18,
        leading=22,
        textColor=c_primary
    )

    subtitle_style = ParagraphStyle(
        'DocSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=10.5,
        leading=14,
        textColor=c_muted
    )

    h1_style = ParagraphStyle(
        'H1',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        textColor=c_secondary,
        spaceBefore=10,
        spaceAfter=5
    )

    body_style = ParagraphStyle(
        'Body',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11.5,
        textColor=c_text
    )

    badge_warning = ParagraphStyle(
        'BadgeWarning',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        textColor=c_warning_text,
        alignment=1
    )

    th_style = ParagraphStyle(
        'TH',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        textColor=colors.white
    )

    td_style = ParagraphStyle(
        'TD',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7.5,
        leading=10,
        textColor=c_text
    )

    td_bold = ParagraphStyle(
        'TDBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7.5,
        leading=10,
        textColor=c_secondary
    )

    kpi_num = ParagraphStyle(
        'KPINum',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=15,
        leading=18,
        textColor=c_accent,
        alignment=1
    )

    kpi_num_warn = ParagraphStyle(
        'KPINumWarn',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=15,
        leading=18,
        textColor=c_warning_text,
        alignment=1
    )

    kpi_label = ParagraphStyle(
        'KPILabel',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7,
        leading=9,
        textColor=c_muted,
        alignment=1
    )

    story = []

    # Encabezado Principal
    story.append(Paragraph("INFORME EJECUTIVO DE RENDIMIENTO K6 — ESTRÉS MASIVO", title_style))
    story.append(Paragraph("Validación de Límite de Capacidad y Despacho: 3,500 Órdenes en 1 Hora (80 Pilotos)", subtitle_style))
    story.append(Spacer(1, 8))

    # Barra de Metadatos y Veredicto
    meta_table_data = [
        [
            Paragraph("<b>Fecha:</b> 13 de Octubre de 2026<br/><b>Entorno:</b> dev.api.sv.gonau.com", td_style),
            Paragraph("<b>Duración:</b> 1h 01m 52s<br/><b>Peticiones HTTP:</b> 69,845 (18.8 RPS)", td_style),
            Paragraph("<b>Flota:</b> 80 Pilotos (20/sucursal)<br/><b>Sucursales:</b> 133, 137, 139, 140", td_style),
            Paragraph("VEREDICTO:<br/><b>⚠️ 87.5% COMPLETADO</b><br/>(434 Remanentes por Flota Llena)", badge_warning)
        ]
    ]
    meta_table = Table(meta_table_data, colWidths=[130, 125, 130, 139])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), c_bg_light),
        ('BOX', (0,0), (-1,-1), 1, c_border),
        ('INNERGRID', (0,0), (-1,-1), 0.5, c_border),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 7),
        ('RIGHTPADDING', (0,0), (-1,-1), 7),
        ('BACKGROUND', (3,0), (3,0), c_warning_bg),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # Scorecards / KPI Grid
    kpi_data = [
        [
            Paragraph("3,470", kpi_num),
            Paragraph("3,036", kpi_num),
            Paragraph("434", kpi_num_warn),
            Paragraph("80", kpi_num),
            Paragraph("99.73%", kpi_num),
            Paragraph("1.03 s", kpi_num)
        ],
        [
            Paragraph("Órdenes Creadas", kpi_label),
            Paragraph("Entregadas (87.5%)", kpi_label),
            Paragraph("Remanentes (12.5%)", kpi_label),
            Paragraph("Pilotos Activos", kpi_label),
            Paragraph("Tasa Éxito Checks", kpi_label),
            Paragraph("Latencia Promedio", kpi_label)
        ]
    ]
    kpi_table = Table(kpi_data, colWidths=[87, 87, 87, 87, 88, 88])
    kpi_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.white),
        ('BOX', (0,0), (-1,-1), 1, c_border),
        ('INNERGRID', (0,0), (-1,-1), 0.5, c_border),
        ('TOPPADDING', (0,0), (-1,0), 5),
        ('BOTTOMPADDING', (0,0), (-1,0), 2),
        ('TOPPADDING', (0,1), (-1,1), 2),
        ('BOTTOMPADDING', (0,1), (-1,1), 5),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ]))
    story.append(kpi_table)
    story.append(Spacer(1, 10))

    # Sección 1: Tablero de Cumplimiento de SLAs
    story.append(Paragraph("1. Tablero de SLAs y Estado Final de la Operación", h1_style))
    
    sla_data = [
        [
            Paragraph("Métrica Evaluada", th_style),
            Paragraph("Resultado Real", th_style),
            Paragraph("Meta / SLA", th_style),
            Paragraph("Estado", th_style),
            Paragraph("Diagnóstico Técnico", th_style)
        ],
        [
            Paragraph("<b>Órdenes Finalizadas (`completed`)</b>", td_style),
            Paragraph("<b>3,036 órdenes (87.5%)</b>", td_bold),
            Paragraph("3,500 órdenes", td_style),
            Paragraph("🟢 Exitoso", td_bold),
            Paragraph("Se despacharon y entregaron punta a punta con éxito.", td_style)
        ],
        [
            Paragraph("<b>Órdenes en Reparto (`accepted`)</b>", td_style),
            Paragraph("<b>235 órdenes (6.8%)</b>", td_bold),
            Paragraph("0 órdenes", td_style),
            Paragraph("⚠️ Saturación", td_bold),
            Paragraph("Flota al 98% de cupo máximo (80 choferes x 3 órdenes máx = 240).", td_style)
        ],
        [
            Paragraph("<b>Órdenes en Cola (`pending`)</b>", td_style),
            Paragraph("<b>199 órdenes (5.7%)</b>", td_bold),
            Paragraph("0 órdenes", td_style),
            Paragraph("⏳ En Espera", td_bold),
            Paragraph("Retenidas por el backend: no había choferes libres disponibles.", td_style)
        ],
        [
            Paragraph("<b>Total Remanente sin Cerrar</b>", td_style),
            Paragraph("<b>434 órdenes (12.5%)</b>", td_bold),
            Paragraph("0 órdenes", td_style),
            Paragraph("⚠️ Observación", td_bold),
            Paragraph("Casi 500 órdenes pendientes al cortar la prueba en el min 58.", td_style)
        ],
        [
            Paragraph("<b>Aserciones Lógicas (`checks`)</b>", td_style),
            Paragraph("<b>99.73%</b> (69,369 / 69,556)", td_bold),
            Paragraph("> 99.00%", td_style),
            Paragraph("🟢 Aprobado", td_bold),
            Paragraph("Alta integridad funcional a pesar del tráfico extremo de red.", td_style)
        ],
        [
            Paragraph("<b>Tasa de Fallos de Red HTTP</b>", td_style),
            Paragraph("<b>0.26%</b> (187 / 69,845)", td_bold),
            Paragraph("< 2.00%", td_style),
            Paragraph("🟢 Aprobado", td_bold),
            Paragraph("Disponibilidad de API robusta; fallos aislados por timeouts.", td_style)
        ],
        [
            Paragraph("<b>Latencia Promedio / Mediana</b>", td_style),
            Paragraph("<b>1.03 s / 808 ms</b>", td_bold),
            Paragraph("< 2.00 s", td_style),
            Paragraph("🟢 Aprobado", td_bold),
            Paragraph("Carga sostenida de 18.8 RPS multiplicó x2 el tiempo normal.", td_style)
        ],
        [
            Paragraph("<b>Percentil 95 (P95)</b>", td_style),
            Paragraph("<b>2.39 s</b> (Pico: 27.5s)", td_bold),
            Paragraph("< 2.00 s (SLA)", td_style),
            Paragraph("❌ Superado", td_bold),
            Paragraph("Contienda de base de datos en DEV generó colas de espera.", td_style)
        ]
    ]

    sla_table = Table(sla_data, colWidths=[125, 95, 75, 75, 154])
    sla_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_secondary),
        ('BOX', (0,0), (-1,-1), 1, c_border),
        ('INNERGRID', (0,0), (-1,-1), 0.5, c_border),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 3.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3.5),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, c_bg_light]),
    ]))
    story.append(sla_table)
    story.append(Spacer(1, 10))

    # Sección 2: Desglose de Escenarios K6
    story.append(Paragraph("2. Desglose de Ejecución por Escenario", h1_style))
    
    scenarios_data = [
        [
            Paragraph("Escenario", th_style),
            Paragraph("Tasa / Configuración", th_style),
            Paragraph("VUs Reales", th_style),
            Paragraph("Duración", th_style),
            Paragraph("Resultado y Comportamiento", th_style)
        ],
        [
            Paragraph("<b>customers_creating_orders</b><br/>Inyección de clientes", td_style),
            Paragraph("70 órdenes/min<br/>(1.17 iters/s)", td_style),
            Paragraph("26 VUs", td_style),
            Paragraph("50m 0s", td_style),
            Paragraph("3,470 órdenes creadas exitosamente (29 fallos por timeout HTTP).", td_style)
        ],
        [
            Paragraph("<b>driver_setup</b><br/>Check-in inicial de flota", td_style),
            Paragraph("1 iteración compartida", td_style),
            Paragraph("1 VU", td_style),
            Paragraph("2m 13s", td_style),
            Paragraph("80 choferes registrados en 2 grupos escalonados.", td_style)
        ],
        [
            Paragraph("<b>neu_processing_orders</b><br/>Cocina y despacho continuo", td_style),
            Paragraph("4 lotes/min<br/>(0.07 iters/s)", td_style),
            Paragraph("25 VUs", td_style),
            Paragraph("58m 0s<br/>(+5m graceful)", td_style),
            Paragraph("232 lotes procesados. Despachó 3,036 órdenes y retuvo 235 al corte.", td_style)
        ]
    ]
    scenarios_table = Table(scenarios_data, colWidths=[120, 95, 70, 75, 164])
    scenarios_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_secondary),
        ('BOX', (0,0), (-1,-1), 1, c_border),
        ('INNERGRID', (0,0), (-1,-1), 0.5, c_border),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 3.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3.5),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, c_bg_light]),
    ]))
    story.append(scenarios_table)

    # Salto a Página 2
    story.append(PageBreak())

    # Sección 3: Distribución por Sucursal
    story.append(Paragraph("3. Distribución de Carga y Rendimiento por Sucursal (80 Pilotos)", h1_style))
    
    branch_data = [
        [
            Paragraph("Sucursal", th_style),
            Paragraph("ID", th_style),
            Paragraph("Pilotos", th_style),
            Paragraph("Órdenes Creadas", th_style),
            Paragraph("Entregadas", th_style),
            Paragraph("En Reparto", th_style),
            Paragraph("En Cola", th_style)
        ],
        [
            Paragraph("<b>DLTEST-01</b>", td_style),
            Paragraph("133", td_style),
            Paragraph("20 choferes", td_style),
            Paragraph("868 órdenes", td_style),
            Paragraph("759 entregadas", td_bold),
            Paragraph("59 órdenes", td_style),
            Paragraph("50 pendientes", td_style)
        ],
        [
            Paragraph("<b>DLTEST-02</b>", td_style),
            Paragraph("137", td_style),
            Paragraph("20 choferes", td_style),
            Paragraph("868 órdenes", td_style),
            Paragraph("759 entregadas", td_bold),
            Paragraph("59 órdenes", td_style),
            Paragraph("50 pendientes", td_style)
        ],
        [
            Paragraph("<b>DLTEST-03</b>", td_style),
            Paragraph("139", td_style),
            Paragraph("20 choferes", td_style),
            Paragraph("867 órdenes", td_style),
            Paragraph("759 entregadas", td_bold),
            Paragraph("58 órdenes", td_style),
            Paragraph("50 pendientes", td_style)
        ],
        [
            Paragraph("<b>DLTEST-04</b>", td_style),
            Paragraph("140", td_style),
            Paragraph("20 choferes", td_style),
            Paragraph("867 órdenes", td_style),
            Paragraph("759 entregadas", td_bold),
            Paragraph("59 órdenes", td_style),
            Paragraph("49 pendientes", td_style)
        ],
        [
            Paragraph("<b>TOTALES / GLOBAL</b>", td_bold),
            Paragraph("<b>4 Suc.</b>", td_bold),
            Paragraph("<b>80 choferes</b>", td_bold),
            Paragraph("<b>3,470 órdenes</b>", td_bold),
            Paragraph("<b>3,036 (87.5%)</b>", td_bold),
            Paragraph("<b>235 (6.8%)</b>", td_bold),
            Paragraph("<b>199 (5.7%)</b>", td_bold)
        ]
    ]
    branch_table = Table(branch_data, colWidths=[90, 45, 65, 80, 84, 80, 80])
    branch_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_secondary),
        ('BOX', (0,0), (-1,-1), 1, c_border),
        ('INNERGRID', (0,0), (-1,-1), 0.5, c_border),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 3.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3.5),
        ('BACKGROUND', (0,-1), (-1,-1), colors.HexColor("#EFF6FF")),
    ]))
    story.append(branch_table)
    story.append(Spacer(1, 10))

    # Sección 4: Diagnóstico Técnico: ¿Por qué quedaron 434 órdenes sin finalizar?
    story.append(Paragraph("4. Diagnóstico Técnico: ¿Por qué quedaron 434 órdenes pendientes?", h1_style))
    
    diag_box_data = [
        [
            Paragraph(
                "<b>1. Saturación Total de la Flota (Techo Físico Alcanzado):</b><br/>"
                "• El backend limita a cada conductor a un máximo de <b>3 órdenes activas simultáneas</b>. Para 80 conductores, la capacidad instantánea máxima del sistema es de exactamente <b>240 órdenes en vuelo</b>.<br/>"
                "• Al corte del minuto 58, había <b>235 órdenes en estado <code>accepted</code> (98% del cupo máximo)</b>. Como no existía ningún chofer desocupado, el algoritmo de asignación retuvo forzosamente las <b>199 órdenes restantes en cola <code>pending</code></b>.<br/><br/>"
                "<b>2. Restricción de Tiempos (>= 30s) y Falta de Ventana de Drenado:</b><br/>"
                "• Cada viaje de entrega requiere como mínimo <b>150 segundos (2.5 minutos)</b>: sorted (30s) + in_transit (30s) + on_site (30s) + completed (30s) + check-in (30s).<br/>"
                "• La inyección de clientes continuó hasta el <b>minuto 50</b>. Las ~400 órdenes creadas entre los minutos 44 y 50 no tuvieron ventana cronológica para que los choferes concluyeran el viaje en curso y realizaran un viaje adicional antes de que k6 detuviera el escenario de cocina en el minuto 58. <b>Faltaron entre 5 y 7 minutos adicionales de drenado</b>.<br/><br/>"
                "<b>3. Sobrelapamiento de VUs en Neu (Contienda de Concurrencia):</b><br/>"
                "• <code>neu_processing_orders</code> despertaba un VU cada 15s pero cada VU dormía 30s antes de mover a <code>sorted</code>. Los VUs subsiguientes consultaban <code>accepted</code> y tomaban el mismo lote, generando <b>69,845 peticiones HTTP</b> (actualizando las mismas órdenes en paralelo). Esto provocó picos de latencia de 27.5s, timeouts 504 y los 60 errores de <code>DRIVER_ALREADY_CHECKED_IN</code>.",
                td_style
            )
        ]
    ]
    diag_box = Table(diag_box_data, colWidths=[524])
    diag_box.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), c_warning_bg),
        ('BOX', (0,0), (-1,-1), 1, c_warning_border),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(diag_box)
    story.append(Spacer(1, 10))

    # Sección 5: Plan de Acción para 100% de Éxito
    story.append(Paragraph("5. Plan de Acción Recomendado para Completar el 100%", h1_style))
    
    actions = [
        Paragraph("<b>1. Rediseñar la Ventana de Inyección (Dar 18 min de Drenado):</b> Inyectar las 3,500 órdenes en <b>42 minutos</b> (83 órdenes/min) en vez de 50m. Esto concede 18 minutos libres al final de la hora para que los 80 pilotos evacúen con holgura las últimas rondas de pedidos.", body_style),
        Paragraph("<b>2. Desacoplar Estados en NeuFlow:</b> Cambiar el estado de las órdenes a <code>sorted</code> inmediatamente al tomarlas, manteniendo los descansos de 30s entre los siguientes estados. Esto elimina el tráfico duplicado, reduce las peticiones a la mitad (~35,000) y elimina los errores de check-in.", body_style),
        Paragraph("<b>3. Escalado Óptimo de Flota:</b> Con 80 pilotos y ciclos de 2.5 min, la capacidad física sostenible es de 3,000 órdenes/hora. Para procesar 3,500 órdenes continuas con 0 acumulación de cola, se requiere dimensionar la flota a <b>95 a 100 pilotos</b> (~24 por sucursal).", body_style)
    ]
    
    for a in actions:
        story.append(a)
        story.append(Spacer(1, 3))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF generado exitosamente: {filename}")
    
    # Generar copia con nombre corto
    short_name = "resumen ejecutivo 3500 ordenes 1 hora.pdf"
    shutil.copyfile(filename, short_name)
    print(f"Copia generada exitosamente: {short_name}")

if __name__ == "__main__":
    build_pdf()
