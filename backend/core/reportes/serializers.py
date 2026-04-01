from rest_framework import serializers
from core.models import Reporte


class ReporteSerializer(serializers.ModelSerializer):
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    formato_display = serializers.CharField(source='get_formato_display', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    # El modelo usa usuario_id (ForeignKey), no usuario
    usuario_nombre = serializers.CharField(source='usuario_id.nombre', read_only=True)
    archivo_url = serializers.SerializerMethodField()
    tamanio_mb = serializers.SerializerMethodField()

    class Meta:
        model = Reporte
        fields = [
            'id',
            'tipo',
            'tipo_display',
            'formato',
            'formato_display',
            'estado',
            'estado_display',
            'fecha_generacion',
            'fecha_inicio',
            'fecha_fin',
            'usuario_id',
            'usuario_nombre',
            'archivo',
            'archivo_url',
            'parametros',
            'total_registros',
            'mensaje_error',
            'tiempo_seg',  
            'tamanio_bytes',
            'tamanio_mb',
        ]
        read_only_fields = [
            'fecha_generacion',
            'usuario_id',
            'estado',
            'mensaje_error',
            'tiempo_seg',
            'tamanio_bytes',
        ]

    def get_archivo_url(self, obj):
        """URL completa del archivo si existe"""
        if obj.archivo:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.archivo.url)
            return obj.archivo.url
        return None

    def get_tamanio_mb(self, obj):
        if obj.tamanio_bytes:
            return round(obj.tamanio_bytes / (1024 * 1024), 2)
        return 0


class GenerarReporteSerializer(serializers.Serializer):
    """Serializer para validar los parámetros de generación de reportes"""
    tipo = serializers.ChoiceField(choices=Reporte.TIPO_REPORTE_CHOICES)
    formato = serializers.ChoiceField(choices=Reporte.FORMATO_CHOICES)
    fecha_inicio = serializers.DateField(required=False, allow_null=True)
    fecha_fin = serializers.DateField(required=False, allow_null=True)
    filtros_adicionales = serializers.JSONField(required=False, default=dict)

    def validate(self, data):
        fecha_inicio = data.get('fecha_inicio')
        fecha_fin = data.get('fecha_fin')

        if fecha_inicio and fecha_fin:
            if fecha_inicio > fecha_fin:
                raise serializers.ValidationError({
                    'fecha_fin': 'La fecha de fin no puede ser anterior a la fecha de inicio'
                })

        return data