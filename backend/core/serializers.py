from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.db import transaction
from django.db.models import Sum, Q, F
from datetime import date
from django.utils import timezone
from decimal import Decimal

from .models import (
    Cliente, Usuario, CategoriaHabitacion, Habitacion,
    Reserva, Pago, MetodoPago, DetallePago,
    ConfigFidelidad, Bono, BeneficioNivel, ReglaBeneficio,
    TarjetaFidelidad, AcumulacionPuntos, Canjeo,
    PromocionInstantanea, AplicacionPromocion, Notificacion, Reporte,
    EmailVerification, PasswordResetToken
)


# ========================================
# MÓDULO DE AUTENTICACIÓN JWT
# ========================================

class MyTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Serializer personalizado para JWT con validación de cuenta activa.
    Lee nombre y apellido frescos desde Cliente en cada login.
    """
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['user_id'] = user.id
        token['email'] = user.email
        token['nombre'] = user.nombre
        token['rol'] = user.rol

        try:
            cliente = Cliente.objects.get(usuario_id=user)
            token['nombre'] = cliente.nombre
            token['apellido'] = cliente.apellido
            token['cliente_id'] = cliente.id
            token['tiene_fidelizacion'] = cliente.tiene_fidelizacion
        except Cliente.DoesNotExist:
            token['cliente_id'] = None
            token['tiene_fidelizacion'] = False

        return token

    def validate(self, attrs):
        try:
            user = Usuario.objects.get(email=attrs.get('email'))
            if not user.is_active:
                raise serializers.ValidationError({
                    'detail': '❌ Esta cuenta no está activa. Por favor verifica tu email primero.',
                    'email_no_verificado': True
                })
        except Usuario.DoesNotExist:
            pass

        data = super().validate(attrs)

        try:
            cliente = Cliente.objects.get(usuario_id=self.user)
            data['user'] = {
                'id': self.user.id,
                'email': self.user.email,
                'nombre': cliente.nombre,
                'apellido': cliente.apellido,
                'rol': self.user.rol,
                'cliente_id': cliente.id,
                'tiene_fidelizacion': cliente.tiene_fidelizacion,
            }
        except Cliente.DoesNotExist:
            data['user'] = {
                'id': self.user.id,
                'email': self.user.email,
                'nombre': self.user.nombre,
                'rol': self.user.rol,
                'cliente_id': None,
                'tiene_fidelizacion': False,
            }

        return data


# ========================================
#  SERIALIZERS DE VERIFICACIÓN Y RECUPERACIÓN
# ========================================

class EmailVerificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailVerification
        fields = ['token', 'created_at', 'expires_at', 'verified', 'verified_at']
        read_only_fields = ['token', 'created_at', 'expires_at', 'verified', 'verified_at']


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        try:
            usuario = Usuario.objects.get(email=value)
            if not usuario.is_active:
                raise serializers.ValidationError(
                    "Esta cuenta no está activa. Por favor verifica tu email primero."
                )
        except Usuario.DoesNotExist:
            pass
        return value


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(min_length=4, write_only=True)
    confirm_password = serializers.CharField(min_length=4, write_only=True)

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'Las contraseñas no coinciden.'
            })
        return data

    def validate_token(self, value):
        try:
            reset_token = PasswordResetToken.objects.get(token=value)
            if not reset_token.is_valid():
                raise serializers.ValidationError(
                    'Este enlace de recuperación ha expirado o ya fue usado.'
                )
        except PasswordResetToken.DoesNotExist:
            raise serializers.ValidationError('Token de recuperación inválido.')
        return value


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        try:
            usuario = Usuario.objects.get(email=value)
            if usuario.is_active:
                raise serializers.ValidationError("Esta cuenta ya está verificada.")
        except Usuario.DoesNotExist:
            raise serializers.ValidationError("No existe una cuenta con este email.")
        return value


# ========================================
# BASE SERIALIZER
# ========================================

class BaseSerializer(serializers.ModelSerializer):
    class Meta:
        abstract = True
        fields = "__all__"


# ========================================
# MÓDULO DE USUARIOS
# ========================================

class UsuarioSerializer(BaseSerializer):
    class Meta(BaseSerializer.Meta):
        model = Usuario
        fields = ['id', 'nombre', 'email', 'rol', 'fecha_registro', 'password', 'is_staff', 'is_active']
        extra_kwargs = {'password': {'write_only': True}}

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = Usuario.objects.create_user(**validated_data)
        user.set_password(password)
        user.save()
        return user


class ClienteSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(write_only=True, required=True)
    contraseña = serializers.CharField(write_only=True, required=True, min_length=4)
    usuario_id_data = serializers.PrimaryKeyRelatedField(source='usuario_id', read_only=True)
    edad = serializers.IntegerField(read_only=True)

    class Meta:
        model = Cliente
        fields = [
            'id', 'nombre', 'apellido', 'email', 'genero',
            'nacionalidad', 'fecha_nacimiento', 'edad', 'telefono', 'direccion',
            'usuario_id_data', 'contraseña', 'tiene_fidelizacion',
            'cancela_fidelizacion', 'fecha_registro'
        ]
        read_only_fields = ['cancela_fidelizacion', 'usuario_id_data', 'fecha_registro', 'edad']

    @transaction.atomic
    def create(self, validated_data):
        from .models import EmailVerification
        from .utils.email_utils import send_verification_email

        email = validated_data.pop('email')
        password = validated_data.pop('contraseña')
        validated_data['email'] = email

        usuario = Usuario.objects.create_user(
            email=email,
            nombre=validated_data.get('nombre'),
            password=password,
            rol="Cliente",
            is_active=False
        )

        cliente = Cliente.objects.create(usuario_id=usuario, **validated_data)

        verification = EmailVerification.objects.create(usuario_id=usuario)
        send_verification_email(usuario, verification.token)

        return cliente

    def update(self, instance, validated_data):
        validated_data.pop('email', None)
        validated_data.pop('contraseña', None)
        validated_data.pop('usuario_id', None)

        if 'tiene_fidelizacion' in validated_data:
            if instance.tiene_fidelizacion and not validated_data['tiene_fidelizacion']:
                validated_data['cancela_fidelizacion'] = timezone.now().date()

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()
        return instance

    def validate_email(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError("El email es obligatorio")

        value = value.strip()

        if not self.instance:
            if Usuario.objects.filter(email=value).exists():
                raise serializers.ValidationError("Este email ya está registrado")
            if Cliente.objects.filter(email=value).exists():
                raise serializers.ValidationError("Este email ya está registrado")

        return value

    def validate_nombre(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError("El nombre es obligatorio")
        return value.strip()

    def validate_apellido(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError("El apellido es obligatorio")
        return value.strip()

    def validate_contraseña(self, value):
        if not value or len(value) < 4:
            raise serializers.ValidationError("La contraseña debe tener al menos 4 caracteres")
        return value


# ========================================
# MÓDULO DE HABITACIONES
# ========================================

class CategoriaHabitacionSerializer(BaseSerializer):
    imagen_url = serializers.SerializerMethodField()

    class Meta(BaseSerializer.Meta):
        model = CategoriaHabitacion
        fields = [
            'id', 'nombre', 'descripcion', 'capacidad',
            'puntos_noche', 'imagen', 'imagen_url',
            'activo', 'orden'
        ]

    def get_imagen_url(self, obj):
        request = self.context.get('request')
        if obj.imagen and request:
            return request.build_absolute_uri(obj.imagen.url)
        return None


class HabitacionSerializer(serializers.ModelSerializer):
    categoria = CategoriaHabitacionSerializer(source='categoria_id', read_only=True)
    categoria_nombre = serializers.CharField(source='categoria_id.nombre', read_only=True)

    class Meta:
        model = Habitacion
        fields = [
            'id', 'numero', 'estado', 'precio_noche',
            'categoria', 'categoria_nombre',
            'permite_mascotas', 'solo_no_fumadores', 'accesible',
            'fecha_creacion', 'fecha_ultima_modificacion'
        ]


# ========================================
# MÓDULO DE RESERVAS
# ========================================

class ReservaSerializer(serializers.ModelSerializer):
    cliente_nombre = serializers.CharField(source='cliente_id.nombre', read_only=True)
    habitacion_numero = serializers.CharField(source='habitacion_id.numero', read_only=True)
    habitacion_id_value = serializers.IntegerField(source='habitacion_id.id', read_only=True)
    estado = serializers.CharField(required=False)
    adultos = serializers.IntegerField(write_only=True, min_value=1, required=False)
    ninos = serializers.IntegerField(write_only=True, min_value=0, required=False)
    habitacion_write = serializers.PrimaryKeyRelatedField(
        queryset=Habitacion.objects.all(),
        write_only=True,
        required=False,
        source='habitacion_id'
    )
    descuento_aplicado = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    porcentaje_descuento_aplicado = serializers.DecimalField(max_digits=5, decimal_places=2, read_only=True, default=0)
    precio_sin_descuento = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    descuento_fidelizacion = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True, default=0)
    descuento_promocion = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True, default=0)
    # ✅ NUEVO: campo para indicar qué tipo de descuento ganó
    tipo_descuento_aplicado = serializers.CharField(read_only=True, default='ninguno')

    class Meta:
        model = Reserva
        fields = [
            'id', 'fecha_entrada', 'fecha_salida', 'estado',
            'costo_habitacion', 'descuento', 'costo_total',
            'requiere_accesibilidad', 'viaja_con_mascotas',
            'cliente_id', 'usuario_creador_id',
            'cliente_nombre', 'habitacion_write', 'habitacion_id_value', 'habitacion_numero',
            'adultos', 'ninos', 'num_adultos', 'num_ninos',
            'notas_cliente', 'fecha_creacion', 'fecha_modificacion', 'fecha_cancelacion',
            'fecha_checkin_real', 'fecha_checkout_real',
            'descuento_aplicado', 'porcentaje_descuento_aplicado', 'precio_sin_descuento',
            'descuento_fidelizacion', 'descuento_promocion',
            'tipo_descuento_aplicado',
        ]
        read_only_fields = [
            'cliente_id', 'usuario_creador_id', 'costo_habitacion', 'descuento', 'costo_total',
            'fecha_creacion', 'fecha_modificacion', 'fecha_cancelacion',
            'fecha_checkin_real', 'fecha_checkout_real',
            'descuento_fidelizacion', 'descuento_promocion',
            'tipo_descuento_aplicado',
        ]

    def validate(self, data):
        if self.instance is None:
            fecha_entrada = data.get('fecha_entrada')
            fecha_salida = data.get('fecha_salida')
            habitacion = data.get('habitacion_id')
            adultos = data.get('adultos', 0)
            ninos = data.get('ninos', 0)

            if fecha_entrada >= fecha_salida:
                raise serializers.ValidationError({
                    "fecha_salida": "La fecha de salida debe ser posterior a la fecha de entrada."
                })

            if fecha_entrada < date.today():
                raise serializers.ValidationError({
                    "fecha_entrada": "La fecha de entrada no puede ser en el pasado."
                })

            if not habitacion:
                raise serializers.ValidationError({
                    "habitacion": "Debe seleccionar una habitación."
                })

            if habitacion.estado != 'Disponible':
                raise serializers.ValidationError({
                    "habitacion": f"La habitación {habitacion.numero} no está disponible."
                })

            capacidad_requerida = adultos + ninos
            if capacidad_requerida > habitacion.categoria_id.capacidad:
                raise serializers.ValidationError({
                    "detail": f"La habitación {habitacion.numero} solo tiene capacidad para {habitacion.categoria_id.capacidad} personas."
                })

            reservas_conflicto = Reserva.objects.filter(
                habitacion_id=habitacion,
                fecha_entrada__lt=fecha_salida,
                fecha_salida__gt=fecha_entrada
            ).exclude(estado='Cancelada')

            if reservas_conflicto.exists():
                primera_reserva = reservas_conflicto.first()
                raise serializers.ValidationError({
                    "habitacion": f"La habitación {habitacion.numero} ya está reservada del {primera_reserva.fecha_entrada} al {primera_reserva.fecha_salida}."
                })

        return data

    @transaction.atomic
    def create(self, validated_data):
        adultos = validated_data.pop('adultos')
        ninos = validated_data.pop('ninos')
        habitacion = validated_data.pop('habitacion_id')
        validated_data.pop('estado', None)

        fecha_entrada = validated_data["fecha_entrada"]
        fecha_salida = validated_data["fecha_salida"]
        noches = (fecha_salida - fecha_entrada).days

        user = self.context["request"].user
        try:
            cliente = Cliente.objects.get(usuario_id=user)
        except Cliente.DoesNotExist:
            raise serializers.ValidationError({
                "detail": "Este usuario no tiene perfil de cliente."
            })

        precio_base = habitacion.precio_noche * noches
        nivel_cliente = None
        promociones_a_registrar = []

        # ─────────────────────────────────────────────────────────────────
        # 1. CALCULAR DESCUENTO POR NIVEL DE FIDELIZACIÓN
        # ─────────────────────────────────────────────────────────────────
        descuento_fidelizacion = Decimal('0.00')
        porcentaje_fidelizacion = Decimal('0.00')

        if cliente.tiene_fidelizacion:
            try:
                tarjeta = TarjetaFidelidad.objects.get(cliente_id=cliente, estado='Activa')
                nivel_cliente = tarjeta.nivel

                beneficio_descuento = BeneficioNivel.objects.filter(
                    nivel=tarjeta.nivel,
                    tipo='descuento_porcentaje',
                    aplica_auto_reserva=True,
                    activo=True
                ).first()

                if beneficio_descuento and beneficio_descuento.valor_descuento:
                    porcentaje_fidelizacion = beneficio_descuento.valor_descuento
                    descuento_fidelizacion = precio_base * (porcentaje_fidelizacion / Decimal('100'))

            except TarjetaFidelidad.DoesNotExist:
                pass

        # ─────────────────────────────────────────────────────────────────
        # 2. CALCULAR DESCUENTO POR PROMOCIONES INSTANTÁNEAS ACTIVAS
        #    Solo se evalúan descuentos monetarios (porcentaje o fijo).
        #    Los beneficios no monetarios (upgrade, amenidad, puntos_extra)
        #    se registran igualmente pero no afectan el precio.
        # ─────────────────────────────────────────────────────────────────
        ahora = timezone.now()
        mejor_descuento_promocion = Decimal('0.00')
        mejor_promo = None
        promos_no_monetarias = []

        promociones_activas = PromocionInstantanea.objects.filter(
            estado='Activa',
            fecha_inicio__lte=ahora,
            fecha_fin__gte=ahora,
            usos_actuales__lt=F('usos_maximos')
        ).filter(
            Q(habitacion_id=habitacion) | Q(habitacion_id__isnull=True)
        ).filter(
            Q(categoria_id=habitacion.categoria_id) | Q(categoria_id__isnull=True)
        ).filter(
            Q(nivel_requerido__isnull=True) | Q(nivel_requerido=nivel_cliente)
        )

        for promo in promociones_activas:
            # Verificar límite de usos por cliente
            usos_cliente = AplicacionPromocion.objects.filter(
                promocion_id=promo,
                cliente_id=cliente,
                estado='Aplicado'
            ).count()

            if usos_cliente >= promo.uso_por_cliente:
                continue

            if promo.tipo_beneficio == 'descuento_porcentaje':
                valor = precio_base * (promo.valor_beneficio / Decimal('100'))
                # Guardamos la promo con el mayor descuento monetario
                if valor > mejor_descuento_promocion:
                    mejor_descuento_promocion = valor
                    mejor_promo = promo

            elif promo.tipo_beneficio == 'descuento_fijo':
                valor = min(promo.valor_beneficio, precio_base)
                if valor > mejor_descuento_promocion:
                    mejor_descuento_promocion = valor
                    mejor_promo = promo

            elif promo.tipo_beneficio in ['puntos_extra', 'upgrade', 'amenidad']:
                # No afectan precio; se registran siempre
                promos_no_monetarias.append(promo)

        # ─────────────────────────────────────────────────────────────────
        # 3. REGLA: SE APLICA SOLO EL MAYOR DESCUENTO
        #    Si el descuento de la promoción es mayor al de fidelización
        #    → se usa la promoción y el descuento de fidelización queda en 0.
        #    Si el descuento de fidelización es mayor (o igual)
        #    → se usa fidelización y la promoción monetaria queda en 0.
        #    Los beneficios no monetarios se registran en ambos casos.
        # ─────────────────────────────────────────────────────────────────
        if mejor_descuento_promocion > descuento_fidelizacion:
            # La promoción gana
            descuento_aplicado = mejor_descuento_promocion
            descuento_fidelizacion_final = Decimal('0.00')
            descuento_promocion_final = mejor_descuento_promocion
            tipo_descuento = 'promocion'
            porcentaje_descuento = Decimal('0.00')

            if mejor_promo:
                if mejor_promo.tipo_beneficio == 'descuento_porcentaje':
                    porcentaje_descuento = mejor_promo.valor_beneficio
                descripcion_promo = (
                    f'{mejor_promo.titulo} '
                    f'({mejor_promo.valor_beneficio}{"%" if mejor_promo.tipo_beneficio == "descuento_porcentaje" else "$"} OFF)'
                )
                promociones_a_registrar.append({
                    'promo': mejor_promo,
                    'valor': mejor_descuento_promocion,
                    'descripcion': descripcion_promo
                })
        else:
            # La fidelización gana (o empate → fidelización tiene prioridad)
            descuento_aplicado = descuento_fidelizacion
            descuento_fidelizacion_final = descuento_fidelizacion
            descuento_promocion_final = Decimal('0.00')
            tipo_descuento = 'fidelizacion' if descuento_fidelizacion > 0 else 'ninguno'
            porcentaje_descuento = porcentaje_fidelizacion
            # La promo monetaria NO se registra si no ganó
            mejor_promo = None

        # Registrar promos no monetarias (upgrade, amenidad, puntos_extra) siempre
        for promo in promos_no_monetarias:
            usos_cliente = AplicacionPromocion.objects.filter(
                promocion_id=promo,
                cliente_id=cliente,
                estado='Aplicado'
            ).count()
            if usos_cliente < promo.uso_por_cliente:
                promociones_a_registrar.append({
                    'promo': promo,
                    'valor': Decimal('0.00'),
                    'descripcion': promo.descripcion_beneficio or promo.titulo
                })

        # Calcular costo total (nunca negativo)
        costo_total = precio_base - descuento_aplicado
        costo_total = max(costo_total, Decimal('0.00'))

        # ─────────────────────────────────────────────────────────────────
        # 4. CREAR LA RESERVA
        # ─────────────────────────────────────────────────────────────────
        reserva = Reserva.objects.create(
            cliente_id=cliente,
            usuario_creador_id=user,
            habitacion_id=habitacion,
            estado="Pendiente",
            costo_habitacion=precio_base,
            descuento=descuento_aplicado,
            costo_total=costo_total,
            num_adultos=adultos,
            num_ninos=ninos,
            **validated_data
        )

        # ─────────────────────────────────────────────────────────────────
        # 5. REGISTRAR APLICACIONES DE PROMOCIÓN Y ACTUALIZAR USOS
        # ─────────────────────────────────────────────────────────────────
        for item in promociones_a_registrar:
            promo = item['promo']

            AplicacionPromocion.objects.create(
                promocion_id=promo,
                reserva_id=reserva,
                cliente_id=cliente,
                valor_aplicado=item['valor'],
                descripcion_aplicacion=item['descripcion'],
                estado='Aplicado'
            )

            PromocionInstantanea.objects.filter(pk=promo.pk).update(
                usos_actuales=F('usos_actuales') + 1
            )

            promo.refresh_from_db()
            if promo.usos_actuales >= promo.usos_maximos:
                PromocionInstantanea.objects.filter(pk=promo.pk).update(estado='Agotada')

        # Adjuntar info extra al objeto para que to_representation() la use
        reserva.precio_sin_descuento = precio_base
        reserva.descuento_aplicado = descuento_aplicado
        reserva.porcentaje_descuento_aplicado = porcentaje_descuento
        reserva._descuento_fidelizacion = descuento_fidelizacion_final
        reserva._descuento_promocion = descuento_promocion_final
        reserva._tipo_descuento_aplicado = tipo_descuento
        reserva._promociones_info = [
            {
                'titulo': i['promo'].titulo,
                'valor': float(i['valor']),
                'descripcion': i['descripcion']
            }
            for i in promociones_a_registrar
        ]

        return reserva

    def to_representation(self, instance):
        representation = super().to_representation(instance)

        noches = (instance.fecha_salida - instance.fecha_entrada).days
        precio_base = instance.habitacion_id.precio_noche * noches

        representation['precio_sin_descuento'] = float(precio_base)
        representation['descuento_aplicado'] = float(instance.descuento or 0)
        representation['descuento_fidelizacion'] = 0
        representation['descuento_promocion'] = 0
        representation['porcentaje_descuento_aplicado'] = 0
        representation['tipo_descuento_aplicado'] = 'ninguno'
        representation['promociones_aplicadas'] = []

        # Si vienen de la creación (atributos temporales), usarlos directamente
        if hasattr(instance, '_descuento_fidelizacion'):
            representation['descuento_fidelizacion'] = float(instance._descuento_fidelizacion)
            representation['descuento_promocion'] = float(instance._descuento_promocion)
            representation['tipo_descuento_aplicado'] = getattr(instance, '_tipo_descuento_aplicado', 'ninguno')
            representation['promociones_aplicadas'] = getattr(instance, '_promociones_info', [])
        else:
            # Lectura desde BD — reconstruir desglose desde AplicacionPromocion
            aplicaciones = AplicacionPromocion.objects.filter(
                reserva_id=instance,
                estado='Aplicado'
            )

            total_promo_bd = sum(
                float(a.valor_aplicado) for a in aplicaciones
                if a.valor_aplicado > 0
            )
            total_desc = float(instance.descuento or 0)

            # Si hay descuento de promoción registrado, ese es el que ganó
            if total_promo_bd > 0:
                representation['descuento_promocion'] = round(total_promo_bd, 2)
                representation['descuento_fidelizacion'] = 0
                representation['tipo_descuento_aplicado'] = 'promocion'
            elif total_desc > 0:
                representation['descuento_fidelizacion'] = round(total_desc, 2)
                representation['descuento_promocion'] = 0
                representation['tipo_descuento_aplicado'] = 'fidelizacion'

            representation['promociones_aplicadas'] = list(
                aplicaciones.filter(valor_aplicado__gt=0).values(
                    'promocion_id__titulo',
                    'valor_aplicado',
                    'descripcion_aplicacion'
                )
            )

        # Porcentaje del descuento de fidelización (solo si ese fue el ganador)
        if (
            representation['tipo_descuento_aplicado'] == 'fidelizacion'
            and instance.cliente_id.tiene_fidelizacion
        ):
            try:
                tarjeta = TarjetaFidelidad.objects.get(
                    cliente_id=instance.cliente_id, estado='Activa'
                )
                beneficio = BeneficioNivel.objects.filter(
                    nivel=tarjeta.nivel,
                    tipo='descuento_porcentaje',
                    aplica_auto_reserva=True,
                    activo=True
                ).first()

                if beneficio and beneficio.valor_descuento:
                    representation['porcentaje_descuento_aplicado'] = float(beneficio.valor_descuento)
            except TarjetaFidelidad.DoesNotExist:
                pass

        return representation

    def update(self, instance, validated_data):
        instance.estado = validated_data.get('estado', instance.estado)
        instance.requiere_accesibilidad = validated_data.get('requiere_accesibilidad', instance.requiere_accesibilidad)
        instance.viaja_con_mascotas = validated_data.get('viaja_con_mascotas', instance.viaja_con_mascotas)
        instance.notas_cliente = validated_data.get('notas_cliente', instance.notas_cliente)
        instance.fecha_modificacion = timezone.now()

        if instance.estado == 'Cancelada' and not instance.fecha_cancelacion:
            instance.fecha_cancelacion = timezone.now()

        instance.save()
        return instance


# ========================================
# MÓDULO DE PAGOS
# ========================================

class PagoSerializer(BaseSerializer):
    reserva_info = serializers.SerializerMethodField()

    class Meta(BaseSerializer.Meta):
        model = Pago
        fields = [
            'id', 'reserva_id', 'monto', 'fecha', 'estado',
            'referencia_externa', 'moneda', 'tipo_cambio',
            'reserva_info'
        ]

    def get_reserva_info(self, obj):
        return {
            'id': obj.reserva_id.id,
            'cliente': f"{obj.reserva_id.cliente_id.nombre} {obj.reserva_id.cliente_id.apellido}",
            'habitacion': obj.reserva_id.habitacion_id.numero
        }


class MetodoPagoSerializer(BaseSerializer):
    class Meta(BaseSerializer.Meta):
        model = MetodoPago
        fields = ['id', 'nombre', 'descripcion', 'activo', 'requiere_referencia', 'orden']


class DetallePagoSerializer(BaseSerializer):
    metodo_nombre = serializers.CharField(source='metodo_id.nombre', read_only=True)

    class Meta(BaseSerializer.Meta):
        model = DetallePago
        fields = ['id', 'pago_id', 'metodo_id', 'metodo_nombre', 'monto_parcial', 'referencia']


# ========================================
# MÓDULO DE FIDELIZACIÓN
# ========================================

class ConfigFidelidadSerializer(serializers.ModelSerializer):
    usuario_modificador_nombre = serializers.CharField(source='usuario_modificador_id.nombre', read_only=True)
    moneda_display = serializers.CharField(source='get_moneda_display', read_only=True)
    puntos_por_dolar = serializers.SerializerMethodField()
    ejemplo_acumulacion = serializers.SerializerMethodField()

    class Meta:
        model = ConfigFidelidad
        fields = [
            'id', 'porc_ganancia', 'valor_punto', 'puntos_por_dolar',
            'moneda', 'moneda_display',
            'dias_inactividad',
            'pts_plata', 'pts_oro', 'pts_platino',
            'fecha_modificacion',
            'usuario_modificador_id', 'usuario_modificador_nombre',
            'activa', 'ejemplo_acumulacion'
        ]
        read_only_fields = ['fecha_modificacion']

    def get_puntos_por_dolar(self, obj):
        if obj.valor_punto > 0:
            return round(1 / float(obj.valor_punto), 2)
        return 0

    def get_ejemplo_acumulacion(self, obj):
        return {
            'si_gastas_100': {
                'puntos_ganados': round(100 * float(obj.porc_ganancia) / 100, 2),
                'equivalente_dolares': round((100 * float(obj.porc_ganancia) / 100) * float(obj.valor_punto), 2)
            },
            'si_gastas_500': {
                'puntos_ganados': round(500 * float(obj.porc_ganancia) / 100, 2),
                'equivalente_dolares': round((500 * float(obj.porc_ganancia) / 100) * float(obj.valor_punto), 2)
            },
            'niveles': {
                'bronce': f'0 - {obj.pts_plata - 1} puntos de estatus',
                'plata': f'{obj.pts_plata} - {obj.pts_oro - 1} puntos de estatus',
                'oro': f'{obj.pts_oro} - {obj.pts_platino - 1} puntos de estatus',
                'platino': f'{obj.pts_platino}+ puntos de estatus'
            },
            'caducidad': f'Los puntos caducan después de {obj.dias_inactividad} días sin actividad',
            'como_mantener_activo': 'Cada vez que haces una reserva, tu contador de inactividad se reinicia a cero.'
        }

    def validate_porc_ganancia(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError("El porcentaje debe estar entre 0 y 100")
        return value

    def validate_valor_punto(self, value):
        if value <= 0:
            raise serializers.ValidationError("El valor del punto debe ser mayor a 0")
        return value


class BonoSerializer(serializers.ModelSerializer):
    config_nombre = serializers.SerializerMethodField()
    dias_vigencia = serializers.SerializerMethodField()
    esta_vigente = serializers.SerializerMethodField()

    class Meta:
        model = Bono
        fields = [
            'id', 'nombre', 'tipo', 'valor_puntos',
            'fecha_inicio', 'fecha_fin', 'estado',
            'config_id', 'config_nombre',
            'usos_maximos', 'usos_actuales',
            'dias_vigencia', 'esta_vigente'
        ]

    def get_config_nombre(self, obj):
        return f"Config #{obj.config_id.id} - {obj.config_id.porc_ganancia}%"

    def get_dias_vigencia(self, obj):
        return (obj.fecha_fin - obj.fecha_inicio).days

    def get_esta_vigente(self, obj):
        hoy = timezone.now().date()
        return obj.estado == 'Activo' and obj.fecha_inicio <= hoy <= obj.fecha_fin

    def validate(self, data):
        fecha_inicio = data.get('fecha_inicio')
        fecha_fin = data.get('fecha_fin')

        if fecha_inicio and fecha_fin:
            if fecha_fin <= fecha_inicio:
                raise serializers.ValidationError({
                    'fecha_fin': 'La fecha de fin debe ser posterior a la fecha de inicio'
                })

        return data

    def validate_valor_puntos(self, value):
        if value <= 0:
            raise serializers.ValidationError("El valor del bono debe ser mayor a 0")
        return value


class ReglaBeneficioSerializer(serializers.ModelSerializer):
    beneficio_nombre = serializers.CharField(source='beneficio_nivel_id.nombre', read_only=True)
    tipo_regla_display = serializers.CharField(source='get_tipo_regla_display', read_only=True)

    class Meta:
        model = ReglaBeneficio
        fields = [
            'id', 'beneficio_nivel_id', 'beneficio_nombre',
            'tipo_regla', 'tipo_regla_display', 'operador',
            'valor_minimo', 'valor_maximo', 'valor_texto',
            'activo', 'orden'
        ]


class BeneficioNivelSerializer(serializers.ModelSerializer):
    reglas = ReglaBeneficioSerializer(many=True, read_only=True)
    nivel_display = serializers.CharField(source='get_nivel_display', read_only=True)
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)

    class Meta:
        model = BeneficioNivel
        fields = [
            'id', 'nivel', 'nivel_display', 'tipo', 'tipo_display',
            'nombre', 'descripcion', 'valor_descuento',
            'aplica_auto_reserva', 'activo', 'orden', 'fecha_creacion',
            'reglas'
        ]

    def validate_valor_descuento(self, value):
        if value is not None:
            if value < 0 or value > 100:
                raise serializers.ValidationError("El valor del descuento debe estar entre 0 y 100")
        return value


class ClienteBasicoSerializer(serializers.ModelSerializer):
    edad = serializers.IntegerField(read_only=True)

    class Meta:
        model = Cliente
        fields = ['id', 'nombre', 'apellido', 'email', 'edad']


class TarjetaFidelidadSerializer(serializers.ModelSerializer):
    cliente = ClienteBasicoSerializer(source='cliente_id', read_only=True)
    config_info = serializers.SerializerMethodField()
    dias_como_miembro = serializers.SerializerMethodField()
    dias_sin_actividad = serializers.SerializerMethodField()

    class Meta:
        model = TarjetaFidelidad
        fields = [
            'id', 'cliente', 'saldo_puntos', 'puntos_estatus',
            'puntos_totales_ganados', 'puntos_totales_canjeados',
            'nivel', 'estado', 'fecha_registro', 'ultima_actividad',
            'anio_estatus', 'fecha_desactivacion',
            'config_info', 'dias_como_miembro', 'dias_sin_actividad'
        ]
        read_only_fields = ['fecha_registro', 'ultima_actividad', 'puntos_totales_ganados', 'puntos_totales_canjeados']

    def get_config_info(self, obj):
        return {
            'porc_ganancia': float(obj.config_id.porc_ganancia),
            'valor_punto': float(obj.config_id.valor_punto),
            'puntos_por_dolar': 1 / float(obj.config_id.valor_punto) if obj.config_id.valor_punto > 0 else 0,
            'dias_inactividad': obj.config_id.dias_inactividad,
            'moneda': obj.config_id.moneda,
            'moneda_display': obj.config_id.get_moneda_display(),
            'niveles': {
                'plata': obj.config_id.pts_plata,
                'oro': obj.config_id.pts_oro,
                'platino': obj.config_id.pts_platino
            }
        }

    def get_dias_como_miembro(self, obj):
        return (timezone.now().date() - obj.fecha_registro.date()).days

    def get_dias_sin_actividad(self, obj):
        return (timezone.now().date() - obj.ultima_actividad.date()).days


class AcumulacionPuntosSerializer(serializers.ModelSerializer):
    cliente_nombre = serializers.SerializerMethodField()
    dias_para_expirar = serializers.SerializerMethodField()
    expiro = serializers.SerializerMethodField()
    equivalente_dolares = serializers.SerializerMethodField()
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)

    class Meta:
        model = AcumulacionPuntos
        fields = [
            'id', 'puntos', 'descripcion', 'tipo', 'tipo_display',
            'fecha_asignacion', 'fecha_expiracion',
            'monto_base', 'porcentaje',
            'cliente_nombre', 'dias_para_expirar', 'expiro',
            'equivalente_dolares', 'usuario_responsable_id'
        ]

    def get_cliente_nombre(self, obj):
        return f"{obj.tarjeta_id.cliente_id.nombre} {obj.tarjeta_id.cliente_id.apellido}"

    def get_dias_para_expirar(self, obj):
        hoy = timezone.now().date()
        dias = (obj.fecha_expiracion - hoy).days
        return dias if dias > 0 else 0

    def get_expiro(self, obj):
        return obj.fecha_expiracion < timezone.now().date()

    def get_equivalente_dolares(self, obj):
        config = obj.tarjeta_id.config_id
        valor_dolares = float(obj.puntos) * float(config.valor_punto)
        return round(valor_dolares, 2)


class CanjeoSerializer(serializers.ModelSerializer):
    cliente_nombre = serializers.SerializerMethodField()
    habitacion_numero = serializers.CharField(source='habitacion_id.numero', read_only=True)
    equivalente_dolares = serializers.SerializerMethodField()
    dias_desde_canje = serializers.SerializerMethodField()
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)

    class Meta:
        model = Canjeo
        fields = [
            'id', 'tarjeta_id', 'reserva_id', 'habitacion_id',
            'puntos_usados', 'valor_dinero', 'tipo', 'tipo_display',
            'fecha', 'estado', 'fecha_cancelacion', 'usuario_responsable_id',
            'cliente_nombre', 'habitacion_numero',
            'equivalente_dolares', 'dias_desde_canje'
        ]

    def get_cliente_nombre(self, obj):
        try:
            return f"{obj.tarjeta_id.cliente_id.nombre} {obj.tarjeta_id.cliente_id.apellido}"
        except AttributeError:
            return "Cliente no identificado"

    def get_equivalente_dolares(self, obj):
        return float(obj.valor_dinero)

    def get_dias_desde_canje(self, obj):
        if not obj.fecha:
            return 0
        try:
            diff = (timezone.now() - obj.fecha).days
            return max(0, diff)
        except Exception:
            return 0


# ========================================
# MÓDULO DE PROMOCIONES INSTANTÁNEAS
# ========================================

class PromocionInstantaneaSerializer(serializers.ModelSerializer):
    habitacion_numero = serializers.CharField(source='habitacion_id.numero', read_only=True)
    categoria_nombre = serializers.CharField(source='categoria_id.nombre', read_only=True)
    usuario_creador_nombre = serializers.CharField(source='usuario_creador_id.nombre', read_only=True)
    tipo_beneficio_display = serializers.CharField(source='get_tipo_beneficio_display', read_only=True)
    ubicacion_web_display = serializers.CharField(source='get_ubicacion_web_display', read_only=True)
    esta_vigente = serializers.SerializerMethodField()
    usos_restantes = serializers.SerializerMethodField()

    class Meta:
        model = PromocionInstantanea
        fields = [
            'id', 'titulo', 'descripcion', 'imagen',
            'nivel_requerido', 'habitacion_id', 'habitacion_numero',
            'categoria_id', 'categoria_nombre',
            'tipo_beneficio', 'tipo_beneficio_display', 'valor_beneficio', 'descripcion_beneficio',
            'fecha_inicio', 'fecha_fin',
            'usos_maximos', 'usos_actuales', 'uso_por_cliente', 'usos_restantes',
            'mostrar_en_web', 'prioridad', 'ubicacion_web', 'ubicacion_web_display',
            'estado', 'fecha_creacion', 'usuario_creador_id', 'usuario_creador_nombre',
            'esta_vigente'
        ]

    def get_esta_vigente(self, obj):
        ahora = timezone.now()
        return (
            obj.estado == 'Activa' and
            obj.fecha_inicio <= ahora <= obj.fecha_fin and
            obj.usos_actuales < obj.usos_maximos
        )

    def get_usos_restantes(self, obj):
        return max(0, obj.usos_maximos - obj.usos_actuales)


class AplicacionPromocionSerializer(serializers.ModelSerializer):
    promocion_titulo = serializers.CharField(source='promocion_id.titulo', read_only=True)
    cliente_nombre = serializers.SerializerMethodField()
    reserva_info = serializers.SerializerMethodField()

    class Meta:
        model = AplicacionPromocion
        fields = [
            'id', 'promocion_id', 'promocion_titulo',
            'reserva_id', 'reserva_info',
            'cliente_id', 'cliente_nombre',
            'fecha_aplicacion', 'valor_aplicado', 'descripcion_aplicacion',
            'estado', 'fecha_cancelacion', 'motivo_cancelacion'
        ]

    def get_cliente_nombre(self, obj):
        return f"{obj.cliente_id.nombre} {obj.cliente_id.apellido}"

    def get_reserva_info(self, obj):
        return {
            'id': obj.reserva_id.id,
            'fecha_entrada': obj.reserva_id.fecha_entrada,
            'fecha_salida': obj.reserva_id.fecha_salida,
            'habitacion': obj.reserva_id.habitacion_id.numero
        }


# ========================================
# MÓDULO DE NOTIFICACIONES
# ========================================

class NotificacionSerializer(serializers.ModelSerializer):
    cliente_nombre = serializers.SerializerMethodField()
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    prioridad_display = serializers.CharField(source='get_prioridad_display', read_only=True)
    tiempo_transcurrido = serializers.SerializerMethodField()

    class Meta:
        model = Notificacion
        fields = [
            'id', 'cliente_id', 'cliente_nombre', 'nivel_destinatario',
            'tipo', 'tipo_display', 'titulo', 'mensaje', 'icono',
            'promocion_id', 'beneficio_id', 'reserva_id',
            'leida', 'fecha_creacion', 'fecha_lectura', 'fecha_envio_email',
            'prioridad', 'prioridad_display', 'expira_en',
            'accion_url', 'accion_texto',
            'usuario_creador_id', 'tiempo_transcurrido'
        ]

    def get_cliente_nombre(self, obj):
        if obj.cliente_id:
            return f"{obj.cliente_id.nombre} {obj.cliente_id.apellido}"
        return "Notificación Global"

    def get_tiempo_transcurrido(self, obj):
        ahora = timezone.now()
        diferencia = ahora - obj.fecha_creacion

        if diferencia.days > 0:
            return f"Hace {diferencia.days} día{'s' if diferencia.days > 1 else ''}"
        elif diferencia.seconds >= 3600:
            horas = diferencia.seconds // 3600
            return f"Hace {horas} hora{'s' if horas > 1 else ''}"
        elif diferencia.seconds >= 60:
            minutos = diferencia.seconds // 60
            return f"Hace {minutos} minuto{'s' if minutos > 1 else ''}"
        else:
            return "Hace unos segundos"


# ========================================
# MÓDULO DE REPORTERÍA
# ========================================

class ReporteSerializer(serializers.ModelSerializer):
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    formato_display = serializers.CharField(source='get_formato_display', read_only=True)
    usuario_nombre = serializers.CharField(source='usuario_id.nombre', read_only=True)
    tamanio_mb = serializers.SerializerMethodField()

    class Meta:
        model = Reporte
        fields = [
            'id', 'tipo', 'tipo_display', 'formato', 'formato_display',
            'fecha_generacion', 'fecha_inicio', 'fecha_fin',
            'usuario_id', 'usuario_nombre',
            'archivo', 'parametros', 'total_registros',
            'tiempo_seg', 'estado', 'mensaje_error',
            'tamanio_bytes', 'tamanio_mb'
        ]
        read_only_fields = ['fecha_generacion', 'tiempo_seg', 'tamanio_bytes']

    def get_tamanio_mb(self, obj):
        if obj.tamanio_bytes:
            return round(obj.tamanio_bytes / (1024 * 1024), 2)
        return 0