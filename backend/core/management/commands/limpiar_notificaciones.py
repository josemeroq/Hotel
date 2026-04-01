from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from core.models import Notificacion


class Command(BaseCommand):
    help = 'Limpia notificaciones antiguas y leídas para mantener la base de datos optimizada'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dias',
            type=int,
            default=60,
            help='Días de antigüedad para eliminar notificaciones leídas (default: 60)'
        )
        
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Simula la ejecución sin eliminar nada'
        )

    def handle(self, *args, **options):
        dias = options['dias']
        dry_run = options['dry_run']
        
        hace_x_dias = timezone.now() - timedelta(days=dias)
        
        # Notificaciones a eliminar
        notificaciones_a_eliminar = Notificacion.objects.filter(
            leida=True,
            fecha_creacion__lt=hace_x_dias
        )
        
        total = notificaciones_a_eliminar.count()
        
        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    f'🔍 [DRY RUN] Se eliminarían {total} notificaciones leídas de más de {dias} días'
                )
            )
            
            # Mostrar ejemplos
            if total > 0:
                self.stdout.write('\nEjemplos de notificaciones a eliminar:')
                for notif in notificaciones_a_eliminar[:5]:
                    self.stdout.write(
                        f'  - ID: {notif.id} | {notif.titulo} | {notif.fecha_creacion}'
                    )
                if total > 5:
                    self.stdout.write(f'  ... y {total - 5} más')
        else:
            eliminadas = notificaciones_a_eliminar.delete()
            
            self.stdout.write(
                self.style.SUCCESS(
                    f'✅ {eliminadas[0]} notificaciones eliminadas exitosamente'
                )
            )
            
            self.stdout.write(
                self.style.SUCCESS(
                    f'📊 Detalles: Notificaciones leídas de más de {dias} días'
                )
            )