# core/reportes/tests.py

from django.test import TestCase
from django.contrib.auth import get_user_model
from core.models import Reporte
from datetime import date, timedelta
from decimal import Decimal

User = get_user_model()


class ReporteServiceTest(TestCase):
    """Tests para servicios de reportes"""

    def setUp(self):
        self.user = User.objects.create_user(
            email='test@test.com',
            password='test123',
            nombre='Test User',
            rol='Administrador',
        )

    def test_generar_reporte_json(self):
        """Test generación de reporte JSON de reservaciones"""
        from .servicios.reservacion_reports import ReservacionReportService

        service = ReservacionReportService()
        resultado = service.generar_reporte(
            tipo='reservas_estado',
            formato='json',
            fecha_inicio=date.today() - timedelta(days=30),
            fecha_fin=date.today(),
        )

        self.assertIsNotNone(resultado)
        self.assertIn('data', resultado)
        self.assertIsNone(resultado['archivo'])

    def test_generar_reporte_fidelizacion_json(self):
        """Test generación de reporte JSON de fidelización"""
        from .servicios.loyalty_reports import LoyaltyReportService

        service = LoyaltyReportService()
        resultado = service.generar_reporte(
            tipo='miembros_activos',
            formato='json',
            fecha_inicio=date.today() - timedelta(days=30),
            fecha_fin=date.today(),
        )

        self.assertIsNotNone(resultado)
        self.assertIn('data', resultado)
        self.assertIsNone(resultado['archivo'])

    def test_crear_reporte_en_bd(self):
        """Test creación de reporte en base de datos"""
        reporte = Reporte.objects.create(
            tipo='reservas_estado',
            formato='pdf',
            usuario_id=self.user,           # campo correcto: usuario_id
            estado='Generado',
            total_registros=10,
            tiempo_seg=Decimal('1.5'),       # campo correcto: tiempo_seg
        )

        self.assertEqual(reporte.tipo, 'reservas_estado')
        self.assertEqual(reporte.usuario_id, self.user)
        self.assertEqual(reporte.estado, 'Generado')
        self.assertEqual(reporte.tiempo_seg, Decimal('1.5'))


class ReporteAPITest(TestCase):
    """Tests para API de reportes"""

    def setUp(self):
        self.user = User.objects.create_user(
            email='admin@test.com',
            password='test123',
            nombre='Admin User',
            rol='Administrador',
            is_staff=True,
            is_active=True,
        )
        self.client.force_login(self.user)

    def test_endpoint_tipos_disponibles(self):
        """Test endpoint de tipos disponibles"""
        response = self.client.get('/api/reportes/tipos/')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn('data', data)
        self.assertIn('reservas', data['data'])
        self.assertIn('fidelizacion', data['data'])