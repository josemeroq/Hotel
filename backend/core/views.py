from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.decorators import api_view, action, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from django.db import transaction, models
from django.db.models import Sum, F, Q
from django.utils import timezone
from django.contrib.auth.hashers import make_password
from datetime import datetime, timedelta
from decimal import Decimal
import stripe
from django.conf import settings

from .models import (
    Cliente, Usuario, CategoriaHabitacion, Habitacion,
    Reserva, Pago, MetodoPago, DetallePago,
    ConfigFidelidad, Bono, TarjetaFidelidad,
    AcumulacionPuntos, Canjeo, BeneficioNivel, ReglaBeneficio,
    PromocionInstantanea, AplicacionPromocion, Notificacion, Reporte,
    EmailVerification, PasswordResetToken  
)

from .serializers import (
    ClienteSerializer, UsuarioSerializer, HabitacionSerializer,
    ReservaSerializer, PagoSerializer, MetodoPagoSerializer, DetallePagoSerializer,
    ConfigFidelidadSerializer, BonoSerializer,
    TarjetaFidelidadSerializer, AcumulacionPuntosSerializer,
    CanjeoSerializer, CategoriaHabitacionSerializer,
    BeneficioNivelSerializer, ReglaBeneficioSerializer,
    PromocionInstantaneaSerializer, AplicacionPromocionSerializer,
    NotificacionSerializer, ReporteSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer, ResendVerificationSerializer  
)
from .utils.email_utils import (
    send_verification_email,
    send_password_reset_email,
    send_welcome_email,
    send_password_changed_email
)

# ========================================
#  VERIFICACIÓN DE EMAIL Y RECUPERACIÓN
# ========================================

@api_view(['POST'])
@permission_classes([AllowAny])
@transaction.atomic
def verificar_email(request, token):
    """Verifica el email del usuario usando el token"""
    try:
        verification = EmailVerification.objects.select_for_update().get(token=token)
        
        if not verification.is_valid():
            return Response({
                'success': False,
                'message': 'Este enlace de verificación ha expirado o ya fue usado.',
                'expired': True
            }, status=status.HTTP_400_BAD_REQUEST)
        
        verification.verified = True
        verification.verified_at = timezone.now()
        verification.save()
        
        usuario = verification.usuario_id
        usuario.is_active = True
        usuario.save()
        
        send_welcome_email(usuario)
        
        return Response({
            'success': True,
            'message': '¡Tu cuenta ha sido verificada exitosamente! Ya puedes iniciar sesión.',
            'user': {'email': usuario.email, 'nombre': usuario.nombre}
        }, status=status.HTTP_200_OK)
        
    except EmailVerification.DoesNotExist:
        return Response({
            'success': False,
            'message': 'Token de verificación inválido.',
            'invalid': True
        }, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
@permission_classes([AllowAny])
@transaction.atomic
def reenviar_verificacion(request):
    """Reenvía el email de verificación"""
    serializer = ResendVerificationSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({'success': False, 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        usuario = Usuario.objects.get(email=serializer.validated_data['email'])
        EmailVerification.objects.filter(usuario_id=usuario, verified=False).update(verified=True)
        verification = EmailVerification.objects.create(usuario_id=usuario)
        
        if send_verification_email(usuario, verification.token):
            return Response({'success': True, 'message': 'Se ha enviado un nuevo enlace de verificación.'}, status=status.HTTP_200_OK)
        else:
            return Response({'success': False, 'message': 'Error al enviar el email.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    except Usuario.DoesNotExist:
        return Response({'success': True, 'message': 'Si el email existe, recibirás un enlace.'}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
@transaction.atomic
def solicitar_recuperacion_contrasena(request):
    """Solicita recuperación de contraseña"""
    serializer = PasswordResetRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({'success': False, 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        usuario = Usuario.objects.get(email=serializer.validated_data['email'])
        PasswordResetToken.objects.filter(usuario_id=usuario, used=False).update(used=True)
        reset_token = PasswordResetToken.objects.create(usuario_id=usuario, ip_address=request.META.get('REMOTE_ADDR'))
        send_password_reset_email(usuario, reset_token.token)
    except Usuario.DoesNotExist:
        pass
    
    return Response({'success': True, 'message': 'Si el email existe, recibirás instrucciones.'}, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
@transaction.atomic
def restablecer_contrasena(request):
    """Restablece la contraseña usando el token"""
    serializer = PasswordResetConfirmSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({'success': False, 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        reset_token = PasswordResetToken.objects.select_for_update().get(token=serializer.validated_data['token'])
        
        if not reset_token.is_valid():
            return Response({'success': False, 'message': 'Este enlace ha expirado o ya fue usado.', 'expired': True}, status=status.HTTP_400_BAD_REQUEST)
        
        usuario = reset_token.usuario_id
        usuario.password = make_password(serializer.validated_data['new_password'])
        usuario.save()
        
        reset_token.used = True
        reset_token.used_at = timezone.now()
        reset_token.save()
        
        send_password_changed_email(usuario)
        
        return Response({
            'success': True,
            'message': '¡Tu contraseña ha sido restablecida exitosamente!',
            'user': {'email': usuario.email, 'nombre': usuario.nombre}
        }, status=status.HTTP_200_OK)
        
    except PasswordResetToken.DoesNotExist:
        return Response({'success': False, 'message': 'Token inválido.', 'invalid': True}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
@permission_classes([AllowAny])
def verificar_token_recuperacion(request):
    """Verifica si un token de recuperación es válido"""
    token = request.data.get('token')
    if not token:
        return Response({'valid': False, 'message': 'Token no proporcionado.'}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        reset_token = PasswordResetToken.objects.get(token=token)
        if reset_token.is_valid():
            return Response({
                'valid': True,
                'user': {'email': reset_token.usuario_id.email, 'nombre': reset_token.usuario_id.nombre}
            }, status=status.HTTP_200_OK)
        else:
            return Response({'valid': False, 'expired': True, 'message': 'Enlace expirado.'}, status=status.HTTP_400_BAD_REQUEST)
    except PasswordResetToken.DoesNotExist:
        return Response({'valid': False, 'invalid': True, 'message': 'Token inválido.'}, status=status.HTTP_404_NOT_FOUND)

# ========================================
# MÓDULO DE AUTENTICACIÓN Y USUARIOS
# ========================================

class ClienteViewSet(viewsets.ModelViewSet):
    queryset = Cliente.objects.all()
    serializer_class = ClienteSerializer
    permission_classes = [IsAuthenticated]
    

    @action(detail=False, methods=['post'], url_path='registro', permission_classes=[AllowAny])
    @transaction.atomic
    def registro(self, request):
        serializer = self.get_serializer(data=request.data)
        if serializer.is_valid():
            cliente = serializer.save()
            return Response(
                ClienteSerializer(cliente, context={'request': request}).data, 
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['post'], url_path='activar-fidelizacion')
    @transaction.atomic
    def activar_fidelizacion(self, request):
        try:
            cliente = Cliente.objects.get(usuario_id=request.user)
            
            if cliente.tiene_fidelizacion:
                return Response(
                    {'detail': 'Ya tienes el programa de fidelización activado.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Verificar si existe una fecha de cancelación previa
            if cliente.cancela_fidelizacion:
                fecha_cancelacion = cliente.cancela_fidelizacion
                fecha_reactivacion_permitida = fecha_cancelacion + timedelta(days=30)
                hoy = timezone.now().date()
                
                if hoy < fecha_reactivacion_permitida:
                    dias_restantes = (fecha_reactivacion_permitida - hoy).days
                    return Response(
                        {
                            'detail': f'Debes esperar {dias_restantes} días más para reactivar tu membresía.',
                            'fecha_cancelacion': fecha_cancelacion,
                            'fecha_reactivacion': fecha_reactivacion_permitida,
                            'dias_restantes': dias_restantes
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )
            
            # Activar fidelización
            cliente.tiene_fidelizacion = True
            cliente.save()
            
            # Obtener configuración activa
            config = ConfigFidelidad.objects.filter(activa=True).first()
            if not config:
                config = ConfigFidelidad.objects.first()
            
            # Obtener o crear tarjeta
            tarjeta, created = TarjetaFidelidad.objects.get_or_create(
                cliente_id=cliente,
                defaults={
                    'saldo_puntos': Decimal('0.00'),
                    'puntos_estatus': Decimal('0.00'),
                    'puntos_totales_ganados': Decimal('0.00'),
                    'puntos_totales_canjeados': Decimal('0.00'),
                    'nivel': 'Bronce',
                    'estado': 'Activa',
                    'config_id': config
                }
            )
            
            # Si la tarjeta ya existía pero estaba desactivada, reactivarla
            if not created and tarjeta.estado == 'Desactivada':
                tarjeta.estado = 'Activa'
                tarjeta.save()
            
            # Crear notificación de bienvenida
            Notificacion.objects.create(
                cliente_id=cliente,
                tipo='nivel_upgrade',
                titulo='¡Bienvenido al Programa de Fidelidad!',
                mensaje=f'Tu membresía nivel {tarjeta.nivel} ha sido activada. Comienza a acumular puntos en cada reserva.',
                icono='🎉',
                prioridad='Alta',
                accion_texto='Ver mis beneficios',
                accion_url='/fidelizacion'
            )
            
            return Response({
                'detail': '¡Bienvenido! Programa de fidelización activado exitosamente.',
                'puntos_bienvenida': float(tarjeta.saldo_puntos),
                'nivel': tarjeta.nivel,
                'tarjeta_id': tarjeta.id,
                'es_reactivacion': not created
            }, status=status.HTTP_200_OK)
            
        except Cliente.DoesNotExist:
            return Response({'detail': 'Cliente no encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            return Response(
                {'detail': f'Error al activar: {str(e)}'}, 
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class UsuarioViewSet(viewsets.ModelViewSet):
    queryset = Usuario.objects.all()
    serializer_class = UsuarioSerializer
    permission_classes = [IsAuthenticated]


# ========================================
# MÓDULO DE HABITACIONES
# ========================================

class HabitacionViewSet(viewsets.ModelViewSet):
    queryset = Habitacion.objects.select_related("categoria_id").all()
    serializer_class = HabitacionSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [AllowAny()]
        return [IsAuthenticated()]


class CategoriaHabitacionViewSet(viewsets.ModelViewSet):
    queryset = CategoriaHabitacion.objects.all()
    serializer_class = CategoriaHabitacionSerializer
    permission_classes = [AllowAny]


# ========================================
# MÓDULO DE RESERVAS
# ========================================

class ReservaViewSet(viewsets.ModelViewSet):
    serializer_class = ReservaSerializer

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_queryset(self):
        user = self.request.user
        
        if user.is_authenticated and user.rol == "Cliente":
            try:
                cliente = Cliente.objects.get(usuario_id=user)
                return Reserva.objects.filter(cliente_id=cliente).select_related(
                    "habitacion_id", "cliente_id", "habitacion_id__categoria_id"
                )
            except Cliente.DoesNotExist:
                return Reserva.objects.none()
        
        return Reserva.objects.select_related(
            "habitacion_id", "cliente_id", "habitacion_id__categoria_id"
        ).all()

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.context['request'] = request
        if serializer.is_valid():
            reserva = serializer.save()
            return Response(
                ReservaSerializer(reserva, context={'request': request}).data,
                status=status.HTTP_201_CREATED
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# ========================================
# MÓDULO DE PAGOS
# ========================================

class MetodoPagoViewSet(viewsets.ModelViewSet):
    queryset = MetodoPago.objects.all()
    serializer_class = MetodoPagoSerializer
    permission_classes = [IsAuthenticated]


class DetallePagoViewSet(viewsets.ModelViewSet):
    queryset = DetallePago.objects.all()
    serializer_class = DetallePagoSerializer
    permission_classes = [IsAuthenticated]


class PagoViewSet(viewsets.ModelViewSet):
    queryset = Pago.objects.all()
    serializer_class = PagoSerializer
    permission_classes = [IsAuthenticated]
    
    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if serializer.is_valid():
            pago = serializer.save()
            response_data = PagoSerializer(pago).data
            
            if pago.estado == 'Pagado':
                cliente = pago.reserva_id.cliente_id
                if cliente.tiene_fidelizacion:
                    try:
                        tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente, estado='Activa')
                        acumulacion = AcumulacionPuntos.objects.filter(
                            reserva_id=pago.reserva_id,
                            descripcion__contains=f'Pago #{pago.id}'
                        ).first()
                        
                        if acumulacion:
                            response_data['puntos_info'] = {
                                'puntos_ganados': float(acumulacion.puntos),
                                'puntos_totales': float(acumulacion.puntos),
                                'valor_obtenido': float(acumulacion.puntos),
                                'nuevo_saldo': float(tarjeta.saldo_puntos),
                                'saldo_actual': float(tarjeta.saldo_puntos),
                                'saldo_cli': float(tarjeta.saldo_puntos),
                                'nivel_actual': tarjeta.nivel,
                                'nivel': tarjeta.nivel,
                                'porcentaje_aplicado': float(acumulacion.porcentaje),
                                'fecha_expiracion': acumulacion.fecha_expiracion.isoformat(),
                            }
                            
                            # Crear notificación de pago recibido
                            Notificacion.objects.create(
                                cliente_id=cliente,
                                tipo='pago_recibido',
                                titulo='Pago Confirmado',
                                mensaje=f'Tu pago de ${float(pago.monto)} ha sido procesado exitosamente. ¡Ganaste {float(acumulacion.puntos)} puntos!',
                                icono='💰',
                                reserva_id=pago.reserva_id,
                                prioridad='Normal'
                            )
                    except TarjetaFidelidad.DoesNotExist:
                        pass
            
            return Response(response_data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @transaction.atomic
    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        estado_anterior = instance.estado
        
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        if serializer.is_valid():
            pago = serializer.save()
            response_data = PagoSerializer(pago).data
            
            if estado_anterior != 'Pagado' and pago.estado == 'Pagado':
                cliente = pago.reserva_id.cliente_id
                if cliente.tiene_fidelizacion:
                    try:
                        tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente, estado='Activa')
                        acumulacion = AcumulacionPuntos.objects.filter(
                            reserva_id=pago.reserva_id,
                            descripcion__contains=f'Pago #{pago.id}'
                        ).first()
                        
                        if acumulacion:
                            response_data['puntos_info'] = {
                                'mensaje': '¡Puntos acumulados exitosamente!',
                                'puntos_ganados': float(acumulacion.puntos),
                                'nuevo_saldo': float(tarjeta.saldo_puntos),
                                'nivel': tarjeta.nivel,
                            }
                    except TarjetaFidelidad.DoesNotExist:
                        pass
            
            return Response(response_data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='confirmar-pago')
    @transaction.atomic
    def confirmar_pago(self, request, pk=None):
        pago = self.get_object()
        
        if pago.estado == 'Pagado':
            return Response({'detail': 'Este pago ya está confirmado.'}, status=status.HTTP_400_BAD_REQUEST)
        
        pago.estado = 'Pagado'
        pago.save()
        
        response_data = {
            'detail': 'Pago confirmado exitosamente.',
            'pago': PagoSerializer(pago).data
        }
        
        cliente = pago.reserva_id.cliente_id
        if cliente.tiene_fidelizacion:
            try:
                tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente, estado='Activa')
                acumulacion = AcumulacionPuntos.objects.filter(
                    reserva_id=pago.reserva_id,
                    descripcion__contains=f'Pago #{pago.id}'
                ).first()
                
                if acumulacion:
                    response_data['puntos_info'] = {
                        'mensaje': '¡Felicitaciones! Has ganado puntos.',
                        'puntos_ganados': float(acumulacion.puntos),
                        'nuevo_saldo': float(tarjeta.saldo_puntos),
                        'nivel': tarjeta.nivel,
                    }
            except TarjetaFidelidad.DoesNotExist:
                pass
        
        return Response(response_data, status=status.HTTP_200_OK)


# ========================================
# MÓDULO DE FIDELIZACIÓN
# ========================================

class ConfigFidelidadViewSet(viewsets.ModelViewSet):
    queryset = ConfigFidelidad.objects.all()
    serializer_class = ConfigFidelidadSerializer
    permission_classes = [IsAuthenticated]


class BonoViewSet(viewsets.ModelViewSet):
    queryset = Bono.objects.all()
    serializer_class = BonoSerializer
    permission_classes = [IsAuthenticated]


class BeneficioNivelViewSet(viewsets.ModelViewSet):
    queryset = BeneficioNivel.objects.all()
    serializer_class = BeneficioNivelSerializer
    permission_classes = [IsAuthenticated]


class ReglaBeneficioViewSet(viewsets.ModelViewSet):
    queryset = ReglaBeneficio.objects.all()
    serializer_class = ReglaBeneficioSerializer
    permission_classes = [IsAuthenticated]


class TarjetaFidelidadViewSet(viewsets.ModelViewSet):
    queryset = TarjetaFidelidad.objects.select_related('cliente_id', 'config_id').all()
    serializer_class = TarjetaFidelidadSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        user = self.request.user
        queryset = TarjetaFidelidad.objects.select_related('cliente_id', 'config_id').all()
        
        if user.rol == 'Cliente':
            try:
                cliente = Cliente.objects.get(usuario_id=user)
                return queryset.filter(cliente_id=cliente, cliente_id__tiene_fidelizacion=True)
            except Cliente.DoesNotExist:
                return TarjetaFidelidad.objects.none()
        
        return queryset
    
    @action(detail=False, methods=['get'], url_path='me')
    def mi_tarjeta(self, request):
        try:
            cliente = Cliente.objects.get(usuario_id=request.user)
            
            if not cliente.tiene_fidelizacion:
                return Response(
                    {'detail': 'No tienes el programa de fidelización activado.'},
                    status=status.HTTP_404_NOT_FOUND
                )
            
            tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
            serializer = TarjetaFidelidadSerializer(tarjeta)
            return Response(serializer.data)
            
        except Cliente.DoesNotExist:
            return Response({'detail': 'Cliente no encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        except TarjetaFidelidad.DoesNotExist:
            return Response({'detail': 'No tienes tarjeta de fidelización.'}, status=status.HTTP_404_NOT_FOUND)
    
    @action(detail=True, methods=['get'], url_path='estadisticas')
    def estadisticas(self, request, pk=None):
        tarjeta = self.get_object()
        
        user = self.request.user
        if user.rol == 'Cliente' and tarjeta.cliente_id.usuario_id != user:
            return Response({'detail': 'No tienes permiso para ver esta tarjeta.'}, status=status.HTTP_403_FORBIDDEN)
        
        return Response({
            'saldo_actual': float(tarjeta.saldo_puntos),
            'puntos_totales_acumulados': float(tarjeta.puntos_totales_ganados),
            'puntos_totales_canjeados': float(tarjeta.puntos_totales_canjeados),
            'nivel': tarjeta.nivel,
            'estado': tarjeta.estado,
            'dias_como_miembro': (timezone.now().date() - tarjeta.fecha_registro.date()).days
        })


class AcumulacionPuntosViewSet(viewsets.ModelViewSet):
    queryset = AcumulacionPuntos.objects.select_related('tarjeta_id', 'tarjeta_id__cliente_id').all()
    serializer_class = AcumulacionPuntosSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        user = self.request.user
        queryset = AcumulacionPuntos.objects.select_related(
            'tarjeta_id__cliente_id', 'tarjeta_id__config_id'
        ).all()
        
        if user.rol == 'Cliente':
            try:
                cliente = Cliente.objects.get(usuario_id=user)
                tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
                queryset = queryset.filter(tarjeta_id=tarjeta)
            except (Cliente.DoesNotExist, TarjetaFidelidad.DoesNotExist):
                return AcumulacionPuntos.objects.none()
        
        tarjeta_id = self.request.query_params.get('tarjeta_id', None)
        if tarjeta_id:
            queryset = queryset.filter(tarjeta_id=tarjeta_id)
        
        return queryset.order_by('-fecha_asignacion')
    
    @action(detail=False, methods=['get'], url_path='proximos-a-expirar')
    def proximos_a_expirar(self, request):
        try:
            cliente = Cliente.objects.get(usuario_id=request.user)
            tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
            
            fecha_limite = timezone.now().date() + timedelta(days=30)
            
            puntos_por_expirar = AcumulacionPuntos.objects.filter(
                tarjeta_id=tarjeta,
                fecha_expiracion__lte=fecha_limite,
                fecha_expiracion__gt=timezone.now().date()
            ).order_by('fecha_expiracion')
            
            serializer = self.get_serializer(puntos_por_expirar, many=True)
            return Response(serializer.data)
            
        except (Cliente.DoesNotExist, TarjetaFidelidad.DoesNotExist):
            return Response({'detail': 'No hay tarjeta o cliente asociado.'}, status=status.HTTP_404_NOT_FOUND)


class CanjeoViewSet(viewsets.ModelViewSet):
    queryset = Canjeo.objects.select_related(
        'tarjeta_id__cliente_id', 
        'habitacion_id', 
        'reserva_id',
        'tarjeta_id__config_id'
    ).all()
    serializer_class = CanjeoSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        user = self.request.user
        queryset = self.queryset
        
        if user.rol == 'Cliente':
            try:
                cliente = Cliente.objects.get(usuario_id=user)
                tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
                queryset = queryset.filter(tarjeta_id=tarjeta)
            except (Cliente.DoesNotExist, TarjetaFidelidad.DoesNotExist):
                return Canjeo.objects.none()
        
        tarjeta_id = self.request.query_params.get('tarjeta_id', None)
        if tarjeta_id:
            queryset = queryset.filter(tarjeta_id=tarjeta_id)
        
        return queryset.order_by('-fecha')

    @action(detail=False, methods=['post'], url_path='canjear-reserva')
    @transaction.atomic
    def canjear_reserva(self, request):
        try:
            cliente = Cliente.objects.get(usuario_id=request.user)
            tarjeta = TarjetaFidelidad.objects.select_for_update().get(cliente_id=cliente, estado='Activa')
            
            reserva_id = request.data.get('reserva')
            valor_puntos = request.data.get('puntos_usados')
            
            if not reserva_id or not valor_puntos:
                return Response(
                    {'detail': 'Los campos "reserva" y "puntos_usados" son requeridos.'}, 
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            try:
                puntos_a_descontar = Decimal(str(valor_puntos))
            except (ValueError, TypeError):
                return Response({'detail': 'El valor de puntos debe ser un número válido.'}, status=status.HTTP_400_BAD_REQUEST)

            if puntos_a_descontar > tarjeta.saldo_puntos:
                return Response(
                    {'detail': f'Saldo insuficiente. Tienes {tarjeta.saldo_puntos} puntos.'}, 
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            try:
                reserva = Reserva.objects.get(id=reserva_id, cliente_id=cliente)
            except Reserva.DoesNotExist:
                return Response({'detail': 'Reserva no encontrada.'}, status=status.HTTP_404_NOT_FOUND)

            if Canjeo.objects.filter(reserva_id=reserva, estado='Canjeado').exists():
                return Response({'detail': 'Esta reserva ya ha sido pagada con puntos.'}, status=status.HTTP_400_BAD_REQUEST)
            
            # Calcular valor en dinero
            config = tarjeta.config_id
            valor_dinero = puntos_a_descontar * config.valor_punto
            
            canje = Canjeo.objects.create(
                tarjeta_id=tarjeta,
                puntos_usados=puntos_a_descontar,
                valor_dinero=valor_dinero,
                reserva_id=reserva,
                habitacion_id=reserva.habitacion_id,
                tipo='noches_gratis',
                estado='Canjeado'
            )
            
            tarjeta.saldo_puntos = F('saldo_puntos') - puntos_a_descontar
            tarjeta.puntos_totales_canjeados = F('puntos_totales_canjeados') + puntos_a_descontar
            tarjeta.save(update_fields=['saldo_puntos', 'puntos_totales_canjeados'])
            
            reserva.estado = 'Confirmada'
            reserva.costo_total = 0 
            reserva.save(update_fields=['estado', 'costo_total'])
            
            serializer = self.get_serializer(canje, context={'request': request})
            return Response(serializer.data, status=status.HTTP_201_CREATED)
            
        except Cliente.DoesNotExist:
            return Response({'detail': 'Perfil de cliente no encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        except TarjetaFidelidad.DoesNotExist:
            return Response({'detail': 'No tienes una tarjeta de fidelización activa.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            return Response({'detail': f'Error inesperado: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ========================================
# MÓDULO DE PROMOCIONES INSTANTÁNEAS
# ========================================

class PromocionInstantaneaViewSet(viewsets.ModelViewSet):
    queryset = PromocionInstantanea.objects.all()
    serializer_class = PromocionInstantaneaSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        queryset = PromocionInstantanea.objects.all()
        
        # Filtrar promociones activas y vigentes
        activas = self.request.query_params.get('activas', None)
        if activas == 'true':
            ahora = timezone.now()
            queryset = queryset.filter(
                estado='Activa',
                fecha_inicio__lte=ahora,
                fecha_fin__gte=ahora,
                usos_actuales__lt=F('usos_maximos')
            )
        
        return queryset.order_by('-prioridad', '-fecha_creacion')


class AplicacionPromocionViewSet(viewsets.ModelViewSet):
    queryset = AplicacionPromocion.objects.all()
    serializer_class = AplicacionPromocionSerializer
    permission_classes = [IsAuthenticated]


# ========================================
# MÓDULO DE NOTIFICACIONES
# ========================================
class NotificacionViewSet(viewsets.ModelViewSet):
    queryset = Notificacion.objects.all()
    serializer_class = NotificacionSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        user = self.request.user
        queryset = Notificacion.objects.all()
        
        # Filtrar solo últimas 30 días
        hace_30_dias = timezone.now() - timedelta(days=30)
        queryset = queryset.filter(fecha_creacion__gte=hace_30_dias)
        
        if user.rol == 'Cliente':
            try:
                cliente = Cliente.objects.get(usuario_id=user)
                
                try:
                    tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
                    nivel = tarjeta.nivel
                except TarjetaFidelidad.DoesNotExist:
                    nivel = None
                
                queryset = queryset.filter(
                    Q(cliente_id=cliente) |
                    Q(cliente_id__isnull=True, nivel_destinatario__isnull=True) |
                    Q(cliente_id__isnull=True, nivel_destinatario=nivel)
                )
            except Cliente.DoesNotExist:
                return Notificacion.objects.none()
        
        # Filtrar solo no expiradas
        ahora = timezone.now()
        queryset = queryset.filter(
            Q(expira_en__isnull=True) | Q(expira_en__gt=ahora)
        )
        
        # Filtrar por leídas/no leídas
        no_leidas = self.request.query_params.get('no_leidas', None)
        if no_leidas == 'true':
            queryset = queryset.filter(leida=False)
        
        if self.action == 'list':
            return queryset.order_by('-fecha_creacion')[:50]
        
        return queryset.order_by('-fecha_creacion')
    
    @action(detail=True, methods=['post'], url_path='marcar-leida')
    def marcar_leida(self, request, pk=None):
        notificacion = self.get_object()
        
        if request.user.rol == 'Cliente':
            try:
                cliente = Cliente.objects.get(usuario_id=request.user)
                if notificacion.cliente_id and notificacion.cliente_id != cliente:
                    return Response(
                        {'detail': 'No tienes permiso para marcar esta notificación.'},
                        status=status.HTTP_403_FORBIDDEN
                    )
            except Cliente.DoesNotExist:
                return Response(
                    {'detail': 'Cliente no encontrado.'},
                    status=status.HTTP_404_NOT_FOUND
                )
        
        notificacion.leida = True
        notificacion.fecha_lectura = timezone.now()
        notificacion.save()
        
        serializer = self.get_serializer(notificacion)
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'], url_path='marcar-todas-leidas')
    def marcar_todas_leidas(self, request):
        try:
            cliente = Cliente.objects.get(usuario_id=request.user)
            actualizadas = Notificacion.objects.filter(
                cliente_id=cliente,
                leida=False
            ).update(leida=True, fecha_lectura=timezone.now())
            
            return Response({
                'detail': f'{actualizadas} notificaciones marcadas como leídas.'
            })
        except Cliente.DoesNotExist:
            return Response(
                {'detail': 'Cliente no encontrado.'},
                status=status.HTTP_404_NOT_FOUND
            )
# ========================================
# MÓDULO DE REPORTERÍA
# ========================================

class ReporteViewSet(viewsets.ModelViewSet):
    queryset = Reporte.objects.all()
    serializer_class = ReporteSerializer
    permission_classes = [IsAuthenticated]


# ========================================
# API VIEWS PERSONALIZADOS
# ========================================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def obtener_estado_puntos(request):
    try:
        cliente = Cliente.objects.get(usuario_id=request.user)
        
        if not cliente.tiene_fidelizacion:
            return Response({
                'tiene_fidelizacion': False,
                'mensaje': 'No tienes el programa de fidelización activado.',
                'accion': 'activar_fidelizacion'
            }, status=status.HTTP_200_OK)
        
        tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
        serializer = TarjetaFidelidadSerializer(tarjeta)
        
        return Response({
            'tiene_fidelizacion': True,
            'tarjeta': serializer.data,
            'mensaje_bienvenida': f'¡Hola {cliente.nombre}! Eres nivel {tarjeta.nivel}.'
        }, status=status.HTTP_200_OK)
        
    except Cliente.DoesNotExist:
        return Response({'detail': 'Cliente no encontrado.'}, status=status.HTTP_404_NOT_FOUND)
    except TarjetaFidelidad.DoesNotExist:
        return Response({'detail': 'No tienes tarjeta de fidelización.'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def obtener_beneficios_usuario(request):
    try:
        cliente = Cliente.objects.get(usuario_id=request.user)
        
        if not cliente.tiene_fidelizacion:
            return Response({
                'tiene_fidelizacion': False,
                'mensaje': 'No tienes el programa de fidelización activado.'
            }, status=status.HTTP_200_OK)
        
        tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
        beneficios = BeneficioNivel.objects.filter(
            nivel=tarjeta.nivel,
            activo=True
        ).prefetch_related('reglas')
        
        data = {
            'nivel': tarjeta.nivel,
            'descuento_reserva': None,
            'beneficios_aplicables': [],
            'beneficios_informativos': []
        }
        
        for beneficio in beneficios:
            serialized = BeneficioNivelSerializer(beneficio).data
            
            if beneficio.tipo == 'descuento_porcentaje' and beneficio.aplica_auto_reserva:
                data['descuento_reserva'] = {
                    'tipo': 'porcentaje',
                    'valor': float(beneficio.valor_descuento),
                    'descripcion': beneficio.nombre
                }
            elif beneficio.aplica_auto_reserva:
                data['beneficios_aplicables'].append(serialized)
            else:
                data['beneficios_informativos'].append(serialized)
        
        return Response(data)
        
    except Cliente.DoesNotExist:
        return Response({'detail': 'Cliente no encontrado.'}, status=status.HTTP_404_NOT_FOUND)
    except TarjetaFidelidad.DoesNotExist:
        return Response({'detail': 'No tienes tarjeta de fidelización.'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def calcular_precio_con_beneficios(request):
    precio_base = request.data.get('precio_base')
    
    if not precio_base:
        return Response({
            'detail': 'El campo "precio_base" es requerido.'
        }, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        precio_base = Decimal(str(precio_base))
    except (ValueError, TypeError):
        return Response({
            'detail': 'El precio debe ser un número válido.'
        }, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        cliente = Cliente.objects.get(usuario_id=request.user)
        
        if not cliente.tiene_fidelizacion:
            return Response({
                'precio_base': float(precio_base),
                'precio_final': float(precio_base),
                'descuento_aplicado': 0,
                'mensaje': 'No tienes programa de fidelización activo.'
            })
        
        tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente)
        
        beneficio_descuento = BeneficioNivel.objects.filter(
            nivel=tarjeta.nivel,
            tipo='descuento_porcentaje',
            aplica_auto_reserva=True,
            activo=True
        ).first()
        
        if beneficio_descuento and beneficio_descuento.valor_descuento:
            descuento = precio_base * (beneficio_descuento.valor_descuento / Decimal('100'))
            precio_final = precio_base - descuento
            
            return Response({
                'precio_base': float(precio_base),
                'descuento_porcentaje': float(beneficio_descuento.valor_descuento),
                'descuento_aplicado': float(descuento),
                'precio_final': float(precio_final),
                'nivel': tarjeta.nivel,
                'beneficio': beneficio_descuento.nombre
            })
        
        return Response({
            'precio_base': float(precio_base),
            'precio_final': float(precio_base),
            'descuento_aplicado': 0,
            'nivel': tarjeta.nivel,
            'mensaje': 'Tu nivel no tiene descuento activo en este momento.'
        })
        
    except Cliente.DoesNotExist:
        return Response({
            'precio_base': float(precio_base),
            'precio_final': float(precio_base),
            'descuento_aplicado': 0
        })
    except TarjetaFidelidad.DoesNotExist:
        return Response({
            'precio_base': float(precio_base),
            'precio_final': float(precio_base),
            'descuento_aplicado': 0
        })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def simular_proxima_reserva(request):
    try:
        cliente = Cliente.objects.get(usuario_id=request.user)
        tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente, estado='Activa')
        
        monto_str = request.query_params.get('monto', '0')
        
        try:
            monto = Decimal(monto_str)
        except:
            return Response({'detail': 'El parámetro "monto" debe ser un número válido.'}, status=status.HTTP_400_BAD_REQUEST)
        
        config = tarjeta.config_id
        
        puntos_ganados = (monto * config.porc_ganancia) / Decimal('100')
        puntos_ganados = puntos_ganados.quantize(Decimal('0.01'))
        
        saldo_futuro = tarjeta.saldo_puntos + puntos_ganados
        estatus_futuro = tarjeta.puntos_estatus + puntos_ganados
        
        if estatus_futuro >= config.pts_platino:
            nivel_futuro = 'Platino'
        elif estatus_futuro >= config.pts_oro:
            nivel_futuro = 'Oro'
        elif estatus_futuro >= config.pts_plata:
            nivel_futuro = 'Plata'
        else:
            nivel_futuro = 'Bronce'
        
        subira_nivel = nivel_futuro != tarjeta.nivel
        
        return Response({
            'monto_reserva': float(monto),
            'puntos_que_ganaras': float(puntos_ganados),
            'equivalente_dolares': float(puntos_ganados * config.valor_punto),
            'saldo_actual': float(tarjeta.saldo_puntos),
            'saldo_futuro': float(saldo_futuro),
            'nivel_actual': tarjeta.nivel,
            'nivel_futuro': nivel_futuro,
            'subira_nivel': subira_nivel,
            'mensaje': f'¡Ganarás {float(puntos_ganados):.0f} puntos con esta reserva!' + 
                      (f' Y subirás a nivel {nivel_futuro}! 🎉' if subira_nivel else '')
        }, status=status.HTTP_200_OK)
        
    except (Cliente.DoesNotExist, TarjetaFidelidad.DoesNotExist):
        return Response({'detail': 'No tienes programa de fidelización activo.'}, status=status.HTTP_404_NOT_FOUND)


# ========================================
# INTEGRACIÓN CON STRIPE
# ========================================

stripe.api_key = settings.STRIPE_SECRET_KEY


@api_view(['GET'])
@permission_classes([AllowAny])
def obtener_stripe_public_key(request):
    return Response({
        'publicKey': settings.STRIPE_PUBLIC_KEY,
        'success': True
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])  
def crear_payment_intent_stripe(request):
    try:
        monto = Decimal(request.data.get('total', 0))
        reserva_ids = request.data.get('reserva_ids', [])
        
        if monto <= 0:
            return Response({
                'success': False,
                'error': 'El monto debe ser mayor a 0'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        if not reserva_ids:
            return Response({
                'success': False,
                'error': 'Debe especificar al menos una reserva'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            cliente_obj = Cliente.objects.get(usuario_id=request.user)
            reservas_validas = Reserva.objects.filter(
                id__in=reserva_ids, 
                cliente_id=cliente_obj
            )
            
            if reservas_validas.count() != len(reserva_ids):
                return Response({
                    'success': False,
                    'error': 'Algunas reservas no pertenecen a este usuario'
                }, status=status.HTTP_403_FORBIDDEN)
                
        except Cliente.DoesNotExist:
            return Response({
                'success': False,
                'error': 'Usuario no tiene perfil de cliente'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        monto_centavos = int(monto * 100)
        cliente_nombre_completo = f"{cliente_obj.nombre} {cliente_obj.apellido}"
        
        intent = stripe.PaymentIntent.create(
            amount=monto_centavos,
            currency='usd',
            metadata={
                'reserva_ids': ','.join(map(str, reserva_ids)),
                'hotel': 'Manta Real',
                'cliente_id': cliente_obj.id,
                'cliente_nombre': cliente_nombre_completo,
                'cliente_email': request.user.email,
                'usuario_id': request.user.id
            },
            receipt_email=request.user.email,
            description=f'Reservas Hotel Manta Real - Cliente: {cliente_nombre_completo}',
            automatic_payment_methods={'enabled': True}
        )
        
        return Response({
            'success': True,
            'client_secret': intent.client_secret,
            'payment_intent_id': intent.id,
            'amount': float(monto),
            'cliente_email': request.user.email,
            'cliente_nombre': cliente_nombre_completo
        })
        
    except stripe.error.StripeError as e:
        return Response({
            'success': False,
            'error': f'Error de Stripe: {str(e)}'
        }, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        return Response({
            'success': False,
            'error': f'Error del servidor: {str(e)}'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@permission_classes([AllowAny])
@transaction.atomic
def confirmar_pago_stripe(request):
    try:
        payment_intent_id = request.data.get('payment_intent_id')
        reserva_ids = request.data.get('reserva_ids', [])
        
        if not payment_intent_id:
            return Response({
                'success': False,
                'error': 'payment_intent_id es requerido'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        intent = stripe.PaymentIntent.retrieve(payment_intent_id)
        
        if intent.status != 'succeeded':
            return Response({
                'success': False,
                'error': f'El pago no se completó. Estado: {intent.status}'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        monto_decimal = Decimal(intent.amount) / Decimal(100)
        
        metodo_pago, created = MetodoPago.objects.get_or_create(
            nombre='Tarjeta de Crédito',
            defaults={
                'descripcion': 'Pago con tarjeta de crédito/débito procesado por Stripe'
            }
        )
        
        reservas = Reserva.objects.filter(id__in=reserva_ids)
        
        if not reservas.exists():
            return Response({
                'success': False,
                'error': 'No se encontraron las reservas'
            }, status=status.HTTP_404_NOT_FOUND)
        
        pagos_creados = []
        puntos_info = None
        
        for reserva in reservas:
            pago = Pago.objects.create(
                monto=reserva.costo_total,
                reserva_id=reserva,
                estado='Pagado',
                referencia_externa=payment_intent_id
            )
            
            DetallePago.objects.create(
                pago_id=pago,
                metodo_id=metodo_pago,
                monto_parcial=reserva.costo_total
            )
            
            reserva.estado = 'Confirmada'
            reserva.save()
            
            # Crear notificación
            Notificacion.objects.create(
                cliente_id=reserva.cliente_id,
                tipo='pago_recibido',
                titulo='Pago Procesado',
                mensaje=f'Tu pago de ${float(pago.monto)} ha sido confirmado.',
                icono='💳',
                reserva_id=reserva,
                prioridad='Alta'
            )
            
            cliente = reserva.cliente_id
            if cliente.tiene_fidelizacion:
                try:
                    tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente, estado='Activa')
                    acumulacion = AcumulacionPuntos.objects.filter(
                        reserva_id=reserva,
                        descripcion__contains=f'Pago #{pago.id}'
                    ).first()
                    
                    if acumulacion:
                        puntos_info = {
                            'puntos_ganados': float(acumulacion.puntos),
                            'nuevo_saldo': float(tarjeta.saldo_puntos),
                            'nivel': tarjeta.nivel,
                        }
                except TarjetaFidelidad.DoesNotExist:
                    pass
            
            pagos_creados.append({
                'id': pago.id,
                'reserva_id': reserva.id,
                'monto': float(pago.monto)
            })
        
        response_data = {
            'success': True,
            'payment_intent_id': payment_intent_id,
            'monto_total': float(monto_decimal),
            'pagos': pagos_creados,
        }
        
        if puntos_info:
            response_data['puntos_info'] = puntos_info
        
        return Response(response_data)
        
    except stripe.error.StripeError as e:
        return Response({
            'success': False,
            'error': f'Error de Stripe: {str(e)}'
        }, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        return Response({
            'success': False,
            'error': f'Error del servidor: {str(e)}'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)