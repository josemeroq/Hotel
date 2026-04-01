# core/management/commands/verificar_notificaciones.py
"""
Comando para ejecutar verificaciones periódicas de notificaciones.
Ejecutar con: python manage.py verificar_notificaciones

Idealmente, configurar con cron o Celery para ejecutar diariamente.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from core.models import (
    AcumulacionPuntos, TarjetaFidelidad, Notificacion,
    PromocionInstantanea
)
from django.db.models import F


class Command(BaseCommand):
    help = 'Verifica puntos por expirar y promociones con pocos cupos'

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('🔍 Iniciando verificación de notificaciones...'))
        
        # 1. Verificar puntos por expirar
        notif_puntos = self.verificar_puntos_por_expirar()
        self.stdout.write(self.style.SUCCESS(f'✅ {notif_puntos} notificaciones de puntos creadas'))
        
        # 2. Verificar promociones con pocos cupos
        notif_promos = self.verificar_cupos_promociones()
        self.stdout.write(self.style.SUCCESS(f'✅ {notif_promos} notificaciones de promociones creadas'))
        
        # 3. Limpiar notificaciones expiradas
        eliminadas = self.limpiar_notificaciones_expiradas()
        self.stdout.write(self.style.SUCCESS(f'🗑️  {eliminadas} notificaciones expiradas eliminadas'))
        
        self.stdout.write(self.style.SUCCESS('✨ Verificación completada'))

    def verificar_puntos_por_expirar(self):
        """Crea notificaciones para puntos próximos a expirar"""
        hoy = timezone.now().date()
        fecha_limite = hoy + timedelta(days=30)
        
        # Buscar acumulaciones que expiren en los próximos 30 días
        acumulaciones_por_expirar = AcumulacionPuntos.objects.filter(
            fecha_expiracion__lte=fecha_limite,
            fecha_expiracion__gt=hoy,
            tipo='ganancia',
            puntos__gt=0
        ).select_related('tarjeta_id__cliente_id')
        
        notificaciones_creadas = 0
        
        for acum in acumulaciones_por_expirar:
            dias_restantes = (acum.fecha_expiracion - hoy).days
            
            # Solo notificar si aún no se ha notificado
            ya_notificado = Notificacion.objects.filter(
                cliente_id=acum.tarjeta_id.cliente_id,
                tipo='puntos_por_expirar',
                mensaje__contains=f'{acum.puntos} puntos',
                fecha_creacion__gte=hoy - timedelta(days=7)  # En la última semana
            ).exists()
            
            if not ya_notificado:
                prioridad = 'Alta' if dias_restantes <= 7 else 'Normal'
                
                Notificacion.objects.create(
                    cliente_id=acum.tarjeta_id.cliente_id,
                    tipo='puntos_por_expirar',
                    titulo='⏰ Puntos por Expirar',
                    mensaje=f'Tienes {acum.puntos} puntos que expirarán en {dias_restantes} días. ¡Úsalos antes de perderlos!',
                    icono='⏰',
                    prioridad=prioridad,
                    accion_texto='Canjear puntos',
                    accion_url='/fidelizacion',
                    expira_en=acum.fecha_expiracion
                )
                notificaciones_creadas += 1
        
        return notificaciones_creadas

    def verificar_cupos_promociones(self):
        """Notifica cuando quedan pocos cupos en promociones"""
        ahora = timezone.now()
        
        # Promociones activas con menos del 20% de cupos
        promociones = PromocionInstantanea.objects.filter(
            estado='Activa',
            fecha_inicio__lte=ahora,
            fecha_fin__gte=ahora,
            mostrar_en_web=True
        ).annotate(
            cupos_restantes=F('usos_maximos') - F('usos_actuales')
        )
        
        notificaciones_creadas = 0
        
        for promo in promociones:
            cupos = promo.usos_maximos - promo.usos_actuales
            porcentaje = (cupos / promo.usos_maximos) * 100 if promo.usos_maximos > 0 else 0
            
            # Solo notificar si quedan menos del 20% de cupos
            if porcentaje < 20 and cupos > 0:
                # Verificar si ya se notificó recientemente
                ya_notificado = Notificacion.objects.filter(
                    promocion_id=promo,
                    tipo='alerta',
                    fecha_creacion__gte=ahora - timedelta(hours=6)  # Últimas 6 horas
                ).exists()
                
                if not ya_notificado:
                    Notificacion.objects.create(
                        cliente_id=None,  # Global
                        tipo='alerta',
                        titulo='⚠️ ¡Últimos Cupos!',
                        mensaje=f'Solo quedan {cupos} cupos para: {promo.titulo}',
                        icono='⚠️',
                        promocion_id=promo,
                        prioridad='Alta',
                        accion_texto='Reservar ahora',
                        accion_url='/habitaciones',
                        expira_en=promo.fecha_fin
                    )
                    notificaciones_creadas += 1
        
        return notificaciones_creadas

    def limpiar_notificaciones_expiradas(self):
        """Elimina notificaciones que ya expiraron"""
        ahora = timezone.now()
        
        # Eliminar notificaciones expiradas
        eliminadas, _ = Notificacion.objects.filter(
            expira_en__lt=ahora
        ).delete()
        
        # También eliminar notificaciones muy antiguas (más de 60 días y ya leídas)
        fecha_limite = ahora - timedelta(days=60)
        antiguas, _ = Notificacion.objects.filter(
            fecha_creacion__lt=fecha_limite,
            leida=True
        ).delete()
        
        return eliminadas + antiguas