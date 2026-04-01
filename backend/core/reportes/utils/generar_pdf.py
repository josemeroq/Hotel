# core/reportes/utils/generar_pdf.py

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, A4
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.enums import TA_CENTER, TA_RIGHT, TA_LEFT
from django.conf import settings
import os
from datetime import datetime
from decimal import Decimal


class GeneradorPDF:
    """Clase para generar reportes en PDF con ReportLab"""
    
    def __init__(self):
        self.styles = getSampleStyleSheet()
        self._configurar_estilos()
    
    def _configurar_estilos(self):
        """Configurar estilos personalizados"""
        # Estilo para título principal
        self.styles.add(ParagraphStyle(
            name='TituloReporte',
            parent=self.styles['Heading1'],
            fontSize=18,
            textColor=colors.HexColor('#1a365d'),
            spaceAfter=30,
            alignment=TA_CENTER,
            fontName='Helvetica-Bold'
        ))
        
        # Estilo para subtítulos
        self.styles.add(ParagraphStyle(
            name='Subtitulo',
            parent=self.styles['Heading2'],
            fontSize=14,
            textColor=colors.HexColor('#2d3748'),
            spaceAfter=12,
            spaceBefore=12,
            fontName='Helvetica-Bold'
        ))
        
        # Estilo para información secundaria
        self.styles.add(ParagraphStyle(
            name='InfoSecundaria',
            parent=self.styles['Normal'],
            fontSize=10,
            textColor=colors.HexColor('#4a5568'),
            alignment=TA_LEFT
        ))
    
    def _crear_encabezado(self, titulo, fecha_inicio, fecha_fin):
        """Crear encabezado del reporte"""
        elementos = []
        
        # Título
        elementos.append(Paragraph(titulo, self.styles['TituloReporte']))
        elementos.append(Spacer(1, 0.2*inch))
        
        # Período - formatear fechas correctamente
        if fecha_inicio and fecha_fin:
            # Convertir a string si son objetos date
            fecha_inicio_str = fecha_inicio.strftime('%d/%m/%Y') if hasattr(fecha_inicio, 'strftime') else str(fecha_inicio)
            fecha_fin_str = fecha_fin.strftime('%d/%m/%Y') if hasattr(fecha_fin, 'strftime') else str(fecha_fin)
            periodo = f"Período: {fecha_inicio_str} - {fecha_fin_str}"
        else:
            periodo = "Período: No especificado"
        
        elementos.append(Paragraph(periodo, self.styles['InfoSecundaria']))
        
        # Fecha de generación
        fecha_gen = f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M')}"
        elementos.append(Paragraph(fecha_gen, self.styles['InfoSecundaria']))
        elementos.append(Spacer(1, 0.3*inch))
        
        return elementos
    
    def generar_reporte_reservaciones(self, tipo, data, fecha_inicio, fecha_fin):
        """Generar PDF de reporte de reservaciones"""
        # Crear directorio si no existe
        reportes_dir = os.path.join(settings.MEDIA_ROOT, 'reportes', 'pdf')
        os.makedirs(reportes_dir, exist_ok=True)
        
        # Nombre del archivo
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f'reporte_reservaciones_{tipo}_{timestamp}.pdf'
        filepath = os.path.join(reportes_dir, filename)
        
        # Crear documento
        doc = SimpleDocTemplate(
            filepath, 
            pagesize=letter,
            rightMargin=72,
            leftMargin=72,
            topMargin=72,
            bottomMargin=18
        )
        elementos = []
        
        # Encabezado
        titulo = f"Reporte de Reservaciones - {tipo.replace('_', ' ').title()}"
        elementos.extend(self._crear_encabezado(titulo, fecha_inicio, fecha_fin))
        
        # Contenido según el tipo
        if tipo == 'reservas_diarias':
            elementos.extend(self._tabla_reservas_diarias(data))
        elif tipo == 'reservas_mensuales':
            elementos.extend(self._tabla_reservas_mensuales(data))
        elif tipo == 'reservas_estado':
            elementos.extend(self._tabla_reservas_estado(data))
        elif tipo == 'reservas_habitacion':
            elementos.extend(self._tabla_reservas_habitacion(data))
        elif tipo == 'ingresos_reservas':
            elementos.extend(self._tabla_ingresos(data))
        elif tipo == 'ocupacion_habitaciones':
            elementos.extend(self._tabla_ocupacion(data))
        elif tipo == 'cancelaciones':
            elementos.extend(self._tabla_cancelaciones(data))
        else:
            # Tabla genérica para tipos no específicos
            elementos.extend(self._tabla_generica(data))
        
        # Construir PDF
        try:
            doc.build(elementos)
        except Exception as e:
            raise Exception(f"Error al construir PDF: {str(e)}")
        
        # Retornar ruta relativa desde MEDIA_ROOT
        return os.path.join('reportes', 'pdf', filename)
    
    def generar_reporte_fidelizacion(self, tipo, data, fecha_inicio, fecha_fin):
        """Generar PDF de reporte de fidelización"""
        # Crear directorio
        reportes_dir = os.path.join(settings.MEDIA_ROOT, 'reportes', 'pdf')
        os.makedirs(reportes_dir, exist_ok=True)
        
        # Nombre del archivo
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f'reporte_fidelizacion_{tipo}_{timestamp}.pdf'
        filepath = os.path.join(reportes_dir, filename)
        
        # Crear documento
        doc = SimpleDocTemplate(
            filepath, 
            pagesize=letter,
            rightMargin=72,
            leftMargin=72,
            topMargin=72,
            bottomMargin=18
        )
        elementos = []
        
        # Encabezado
        titulo = f"Reporte de Fidelización - {tipo.replace('_', ' ').title()}"
        elementos.extend(self._crear_encabezado(titulo, fecha_inicio, fecha_fin))
        
        # Contenido
        if tipo == 'miembros_activos':
            elementos.extend(self._tabla_miembros_activos(data))
        elif tipo == 'distribucion_puntos':
            elementos.extend(self._tabla_distribucion_puntos(data))
        elif tipo == 'canjes_realizados':
            elementos.extend(self._tabla_canjes(data))
        elif tipo == 'distribucion_niveles':
            elementos.extend(self._tabla_distribucion_niveles(data))
        else:
            # Tabla genérica
            elementos.extend(self._tabla_generica(data))
        
        # Construir PDF
        try:
            doc.build(elementos)
        except Exception as e:
            raise Exception(f"Error al construir PDF de fidelización: {str(e)}")
        
        return os.path.join('reportes', 'pdf', filename)
    
    def _safe_format_number(self, value, decimals=2):
        """Formatear número de forma segura"""
        try:
            if value is None:
                return "0.00"
            if isinstance(value, (int, float, Decimal)):
                return f"{float(value):,.{decimals}f}"
            return str(value)
        except:
            return "0.00"
    
    def _safe_format_currency(self, value):
        """Formatear moneda de forma segura"""
        try:
            if value is None:
                return "$0.00"
            if isinstance(value, (int, float, Decimal)):
                return f"${float(value):,.2f}"
            return f"${value}"
        except:
            return "$0.00"
    
    def _tabla_reservas_diarias(self, data):
        """Crear tabla de reservas diarias"""
        elementos = []
        
        # Resumen
        elementos.append(Paragraph("Resumen General", self.styles['Subtitulo']))
        
        total_reservas = data.get('total_reservas', 0)
        total_ingresos = self._safe_format_currency(data.get('total_ingresos', 0))
        
        resumen_data = [
            ['Métrica', 'Valor'],
            ['Total Reservas', str(total_reservas)],
            ['Total Ingresos', total_ingresos]
        ]
        
        tabla_resumen = Table(resumen_data, colWidths=[3*inch, 2*inch])
        tabla_resumen.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        
        elementos.append(tabla_resumen)
        elementos.append(Spacer(1, 0.3*inch))
        
        # Detalle por día si existe
        if 'reservas_por_dia' in data and data['reservas_por_dia']:
            elementos.append(Paragraph("Detalle por Día", self.styles['Subtitulo']))
            
            detalle_data = [['Fecha', 'Reservas', 'Ingresos']]
            for dia in data['reservas_por_dia'][:10]:  # Limitar a 10 días
                fecha = dia.get('fecha_entrada', 'N/A')
                if hasattr(fecha, 'strftime'):
                    fecha = fecha.strftime('%d/%m/%Y')
                
                detalle_data.append([
                    str(fecha),
                    str(dia.get('total', 0)),
                    self._safe_format_currency(dia.get('ingresos', 0))
                ])
            
            tabla_detalle = Table(detalle_data, colWidths=[2*inch, 1.5*inch, 2*inch])
            tabla_detalle.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('GRID', (0, 0), (-1, -1), 1, colors.black),
                ('BACKGROUND', (0, 1), (-1, -1), colors.lightgrey)
            ]))
            
            elementos.append(tabla_detalle)
        
        return elementos
    
    def _tabla_reservas_mensuales(self, data):
        """Crear tabla de reservas mensuales"""
        elementos = []
        
        elementos.append(Paragraph("Resumen Mensual", self.styles['Subtitulo']))
        
        tabla_data = [
            ['Métrica', 'Valor'],
            ['Total Reservas', str(data.get('total_reservas', 0))],
            ['Ingresos Total', self._safe_format_currency(data.get('ingresos_total', 0))]
        ]
        
        # Agregar por estado si existe
        if 'por_estado' in data:
            for estado in data['por_estado']:
                tabla_data.append([
                    f"  {estado.get('estado', 'N/A')}",
                    str(estado.get('count', 0))
                ])
        
        tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_reservas_estado(self, data):
        """Crear tabla de reservas por estado"""
        elementos = []
        
        elementos.append(Paragraph("Reservas por Estado", self.styles['Subtitulo']))
        
        # Datos de la tabla
        tabla_data = [['Estado', 'Cantidad', 'Ingresos']]
        for item in data.get('por_estado', []):
            tabla_data.append([
                str(item.get('estado', 'N/A')),
                str(item.get('total', 0)),
                self._safe_format_currency(item.get('ingresos', 0))
            ])
        
        # Agregar total
        if tabla_data:
            elementos.append(Paragraph(
                f"<b>Total de Reservas: {data.get('total_reservas', 0)}</b>",
                self.styles['Normal']
            ))
            elementos.append(Spacer(1, 0.2*inch))
        
        tabla = Table(tabla_data, colWidths=[2*inch, 1.5*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.beige, colors.lightgrey])
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_reservas_habitacion(self, data):
        """Crear tabla de reservas por habitación"""
        elementos = []
        
        elementos.append(Paragraph("Reservas por Habitación", self.styles['Subtitulo']))
        
        tabla_data = [['Habitación', 'Categoría', 'Reservas', 'Ingresos']]
        for item in data.get('por_habitacion', [])[:15]:  # Limitar a 15
            tabla_data.append([
                str(item.get('habitacion__numero', 'N/A')),
                str(item.get('habitacion__categoria__nombre', 'N/A')),
                str(item.get('total_reservas', 0)),
                self._safe_format_currency(item.get('ingresos', 0))
            ])
        
        tabla = Table(tabla_data, colWidths=[1.2*inch, 2*inch, 1.3*inch, 1.5*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightgrey)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_ingresos(self, data):
        """Crear tabla de ingresos"""
        elementos = []
        stats = data.get('estadisticas', {})
        
        elementos.append(Paragraph("Estadísticas de Ingresos", self.styles['Subtitulo']))
        
        # Manejar valores None de forma segura
        total_ingresos = self._safe_format_currency(stats.get('total_ingresos', 0))
        promedio_reserva = self._safe_format_currency(stats.get('promedio_reserva', 0))
        total_reservas = stats.get('total_reservas', 0)
        
        tabla_data = [
            ['Concepto', 'Valor'],
            ['Total Ingresos', total_ingresos],
            ['Promedio por Reserva', promedio_reserva],
            ['Total Reservas', str(total_reservas)]
        ]
            
        tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_ocupacion(self, data):
        """Crear tabla de ocupación"""
        elementos = []
        
        elementos.append(Paragraph("Análisis de Ocupación", self.styles['Subtitulo']))
        
        tabla_data = [
            ['Métrica', 'Valor'],
            ['Total Habitaciones', str(data.get('total_habitaciones', 0))],
            ['Reservas en Período', str(data.get('reservas_periodo', 0))],
            ['Días del Período', str(data.get('dias_periodo', 0))],
            ['Tasa de Ocupación', f"{data.get('tasa_ocupacion', 0)}%"]
        ]
        
        tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightblue)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_cancelaciones(self, data):
        """Crear tabla de cancelaciones"""
        elementos = []
        
        elementos.append(Paragraph("Análisis de Cancelaciones", self.styles['Subtitulo']))
        
        tabla_data = [
            ['Métrica', 'Valor'],
            ['Total Canceladas', str(data.get('total_canceladas', 0))],
            ['Total Reservas', str(data.get('total_reservas', 0))],
            ['Tasa de Cancelación', f"{data.get('tasa_cancelacion', 0)}%"]
        ]
        
        tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightyellow)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_miembros_activos(self, data):
        """Crear tabla de miembros activos"""
        elementos = []
        
        elementos.append(Paragraph("Miembros Activos del Programa", self.styles['Subtitulo']))
        
        resumen_data = [
            ['Métrica', 'Valor'],
            ['Total Miembros', str(data.get('total_miembros', 0))],
            ['Puntos Totales', self._safe_format_number(data.get('puntos_totales', 0), 0)]
        ]
        
        # Agregar distribución por nivel si existe
        if 'por_nivel' in data and data['por_nivel']:
            elementos.append(Paragraph(
                f"<b>Distribución por Niveles:</b>",
                self.styles['Normal']
            ))
            elementos.append(Spacer(1, 0.1*inch))
            
            for nivel in data['por_nivel']:
                resumen_data.append([
                    f"  {nivel.get('nivel', 'N/A')}",
                    str(nivel.get('count', 0))
                ])
        
        tabla = Table(resumen_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightblue)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_distribucion_puntos(self, data):
        """Crear tabla de distribución de puntos"""
        elementos = []
        stats = data.get('estadisticas', {})
        
        elementos.append(Paragraph("Distribución de Puntos", self.styles['Subtitulo']))
        
        tabla_data = [
            ['Métrica', 'Valor'],
            ['Total Tarjetas', str(data.get('total_tarjetas', 0))],
            ['Puntos Totales', self._safe_format_number(stats.get('total', 0), 0)],
            ['Promedio', self._safe_format_number(stats.get('promedio', 0), 0)],
            ['Máximo', self._safe_format_number(stats.get('maximo', 0), 0)],
            ['Mínimo', self._safe_format_number(stats.get('minimo', 0), 0)]
        ]
        
        tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightcyan)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_canjes(self, data):
        """Crear tabla de canjes"""
        elementos = []
        
        elementos.append(Paragraph("Canjes Realizados", self.styles['Subtitulo']))
        
        tabla_data = [
            ['Métrica', 'Valor'],
            ['Total Canjes', str(data.get('total_canjes', 0))],
            ['Puntos Canjeados', self._safe_format_number(data.get('puntos_canjeados', 0), 0)]
        ]
        
        # Agregar por tipo si existe
        if 'por_tipo' in data and data['por_tipo']:
            for tipo in data['por_tipo']:
                tabla_data.append([
                    f"  {tipo.get('tipo_canje', 'N/A')}",
                    str(tipo.get('count', 0))
                ])
        
        tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightgreen)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_distribucion_niveles(self, data):
        """Crear tabla de distribución por niveles"""
        elementos = []
        
        elementos.append(Paragraph("Distribución por Niveles", self.styles['Subtitulo']))
        
        tabla_data = [['Nivel', 'Cantidad', 'Puntos Promedio', 'Puntos Total']]
        
        for nivel in data.get('por_nivel', []):
            tabla_data.append([
                str(nivel.get('nivel', 'N/A')),
                str(nivel.get('cantidad', 0)),
                self._safe_format_number(nivel.get('puntos_promedio', 0), 0),
                self._safe_format_number(nivel.get('puntos_total', 0), 0)
            ])
        
        tabla = Table(tabla_data, colWidths=[1.5*inch, 1.5*inch, 1.5*inch, 1.5*inch])
        tabla.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ('BACKGROUND', (0, 1), (-1, -1), colors.lightgrey)
        ]))
        
        elementos.append(tabla)
        return elementos
    
    def _tabla_generica(self, data):
        """Crear tabla genérica para datos no específicos"""
        elementos = []
        
        elementos.append(Paragraph("Datos del Reporte", self.styles['Subtitulo']))
        
        # Convertir diccionario a tabla
        tabla_data = [['Campo', 'Valor']]
        
        for key, value in data.items():
            if not isinstance(value, (list, dict)):
                tabla_data.append([str(key), str(value)])
        
        if len(tabla_data) > 1:
            tabla = Table(tabla_data, colWidths=[3*inch, 2*inch])
            tabla.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('GRID', (0, 0), (-1, -1), 1, colors.black),
                ('BACKGROUND', (0, 1), (-1, -1), colors.beige)
            ]))
            
            elementos.append(tabla)
        else:
            elementos.append(Paragraph(
                "No hay datos disponibles para mostrar",
                self.styles['Normal']
            ))
        
        return elementos