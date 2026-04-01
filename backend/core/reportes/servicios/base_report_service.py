from abc import ABC, abstractmethod
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal


class BaseReportService(ABC):
    """
    Clase base abstracta para servicios de reportes.
    Evita duplicación de código entre diferentes servicios.
    """
    
    def __init__(self):
        self.data = {}
    
    @abstractmethod
    def obtener_datos(self, tipo, fecha_inicio, fecha_fin, filtros):
        """
        Método abstracto que cada servicio debe implementar.
        Debe retornar un diccionario con los datos del reporte.
        """
        pass
    
    def generar_reporte(self, tipo, formato, fecha_inicio=None, fecha_fin=None, filtros=None):
        """
        Método principal para generar reportes.
        Implementa la lógica común para todos los servicios.
        """
        if filtros is None:
            filtros = {}
        
        # Valores por defecto para fechas
        if not fecha_fin:
            fecha_fin = timezone.now().date()
        if not fecha_inicio:
            fecha_inicio = fecha_fin - timedelta(days=30)
        
        # Obtener datos (método implementado por cada servicio)
        self.data = self.obtener_datos(tipo, fecha_inicio, fecha_fin, filtros)
        
        # Validar que se obtuvieron datos
        if not self.data:
            self.data = {'error': 'No se encontraron datos para los parámetros especificados'}
        
        # Generar según formato
        if formato == 'json':
            return self._generar_json()
        elif formato == 'pdf':
            return self._generar_pdf(tipo, fecha_inicio, fecha_fin)
        elif formato == 'excel':
            return self._generar_excel(tipo, fecha_inicio, fecha_fin)
        else:
            raise ValueError(f"Formato no soportado: {formato}")
    
    def _generar_json(self):
        """Retornar datos en formato JSON"""
        return {
            'archivo': None,
            'url': None,
            'total_registros': self._get_total_registros(),
            'data': self.data
        }
    
    def _generar_pdf(self, tipo, fecha_inicio, fecha_fin):
        """Generar PDF del reporte (implementado en subclases si es necesario)"""
        from ..utils.generar_pdf import GeneradorPDF
        
        generador = GeneradorPDF()
        archivo_path = self._generar_pdf_especifico(
            generador, tipo, fecha_inicio, fecha_fin
        )
        
        return {
            'archivo': archivo_path,
            'url': archivo_path,
            'total_registros': self._get_total_registros()
        }
    
    def _generar_excel(self, tipo, fecha_inicio, fecha_fin):
        """Generar Excel del reporte (implementado en subclases si es necesario)"""
        from ..utils.generar_excel import GeneradorExcel
        
        generador = GeneradorExcel()
        archivo_path = self._generar_excel_especifico(
            generador, tipo, fecha_inicio, fecha_fin
        )
        
        return {
            'archivo': archivo_path,
            'url': archivo_path,
            'total_registros': self._get_total_registros()
        }
    
    @abstractmethod
    def _generar_pdf_especifico(self, generador, tipo, fecha_inicio, fecha_fin):
        """Método abstracto para generar PDF específico del servicio"""
        pass
    
    @abstractmethod
    def _generar_excel_especifico(self, generador, tipo, fecha_inicio, fecha_fin):
        """Método abstracto para generar Excel específico del servicio"""
        pass
    
    def _get_total_registros(self):
        """Obtener total de registros del reporte"""
        # Intentar diferentes claves comunes
        for key in ['total_reservas', 'total_miembros', 'total_registros', 'total_canjes']:
            if key in self.data:
                return self.data[key]
        return 0
    
    def _safe_decimal(self, value, default=0):
        """Convertir valor a Decimal de forma segura"""
        if value is None:
            return Decimal(str(default))
        try:
            return Decimal(str(value))
        except:
            return Decimal(str(default))
    
    def _safe_int(self, value, default=0):
        """Convertir valor a int de forma segura"""
        if value is None:
            return default
        try:
            return int(value)
        except:
            return default
    
    def _safe_float(self, value, default=0.0):
        """Convertir valor a float de forma segura"""
        if value is None:
            return default
        try:
            return float(value)
        except:
            return default