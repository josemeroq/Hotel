from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .serializers import MyTokenObtainPairSerializer
from . import views


# Vista de login personalizada 
class CustomTokenView(TokenObtainPairView):
    serializer_class = MyTokenObtainPairSerializer


router = DefaultRouter()

router.register(r'usuarios', views.UsuarioViewSet, basename='usuario')
router.register(r'clientes', views.ClienteViewSet, basename='cliente')
router.register(r'categorias-habitacion', views.CategoriaHabitacionViewSet, basename='categoriahabitacion')
router.register(r'habitaciones', views.HabitacionViewSet, basename='habitacion')
router.register(r'reservas', views.ReservaViewSet, basename='reserva')
router.register(r'pagos', views.PagoViewSet, basename='pago')
router.register(r'metodos-pago', views.MetodoPagoViewSet, basename='metodopago')
router.register(r'detalles-pago', views.DetallePagoViewSet, basename='detallepago')
router.register(r'configuracion-fidelidad', views.ConfigFidelidadViewSet, basename='configfidelidad')
router.register(r'bonos', views.BonoViewSet, basename='bono')
router.register(r'beneficios-nivel', views.BeneficioNivelViewSet, basename='beneficionivel')
router.register(r'reglas-beneficio', views.ReglaBeneficioViewSet, basename='reglabeneficio')
router.register(r'tarjetas-fidelidad', views.TarjetaFidelidadViewSet, basename='tarjetafidelidad')
router.register(r'acumulacion-puntos', views.AcumulacionPuntosViewSet, basename='acumulacionpuntos')
router.register(r'canjeos', views.CanjeoViewSet, basename='canjeo')
router.register(r'promociones-instantaneas', views.PromocionInstantaneaViewSet, basename='promocioninstantanea')
router.register(r'aplicaciones-promocion', views.AplicacionPromocionViewSet, basename='aplicacionpromocion')
router.register(r'notificaciones', views.NotificacionViewSet, basename='notificacion')
router.register(r'reportes', views.ReporteViewSet, basename='reporte')

urlpatterns = [
    path('', include(router.urls)),

    path('auth/login/', CustomTokenView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    # VERIFICACIÓN DE EMAIL
    path('auth/verificar-email/<str:token>/', views.verificar_email, name='verificar-email'),
    path('auth/reenviar-verificacion/', views.reenviar_verificacion, name='reenviar-verificacion'),

    # RECUPERACIÓN DE CONTRASEÑA
    path('auth/solicitar-recuperacion/', views.solicitar_recuperacion_contrasena, name='solicitar-recuperacion'),
    path('auth/restablecer-contrasena/', views.restablecer_contrasena, name='restablecer-contrasena'),
    path('auth/verificar-token-recuperacion/', views.verificar_token_recuperacion, name='verificar-token-recuperacion'),

    # ENDPOINTS DE FIDELIZACIÓN Y BENEFICIOS
    path('fidelizacion/estado-puntos/', views.obtener_estado_puntos, name='estado-puntos'),
    path('fidelizacion/simular-reserva/', views.simular_proxima_reserva, name='simular-reserva'),
    path('beneficios/me/', views.obtener_beneficios_usuario, name='beneficios-usuario'),
    path('beneficios/calcular-precio/', views.calcular_precio_con_beneficios, name='calcular-precio-beneficios'),

    # ENDPOINTS DE STRIPE
    path('stripe/public-key/', views.obtener_stripe_public_key, name='stripe-public-key'),
    path('stripe/crear-payment-intent/', views.crear_payment_intent_stripe, name='stripe-crear-payment-intent'),
    path('stripe/confirmar-pago/', views.confirmar_pago_stripe, name='stripe-confirmar-pago'),
]