from django.db.models import Count, Sum, Q, Avg, Max, Min
from django.utils import timezone
from datetime import datetime, timedelta
from decimal import Decimal
from core.models import TarjetaFidelidad, AcumulacionPuntos, Canjeo, Cliente


class LoyaltyReportService:
    """Servicio para generar reportes del programa de fidelización"""

    def __init__(self):
        self.data = {}

    def generar_reporte(self, tipo, formato, fecha_inicio=None, fecha_fin=None, filtros=None):
        """Método principal para generar reportes de fidelización"""
        if filtros is None:
            filtros = {}

        if not fecha_fin:
            fecha_fin = timezone.now().date()
        if not fecha_inicio:
            fecha_inicio = fecha_fin - timedelta(days=30)

        if tipo == 'miembros_activos':
            self.data = self._obtener_miembros_activos(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'distribucion_puntos':
            self.data = self._obtener_distribucion_puntos(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'distribucion_niveles':
            self.data = self._obtener_distribucion_niveles(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'canjes_realizados':
            self.data = self._obtener_canjes_realizados(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'actividad_miembros':
            self.data = self._obtener_actividad_miembros(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'puntos_por_caducar':
            self.data = self._obtener_puntos_por_caducar(fecha_inicio, fecha_fin, filtros)
        elif tipo == 'rendimiento_programa':
            self.data = self._obtener_rendimiento_programa(fecha_inicio, fecha_fin, filtros)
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

    def _obtener_miembros_activos(self, fecha_inicio, fecha_fin, filtros):
        """Obtener estadísticas de miembros activos"""
        tarjetas = TarjetaFidelidad.objects.filter(estado='Activa')

        return {
            'total_miembros': tarjetas.count(),
            'por_nivel': list(
                tarjetas.values('nivel').annotate(count=Count('id')).order_by('nivel')
            ),
            'puntos_totales': float(
                tarjetas.aggregate(Sum('saldo_puntos'))['saldo_puntos__sum'] or 0
            ),
        }

    def _obtener_distribucion_puntos(self, fecha_inicio, fecha_fin, filtros):
        """Obtener distribución de puntos entre tarjetas activas"""
        tarjetas = TarjetaFidelidad.objects.filter(estado='Activa')

        stats = tarjetas.aggregate(
            promedio=Avg('saldo_puntos'),
            total=Sum('saldo_puntos'),
            maximo=Max('saldo_puntos'),
            minimo=Min('saldo_puntos'),
        )

        # Asegurar que no haya None
        for key in stats:
            if stats[key] is None:
                stats[key] = Decimal('0')

        return {
            'estadisticas': {k: float(v) for k, v in stats.items()},
            'total_tarjetas': tarjetas.count(),
        }

    def _obtener_distribucion_niveles(self, fecha_inicio, fecha_fin, filtros):
        """Obtener distribución y puntos por nivel"""
        por_nivel = (
            TarjetaFidelidad.objects.filter(estado='Activa')
            .values('nivel')
            .annotate(
                cantidad=Count('id'),
                puntos_promedio=Avg('saldo_puntos'),
                puntos_total=Sum('saldo_puntos'),
            )
            .order_by('nivel')
        )

        # Convertir Decimal a float para serialización
        resultado = []
        for item in por_nivel:
            resultado.append({
                'nivel': item['nivel'],
                'cantidad': item['cantidad'],
                'puntos_promedio': float(item['puntos_promedio'] or 0),
                'puntos_total': float(item['puntos_total'] or 0),
            })

        return {
            'por_nivel': resultado,
            'total_miembros': TarjetaFidelidad.objects.filter(estado='Activa').count(),
        }

    def _obtener_canjes_realizados(self, fecha_inicio, fecha_fin, filtros):
        """Obtener canjes realizados en el período"""
        canjes = Canjeo.objects.filter(
            fecha__date__range=[fecha_inicio, fecha_fin]
        )

        return {
            'total_canjes': canjes.count(),
            'puntos_canjeados': float(
                canjes.aggregate(Sum('puntos_usados'))['puntos_usados__sum'] or 0
            ),
            'valor_total': float(
                canjes.aggregate(Sum('valor_dinero'))['valor_dinero__sum'] or 0
            ),
            'por_tipo': list(
                canjes.values('tipo').annotate(count=Count('id'))
            ),
        }

    def _obtener_actividad_miembros(self, fecha_inicio, fecha_fin, filtros):
        """Obtener actividad de acumulación de puntos en el período"""
        acumulaciones = AcumulacionPuntos.objects.filter(
            fecha_asignacion__date__range=[fecha_inicio, fecha_fin],
            tipo='ganancia',
        )

        return {
            'total_acumulaciones': acumulaciones.count(),
            'puntos_generados': float(
                acumulaciones.aggregate(Sum('puntos'))['puntos__sum'] or 0
            ),
        }

    def _obtener_puntos_por_caducar(self, fecha_inicio, fecha_fin, filtros):
        """Obtener puntos próximos a caducar (próximos 30 días)"""
        hoy = timezone.now().date()
        fecha_limite = hoy + timedelta(days=30)

        puntos_caducar = AcumulacionPuntos.objects.filter(
            fecha_expiracion__range=[hoy, fecha_limite],
            puntos__gt=0,
            tipo='ganancia',
        )

        return {
            'total_puntos': float(
                puntos_caducar.aggregate(Sum('puntos'))['puntos__sum'] or 0
            ),
            'total_registros': puntos_caducar.count(),
        }

    def _obtener_rendimiento_programa(self, fecha_inicio, fecha_fin, filtros):
        """Resumen general del rendimiento del programa"""
        tarjetas_activas = TarjetaFidelidad.objects.filter(estado='Activa').count()
        puntos_emitidos = float(
            AcumulacionPuntos.objects.filter(
                fecha_asignacion__date__range=[fecha_inicio, fecha_fin],
                tipo='ganancia',
            ).aggregate(Sum('puntos'))['puntos__sum'] or 0
        )
        puntos_canjeados = float(
            Canjeo.objects.filter(
                fecha__date__range=[fecha_inicio, fecha_fin],
                estado='Canjeado',
            ).aggregate(Sum('puntos_usados'))['puntos_usados__sum'] or 0
        )

        return {
            'tarjetas_activas': tarjetas_activas,
            'puntos_emitidos': puntos_emitidos,
            'puntos_canjeados': puntos_canjeados,
            'ratio_canje': round(
                (puntos_canjeados / puntos_emitidos * 100) if puntos_emitidos > 0 else 0, 2
            ),
        }

    # ─────────────────────────────────────────────────────────────
    # GENERACIÓN DE FORMATOS
    # ─────────────────────────────────────────────────────────────

    def _generar_json(self):
        return {
            'archivo': None,
            'url': None,
            'total_registros': self.data.get('total_miembros', self.data.get('total_registros', 0)),
            'data': self.data,
        }

    def _generar_pdf(self, tipo, fecha_inicio, fecha_fin):
        from ..utils.generar_pdf import GeneradorPDF

        generador = GeneradorPDF()
        archivo_path = generador.generar_reporte_fidelizacion(
            tipo=tipo,
            data=self.data,
            fecha_inicio=fecha_inicio,
            fecha_fin=fecha_fin,
        )

        return {
            'archivo': archivo_path,
            'url': archivo_path,
            'total_registros': self.data.get('total_miembros', self.data.get('total_registros', 0)),
        }

    def _generar_excel(self, tipo, fecha_inicio, fecha_fin):
        from ..utils.generar_excel import GeneradorExcel

        generador = GeneradorExcel()
        archivo_path = generador.generar_reporte_fidelizacion(
            tipo=tipo,
            data=self.data,
            fecha_inicio=fecha_inicio,
            fecha_fin=fecha_fin,
        )

        return {
            'archivo': archivo_path,
            'url': archivo_path,
            'total_registros': self.data.get('total_miembros', self.data.get('total_registros', 0)),
        }