from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.http import FileResponse
from django.conf import settings
import time
import os
import logging

from core.models import Reporte
from .serializers import ReporteSerializer, GenerarReporteSerializer
from .servicios.reservacion_reports import ReservacionReportService
from .servicios.loyalty_reports import LoyaltyReportService

logger = logging.getLogger(__name__)

TIPOS_RESERVAS = {
    'reservas_diarias', 'reservas_mensuales', 'reservas_estado',
    'reservas_habitacion', 'ingresos_reservas',
    'ocupacion_habitaciones', 'cancelaciones',
}
TIPOS_FIDELIZACION = {
    'miembros_activos', 'distribucion_puntos', 'distribucion_niveles',
    'canjes_realizados', 'actividad_miembros',
    'puntos_por_caducar', 'rendimiento_programa',
}


class ReporteViewSet(viewsets.ModelViewSet):
    queryset = Reporte.objects.all()
    serializer_class = ReporteSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs   = super().get_queryset()
        user = self.request.user
        if user.is_authenticated and not user.is_staff:
            qs = qs.filter(usuario_id=user)
        return qs.select_related('usuario_id').order_by('-fecha_generacion')

    @action(detail=False, methods=['post'], url_path='generar')
    def generar_reporte(self, request):
        """POST /api/reportes/generar/"""
        inicio = time.time()

        serializer = GenerarReporteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data         = serializer.validated_data
        tipo         = data['tipo']
        formato      = data['formato']
        fecha_inicio = data.get('fecha_inicio')
        fecha_fin    = data.get('fecha_fin')
        filtros      = data.get('filtros_adicionales', {})

        reporte = Reporte.objects.create(
            tipo=tipo, formato=formato,
            fecha_inicio=fecha_inicio, fecha_fin=fecha_fin,
            usuario_id=request.user if request.user.is_authenticated else None,
            estado='En Proceso',
            parametros={'filtros': filtros},
        )

        try:
            if tipo in TIPOS_RESERVAS:
                service = ReservacionReportService()
            elif tipo in TIPOS_FIDELIZACION:
                service = LoyaltyReportService()
            else:
                raise ValueError(f"Tipo de reporte no soportado: {tipo}")

            resultado = service.generar_reporte(
                tipo=tipo, formato=formato,
                fecha_inicio=fecha_inicio, fecha_fin=fecha_fin,
                filtros=filtros,
            )

            tiempo_generacion    = round(time.time() - inicio, 2)
            archivo_relativo     = resultado.get('archivo')

            reporte.estado           = 'Generado'
            reporte.total_registros  = resultado.get('total_registros', 0)
            reporte.tiempo_seg       = tiempo_generacion

            if archivo_relativo:
                reporte.archivo = archivo_relativo
                # ── FIX: calcular tamanio_bytes real ──────────────────
                ruta_abs = os.path.join(settings.MEDIA_ROOT, archivo_relativo)
                if os.path.exists(ruta_abs):
                    reporte.tamanio_bytes = os.path.getsize(ruta_abs)
                else:
                    logger.warning(f"Archivo no encontrado en disco: {ruta_abs}")

            reporte.save()

            response_serializer = ReporteSerializer(reporte, context={'request': request})

            url_descarga = None
            if reporte.archivo:
                url_descarga = request.build_absolute_uri(
                    f'/api/reportes/{reporte.id}/descargar/'
                )

            return Response({
                'success':           True,
                'message':           'Reporte generado exitosamente',
                'data':              response_serializer.data,
                'url_descarga':      url_descarga,
                'tiempo_generacion': tiempo_generacion,
            }, status=status.HTTP_201_CREATED)

        except ValueError as e:
            reporte.estado = 'Error'; reporte.mensaje_error = str(e); reporte.save()
            logger.error(f"ValueError en reporte {tipo}: {e}")
            return Response({'success': False, 'message': str(e)},
                            status=status.HTTP_400_BAD_REQUEST)

        except Exception as e:
            reporte.estado = 'Error'; reporte.mensaje_error = str(e); reporte.save()
            logger.error(f"Error al generar reporte {tipo}: {e}", exc_info=True)
            return Response(
                {'success': False, 'message': f'Error al generar reporte: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=['get'], url_path='tipos')
    def tipos_disponibles(self, request):
        return Response({'success': True, 'data': {
            'reservas': [
                {'value': 'reservas_diarias',       'label': 'Reservas Diarias'},
                {'value': 'reservas_mensuales',      'label': 'Reservas Mensuales'},
                {'value': 'reservas_estado',         'label': 'Reservas por Estado'},
                {'value': 'reservas_habitacion',     'label': 'Reservas por Habitación'},
                {'value': 'ingresos_reservas',       'label': 'Ingresos por Reservas'},
                {'value': 'ocupacion_habitaciones',  'label': 'Ocupación de Habitaciones'},
                {'value': 'cancelaciones',           'label': 'Análisis de Cancelaciones'},
            ],
            'fidelizacion': [
                {'value': 'miembros_activos',        'label': 'Miembros Activos'},
                {'value': 'distribucion_puntos',     'label': 'Distribución de Puntos'},
                {'value': 'distribucion_niveles',    'label': 'Distribución por Niveles'},
                {'value': 'canjes_realizados',       'label': 'Canjes Realizados'},
                {'value': 'actividad_miembros',      'label': 'Actividad de Miembros'},
                {'value': 'puntos_por_caducar',      'label': 'Puntos por Caducar'},
                {'value': 'rendimiento_programa',    'label': 'Rendimiento del Programa'},
            ],
        }})

    @action(detail=True, methods=['get'], url_path='descargar')
    def descargar(self, request, pk=None):
        """GET /api/reportes/<pk>/descargar/"""
        reporte = self.get_object()

        if not reporte.archivo:
            return Response(
                {'success': False, 'message': 'Este reporte no tiene archivo asociado'},
                status=status.HTTP_404_NOT_FOUND,
            )

        ruta_abs = os.path.join(settings.MEDIA_ROOT, str(reporte.archivo))
        if not os.path.exists(ruta_abs):
            return Response(
                {'success': False, 'message': 'El archivo fue eliminado del servidor'},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            nombre = os.path.basename(str(reporte.archivo))
            return FileResponse(
                open(ruta_abs, 'rb'),
                as_attachment=True,
                filename=nombre,
            )
        except Exception as e:
            logger.error(f"Error al descargar reporte {pk}: {e}", exc_info=True)
            return Response(
                {'success': False, 'message': f'Error al descargar: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )