# core/management/commands/generar_reporte_prueba.py

from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from core.models import Reporte, Usuario
from core.reportes.servicios.reservacion_reports import ReservacionReportService
from core.reportes.servicios.loyalty_reports import LoyaltyReportService


class Command(BaseCommand):
    help = 'Genera reportes de prueba'

    def add_arguments(self, parser):
        parser.add_argument(
            '--tipo',
            type=str,
            default='reservas_estado',
            help='Tipo de reporte: reservas_estado, miembros_activos, etc.'
        )
        parser.add_argument(
            '--formato',
            type=str,
            default='pdf',
            help='Formato: pdf, excel, json'
        )

    def handle(self, *args, **options):
        tipo = options['tipo']
        formato = options['formato']
        
        self.stdout.write(self.style.WARNING(f'\n🔄 Generando reporte: {tipo} en formato {formato}...\n'))
        
        # Fechas
        fecha_fin = timezone.now().date()
        fecha_inicio = fecha_fin - timedelta(days=30)
        
        # Usuario admin
        try:
            usuario = Usuario.objects.filter(is_staff=True).first()
        except:
            usuario = None
        
        # Generar según tipo
        try:
            if tipo.startswith('reservas') or tipo in ['ingresos_reservas', 'ocupacion_habitaciones', 'cancelaciones']:
                service = ReservacionReportService()
            else:
                service = LoyaltyReportService()
            
            resultado = service.generar_reporte(
                tipo=tipo,
                formato=formato,
                fecha_inicio=fecha_inicio,
                fecha_fin=fecha_fin,
                filtros={}
            )
            
            # Guardar en BD
            reporte = Reporte.objects.create(
                tipo=tipo,
                formato=formato,
                fecha_inicio=fecha_inicio,
                fecha_fin=fecha_fin,
                usuario=usuario,
                archivo=resultado.get('archivo'),
                estado='Generado',
                total_registros=resultado.get('total_registros', 0),
                parametros={'generado_por_comando': True}
            )
            
            self.stdout.write(self.style.SUCCESS(f'\n✅ Reporte generado exitosamente!\n'))
            self.stdout.write(self.style.SUCCESS(f'📄 ID: {reporte.id}'))
            self.stdout.write(self.style.SUCCESS(f'📁 Archivo: {reporte.archivo}'))
            
            if reporte.archivo:
                url = f'http://localhost:8000/media/{reporte.archivo}'
                self.stdout.write(self.style.SUCCESS(f'🔗 URL: {url}\n'))
            
            if formato == 'json':
                self.stdout.write(self.style.WARNING('\n📊 Datos del reporte:'))
                self.stdout.write(str(resultado.get('data', {})))
            
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'\n❌ Error: {str(e)}\n'))