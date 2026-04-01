"""
Comando de gestión para verificar caducidad de puntos por inactividad.
Ejecutar diariamente con un cron job:

    python manage.py verificar_caducidad_puntos

O semanalmente:
    
    python manage.py verificar_caducidad_puntos --verbose
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from core.models import TarjetaVirtual

class Command(BaseCommand):
    help = 'Verifica y aplica caducidad de puntos por inactividad en todas las tarjetas activas'

    def add_arguments(self, parser):
        parser.add_argument(
            '--verbose',
            action='store_true',
            help='Muestra información detallada de cada tarjeta procesada',
        )

    def handle(self, *args, **options):
        verbose = options['verbose']
        
        self.stdout.write(self.style.WARNING('🔍 Iniciando verificación de caducidad de puntos...'))
        
        tarjetas = TarjetaVirtual.objects.filter(estado='Activa')
        total_tarjetas = tarjetas.count()
        
        self.stdout.write(f'📊 Total de tarjetas activas: {total_tarjetas}')
        
        total_puntos_caducados = 0
        tarjetas_afectadas = 0
        
        for tarjeta in tarjetas:
            puntos_caducados = tarjeta.verificar_caducidad_por_inactividad()
            
            if puntos_caducados > 0:
                total_puntos_caducados += float(puntos_caducados)
                tarjetas_afectadas += 1
                
                self.stdout.write(
                    self.style.ERROR(
                        f'⚠️ {tarjeta.cliente.nombre} {tarjeta.cliente.apellido}: '
                        f'Caducaron {puntos_caducados:.0f} puntos'
                    )
                )
            elif verbose:
                dias_inactivo = (timezone.now().date() - tarjeta.ultima_actividad).days
                self.stdout.write(
                    self.style.SUCCESS(
                        f'✓ {tarjeta.cliente.nombre} {tarjeta.cliente.apellido}: '
                        f'{tarjeta.saldo_cli:.0f} puntos activos ({dias_inactivo} días sin actividad)'
                    )
                )
        
        # Resumen final
        self.stdout.write('')
        self.stdout.write(self.style.SUCCESS('═' * 60))
        self.stdout.write(self.style.SUCCESS('📈 RESUMEN DE CADUCIDAD'))
        self.stdout.write(self.style.SUCCESS('═' * 60))
        self.stdout.write(f'Total de tarjetas procesadas: {total_tarjetas}')
        self.stdout.write(self.style.ERROR(f'Tarjetas afectadas: {tarjetas_afectadas}'))
        self.stdout.write(self.style.ERROR(f'Total puntos caducados: {total_puntos_caducados:.0f}'))
        self.stdout.write(self.style.SUCCESS('═' * 60))
        self.stdout.write(self.style.SUCCESS('✅ Proceso completado exitosamente'))