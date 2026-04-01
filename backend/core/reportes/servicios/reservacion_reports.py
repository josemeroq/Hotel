# core/reportes/servicios/reservacion_reports.py

from django.db.models import Count, Sum, Q, Avg
from django.utils import timezone
from datetime import datetime, timedelta
from decimal import Decimal
from core.models import Reserva, Habitacion, Pago


class ReservacionReportService:
    """Servicio para generar reportes de reservaciones"""

    def __init__(self):
        self.data = {}

    def generar_reporte(self, tipo, formato, fecha_inicio=None, fecha_fin=None, filtros=None):
        """Método principal para generar reportes de reservaciones"""
        if filtros is None:
            filtros = {}

        if not fecha_fin:
            fecha_fin = timezone.now().date()
        if not fecha_inicio:
            fecha_inicio = fecha_fin - timedelta(days=30)

        if tipo == 'reservas_diarias':
            self.data = self._obtener_reservas_diarias(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'reservas_mensuales':
            self.data = self._obtener_reservas_mensuales(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'reservas_estado':
            self.data = self._obtener_reservas_por_estado(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'reservas_habitacion':
            self.data = self._obtener_reservas_por_habitacion(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'ingresos_reservas':
            self.data = self._obtener_ingresos_reservas(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'ocupacion_habitaciones':
            self.data = self._obtener_ocupacion_habitaciones(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'cancelaciones':
            self.data = self._obtener_analisis_cancelaciones(fecha_inicio, fecha_fin, filtros)
        else:
            self.data = {'error': 'Tipo de reporte no reconocido'}

        if formato == 'json':
            return self._generar_json()
        elif formato == 'pdf':
            return self._generar_pdf(tipo, fecha_inicio, fecha_fin)
        elif formato == 'excel':
            return self._generar_excel(tipo, fecha_inicio, fecha_fin)
        else:
            raise ValueError(f"Formato no soportado: {formato}")

    # ─────────────────────────────────────────────────────────────
    # OBTENCIÓN DE DATOS
    # ─────────────────────────────────────────────────────────────

    def _obtener_reservas_diarias(self, fecha_inicio, fecha_fin, filtros):
        reservas = Reserva.objects.filter(fecha_entrada__range=[fecha_inicio, fecha_fin])

        if filtros.get('estado'):
            reservas = reservas.filter(estado=filtros['estado'])

        reservas_por_dia = (
            reservas.values('fecha_entrada')
            .annotate(total=Count('id'), ingresos=Sum('costo_total'))
            .order_by('fecha_entrada')
        )

        # Convertir Decimal a float
        dias = []
        for d in reservas_por_dia:
            dias.append({
                'fecha_entrada': str(d['fecha_entrada']),
                'total': d['total'],
                'ingresos': float(d['ingresos'] or 0),
            })

        return {
            'reservas_por_dia': dias,
            'total_reservas': reservas.count(),
            'total_ingresos': float(
                reservas.aggregate(Sum('costo_total'))['costo_total__sum'] or 0
            ),
        }

    def _obtener_reservas_mensuales(self, fecha_inicio, fecha_fin, filtros):
        reservas = Reserva.objects.filter(fecha_entrada__range=[fecha_inicio, fecha_fin])

        return {
            'total_reservas': reservas.count(),
            'por_estado': list(reservas.values('estado').annotate(count=Count('id'))),
            'ingresos_total': float(
                reservas.aggregate(Sum('costo_total'))['costo_total__sum'] or 0
            ),
        }

    def _obtener_reservas_por_estado(self, fecha_inicio, fecha_fin, filtros):
        reservas = Reserva.objects.filter(fecha_entrada__range=[fecha_inicio, fecha_fin])

        por_estado = reservas.values('estado').annotate(
            total=Count('id'),
            ingresos=Sum('costo_total'),
        )

        resultado = []
        for item in por_estado:
            resultado.append({
                'estado': item['estado'],
                'total': item['total'],
                'ingresos': float(item['ingresos'] or 0),
            })

        return {
            'por_estado': resultado,
            'total_reservas': reservas.count(),
        }

    def _obtener_reservas_por_habitacion(self, fecha_inicio, fecha_fin, filtros):
        reservas = Reserva.objects.filter(
            fecha_entrada__range=[fecha_inicio, fecha_fin]
        ).select_related('habitacion_id', 'habitacion_id__categoria_id')

        por_habitacion = (
            reservas.values('habitacion_id__numero', 'habitacion_id__categoria_id__nombre')
            .annotate(total_reservas=Count('id'), ingresos=Sum('costo_total'))
            .order_by('-total_reservas')
        )

        resultado = []
        for item in por_habitacion:
            resultado.append({
                'habitacion__numero': item['habitacion_id__numero'],
                'habitacion__categoria__nombre': item['habitacion_id__categoria_id__nombre'],
                'total_reservas': item['total_reservas'],
                'ingresos': float(item['ingresos'] or 0),
            })

        return {
            'por_habitacion': resultado,
            'total_reservas': reservas.count(),
        }

    def _obtener_ingresos_reservas(self, fecha_inicio, fecha_fin, filtros):
        reservas = Reserva.objects.filter(fecha_entrada__range=[fecha_inicio, fecha_fin])

        stats = reservas.aggregate(
            total_ingresos=Sum('costo_total'),
            promedio_reserva=Avg('costo_total'),
            total_reservas=Count('id'),
        )

        stats['total_ingresos'] = float(stats['total_ingresos'] or 0)
        stats['promedio_reserva'] = float(stats['promedio_reserva'] or 0)
        stats['total_reservas'] = stats['total_reservas'] or 0

        por_mes = []
        for item in reservas.values('fecha_entrada__month').annotate(
            ingresos=Sum('costo_total'), cantidad=Count('id')
        ):
            por_mes.append({
                'mes': item['fecha_entrada__month'],
                'ingresos': float(item['ingresos'] or 0),
                'cantidad': item['cantidad'],
            })

        return {'estadisticas': stats, 'por_mes': por_mes}

    def _obtener_ocupacion_habitaciones(self, fecha_inicio, fecha_fin, filtros):
        total_habitaciones = Habitacion.objects.count()

        reservas_confirmadas = Reserva.objects.filter(
            fecha_entrada__lte=fecha_fin,
            fecha_salida__gte=fecha_inicio,
            estado__in=['Confirmada', 'Check-in'],
        ).count()

        dias_periodo = (fecha_fin - fecha_inicio).days + 1
        total_disponibilidad = total_habitaciones * dias_periodo

        tasa = (reservas_confirmadas / total_disponibilidad * 100) if total_disponibilidad > 0 else 0

        return {
            'total_habitaciones': total_habitaciones,
            'reservas_periodo': reservas_confirmadas,
            'dias_periodo': dias_periodo,
            'tasa_ocupacion': round(tasa, 2),
        }

    def _obtener_analisis_cancelaciones(self, fecha_inicio, fecha_fin, filtros):
        canceladas = Reserva.objects.filter(
            fecha_entrada__range=[fecha_inicio, fecha_fin],
            estado='Cancelada',
        )

        total_reservas = Reserva.objects.filter(
            fecha_entrada__range=[fecha_inicio, fecha_fin]
        ).count()

        tasa = (canceladas.count() / total_reservas * 100) if total_reservas > 0 else 0

        return {
            'total_canceladas': canceladas.count(),
            'total_reservas': total_reservas,
            'tasa_cancelacion': round(tasa, 2),
        }

    # ─────────────────────────────────────────────────────────────
    # GENERACIÓN DE FORMATOS
    # ─────────────────────────────────────────────────────────────

    def _generar_json(self):
        return {
            'archivo': None,
            'url': None,
            'total_registros': self.data.get('total_reservas', 0),
            'data': self.data,
        }

    def _generar_pdf(self, tipo, fecha_inicio, fecha_fin):
        from ..utils.generar_pdf import GeneradorPDF

        generador = GeneradorPDF()
        archivo_path = generador.generar_reporte_reservaciones(
            tipo=tipo,
            data=self.data,
            fecha_inicio=fecha_inicio,
            fecha_fin=fecha_fin,
        )

        return {
            'archivo': archivo_path,
            'url': archivo_path,
            'total_registros': self.data.get('total_reservas', 0),
        }

    def _generar_excel(self, tipo, fecha_inicio, fecha_fin):
        from ..utils.generar_excel import GeneradorExcel

        generador = GeneradorExcel()
        archivo_path = generador.generar_reporte_reservaciones(
            tipo=tipo,
            data=self.data,
            fecha_inicio=fecha_inicio,
            fecha_fin=fecha_fin,
        )

        return {
            'archivo': archivo_path,
            'url': archivo_path,
            'total_registros': self.data.get('total_reservas', 0),
        }