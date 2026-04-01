from django.contrib import admin
from django.urls import path, include
from django.conf import settings 
from django.conf.urls.static import static 

# IMPORTAR VISTAS DE SIMPLE JWT
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

urlpatterns = [
    # Rutas del Panel de Administración de Django
    path('admin/', admin.site.urls),
    
    # Rutas para la Autenticación de Tokens JWT
    # 1. OBTENER TOKEN: Se usa en el componente Login.js (POST con email y password)
    path('api/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    
    # 2. REFRESCAR TOKEN: Se usa para renovar el token de acceso cuando caduca
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    # Rutas de la API Principal (core/urls.py)
    # 3. Incluye todos los ViewSets (clientes, habitaciones, reservas, etc.)
    path('api/', include('core.urls')),
]

# ====================================================================
# SERVIR ARCHIVOS MEDIA EN DESARROLLO (SOLUCIÓN AL ERROR 404)
# Esto solo funciona cuando DEBUG=True en settings.py
# ====================================================================

if settings.DEBUG:
    # Agrega la URL y la ruta física para los archivos media
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)