# core/apps.py
from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'
    
    def ready(self):
        """
        Se ejecuta cuando Django carga la aplicación.
        Importa los signals para que se registren.
        """
        import core.signals  # ← Importar signals