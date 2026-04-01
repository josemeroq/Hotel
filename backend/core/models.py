from django.db import models
from django.utils.translation import gettext_lazy as _
from django.core.validators import MinValueValidator
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager
from django.db.models import Q, F
from django.utils import timezone
from decimal import Decimal
from datetime import timedelta
import secrets


class AbstractBaseModel(models.Model):
    class Meta:
        abstract = True
        ordering = ['id']


class BaseEstadoModel(AbstractBaseModel):
    ESTADO_CHOICES = None

    class Meta(AbstractBaseModel.Meta):
        abstract = True
        
# ========================================
# MÓDULO DE AUTENTICACIÓN Y USUARIOS
# ========================================

class UsuarioManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('El usuario debe tener un correo electrónico.')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('rol', 'Administrador')
        extra_fields.setdefault('is_active', True)  # Superusuarios activos por defecto
        return self.create_user(email, password, **extra_fields)


class Usuario(AbstractBaseUser, PermissionsMixin):
    ROL_CHOICES = [
        ('Cliente', 'Cliente'),
        ('Recepcionista', 'Recepcionista'),
        ('Administrador', 'Administrador'),
    ]

    nombre = models.CharField(max_length=100)
    email = models.EmailField(unique=True)
    rol = models.CharField(max_length=50, choices=ROL_CHOICES, default='Cliente')
    fecha_registro = models.DateTimeField(auto_now_add=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=False)  # ✅ Por defecto False hasta verificar email

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['nombre', 'rol']

    objects = UsuarioManager()

    def __str__(self):
        return f"{self.email} ({self.rol})"

    class Meta:
        verbose_name = 'Usuario'
        verbose_name_plural = 'Usuarios'
        indexes = [
            models.Index(fields=['email']),
            models.Index(fields=['rol', 'is_active']),
        ]

# ========================================
# MÓDULO DE VERIFICACIÓN Y RECUPERACIÓN
# ========================================

class EmailVerification(models.Model):
    """Token de verificación de email"""
    usuario_id = models.ForeignKey(
        Usuario,
        on_delete=models.CASCADE,
        related_name='email_verifications'
    )
    token = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    verified = models.BooleanField(default=False)
    verified_at = models.DateTimeField(null=True, blank=True)
    
    def save(self, *args, **kwargs):
        if not self.token:
            self.token = secrets.token_urlsafe(32)
        if not self.expires_at:
            self.expires_at = timezone.now() + timedelta(hours=24)
        super().save(*args, **kwargs)
    
    def is_valid(self):
        """Verifica si el token es válido"""
        return (
            not self.verified and 
            timezone.now() <= self.expires_at
        )
    
    def __str__(self):
        return f"Verificación para {self.usuario_id.email}"
    
    class Meta:
        verbose_name = 'Verificación de Email'
        verbose_name_plural = 'Verificaciones de Email'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['token']),
            models.Index(fields=['usuario_id', 'verified']),
        ]


class PasswordResetToken(models.Model):
    """Token de recuperación de contraseña"""
    usuario_id = models.ForeignKey(
        Usuario,
        on_delete=models.CASCADE,
        related_name='password_resets'
    )
    token = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used = models.BooleanField(default=False)
    used_at = models.DateTimeField(null=True, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    
    def save(self, *args, **kwargs):
        if not self.token:
            self.token = secrets.token_urlsafe(32)
        if not self.expires_at:
            self.expires_at = timezone.now() + timedelta(hours=1)
        super().save(*args, **kwargs)
    
    def is_valid(self):
        """Verifica si el token es válido"""
        return (
            not self.used and 
            timezone.now() <= self.expires_at
        )
    
    def __str__(self):
        return f"Reset para {self.usuario_id.email}"
    
    class Meta:
        verbose_name = 'Token de Recuperación'
        verbose_name_plural = 'Tokens de Recuperación'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['token']),
            models.Index(fields=['usuario_id', 'used']),
        ]
# ========================================
# MÓDULO DE CLIENTES
# ========================================

class Cliente(AbstractBaseModel):
    GENERO_CHOICES = [
        ('Masculino', 'Masculino'),
        ('Femenino', 'Femenino'),
        ('Otro', 'Otro'),
        ('Prefiero no decir', 'Prefiero no decir'),
    ]

    nombre = models.CharField(max_length=100)
    apellido = models.CharField(max_length=100)
    email = models.EmailField(unique=True)
    genero = models.CharField(max_length=20, choices=GENERO_CHOICES)
    nacionalidad = models.CharField(max_length=50)
    fecha_nacimiento = models.DateField(
        verbose_name=_('Fecha de Nacimiento'),
        help_text=_('La edad se calcula automáticamente a partir de esta fecha')
    )
    telefono = models.CharField(max_length=20, verbose_name=_('Teléfono'))
    direccion = models.CharField(max_length=150)
    tiene_fidelizacion = models.BooleanField(default=False)
    cancela_fidelizacion = models.DateField(
        null=True,
        blank=True,
        verbose_name='Fecha de Cancelación de Fidelización',
        help_text='Fecha en la que el cliente canceló su membresía. Debe esperar 30 días para reactivar.'
    )
    usuario_id = models.OneToOneField(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='cliente_perfil'
    )
    fecha_registro = models.DateTimeField(auto_now_add=True)

    @property
    def edad(self):
        """Calcula la edad actual del cliente"""
        hoy = timezone.now().date()
        edad = hoy.year - self.fecha_nacimiento.year
        if hoy.month < self.fecha_nacimiento.month or (
            hoy.month == self.fecha_nacimiento.month and hoy.day < self.fecha_nacimiento.day
        ):
            edad -= 1
        return edad

    def __str__(self):
        return f"{self.nombre} {self.apellido}"

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Cliente'
        verbose_name_plural = 'Clientes'
        indexes = [
            models.Index(fields=['email']),
            models.Index(fields=['tiene_fidelizacion', 'cancela_fidelizacion']),
            models.Index(fields=['fecha_nacimiento']),
        ]
# ========================================
# MÓDULO DE HABITACIONES
# ========================================

class CategoriaHabitacion(AbstractBaseModel):
    nombre = models.CharField(max_length=50, unique=True)
    descripcion = models.CharField(max_length=500)
    capacidad = models.IntegerField(
        validators=[MinValueValidator(1)],
        verbose_name=_('Capacidad de Personas')
    )
    puntos_noche = models.IntegerField(
        validators=[MinValueValidator(0)],
        verbose_name=_('Puntos para Canjear 1 Noche')
    )
    imagen = models.ImageField(
        upload_to='categorias/',
        null=True,
        blank=True,
        help_text="Imagen representativa de la categoría."
    )
    activo = models.BooleanField(default=True)
    orden = models.IntegerField(
        default=0,
        verbose_name=_('Orden de Visualización'),
        help_text=_('Para ordenar en frontend (Standard=1, Deluxe=2, etc.)')
    )

    def get_imagen_url(self):
        return self.imagen.url if self.imagen else None

    def __str__(self):
        return self.nombre

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Categoría de Habitación'
        verbose_name_plural = 'Categorías de Habitación'
        indexes = [
            models.Index(fields=['activo', 'orden']),
        ]


class Habitacion(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Disponible', 'Disponible'),
        ('Ocupada', 'Ocupada'),
        ('Limpieza', 'Limpieza'),
        ('Mantenimiento', 'Mantenimiento'),
    ]

    numero = models.CharField(max_length=10, unique=True)
    categoria_id = models.ForeignKey(
        CategoriaHabitacion, 
        on_delete=models.PROTECT,
        related_name='habitaciones'
    )
    precio_noche = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Precio Base por Noche')
    )
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Disponible')
    
    # Características físicas
    permite_mascotas = models.BooleanField(default=False)
    solo_no_fumadores = models.BooleanField(default=True)
    accesible = models.BooleanField(
        default=False,
        verbose_name=_('Adaptada para Discapacitados')
    )
    
    # Auditoría
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_ultima_modificacion = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"Habitación {self.numero} ({self.categoria_id.nombre})"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Habitación'
        verbose_name_plural = 'Habitaciones'
        indexes = [
            models.Index(fields=['numero']),
            models.Index(fields=['estado', 'permite_mascotas']),
            models.Index(fields=['estado', 'accesible']),
            models.Index(fields=['categoria_id']),
        ]

# ========================================
# MÓDULO DE RESERVAS
# ========================================

class Reserva(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Pendiente', 'Pendiente'),
        ('Confirmada', 'Confirmada'),
        ('Cancelada', 'Cancelada'),
        ('Check-in', 'Check-in'),
        ('Check-out', 'Check-out'),
    ]

    cliente_id = models.ForeignKey(Cliente, on_delete=models.PROTECT, related_name='reservas')
    habitacion_id = models.ForeignKey(Habitacion, on_delete=models.PROTECT, related_name='reservas')
    usuario_creador_id = models.ForeignKey(
        Usuario, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        verbose_name=_('Usuario que Creó la Reserva')
    )
    
    # Fechas
    fecha_entrada = models.DateField()
    fecha_salida = models.DateField()
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_modificacion = models.DateTimeField(null=True, blank=True)
    fecha_cancelacion = models.DateTimeField(null=True, blank=True)
    
    # Costos
    costo_habitacion = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Costo Solo Habitación')
    )
    descuento = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        default=0,
        verbose_name=_('Descuento Aplicado')
    )
    costo_total = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Total a Pagar')
    )
    
    # Huéspedes
    num_adultos = models.IntegerField(default=1, validators=[MinValueValidator(1)])
    num_ninos = models.IntegerField(default=0, validators=[MinValueValidator(0)])
    
    # Preferencias del cliente
    viaja_con_mascotas = models.BooleanField(default=False)
    requiere_accesibilidad = models.BooleanField(default=False)
    notas_cliente = models.TextField(
        null=True, 
        blank=True,
        verbose_name=_('Solicitudes Especiales')
    )
    
    # Estado
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Pendiente')
    
    # Check-in/out
    fecha_checkin_real = models.DateTimeField(
        null=True, 
        blank=True,
        verbose_name=_('Hora Real de Check-in')
    )
    fecha_checkout_real = models.DateTimeField(
        null=True, 
        blank=True,
        verbose_name=_('Hora Real de Check-out')
    )

    def __str__(self):
        return f"Reserva {self.id} - {self.cliente_id.nombre}"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Reserva'
        verbose_name_plural = 'Reservas'
        constraints = [
            models.CheckConstraint(
                check=Q(fecha_salida__gt=F('fecha_entrada')),
                name='fecha_salida_posterior'
            )
        ]
        indexes = [
            models.Index(fields=['cliente_id', 'fecha_entrada']),
            models.Index(fields=['habitacion_id', 'fecha_entrada']),
            models.Index(fields=['estado']),
            models.Index(fields=['fecha_creacion']),
            models.Index(fields=['fecha_entrada', 'fecha_salida']),
        ]
# ========================================
# MÓDULO DE PAGOS
# ========================================

class Pago(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Pagado', 'Pagado'),
        ('Pendiente', 'Pendiente'),
        ('Rechazado', 'Rechazado'),
        ('Reembolsado', 'Reembolsado'),
    ]

    reserva_id = models.ForeignKey(Reserva, on_delete=models.CASCADE, related_name='pagos')
    monto = models.DecimalField(max_digits=10, decimal_places=2)
    fecha = models.DateTimeField(auto_now_add=True)
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Pendiente')
    
    # Información adicional
    referencia_externa = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        verbose_name=_('ID de Transacción Externa'),
        help_text=_('ID de pasarela de pago (Stripe, PayPal, etc.)')
    )
    moneda = models.CharField(max_length=3, default='USD')
    tipo_cambio = models.DecimalField(
        max_digits=10, 
        decimal_places=4, 
        default=1,
        verbose_name=_('Tipo de Cambio')
    )

    def __str__(self):
        return f"Pago {self.id} - Reserva {self.reserva_id.id}"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Pago'
        verbose_name_plural = 'Pagos'
        indexes = [
            models.Index(fields=['reserva_id']),
            models.Index(fields=['fecha']),
            models.Index(fields=['estado']),
            models.Index(fields=['referencia_externa']),
        ]

class MetodoPago(AbstractBaseModel):
    nombre = models.CharField(max_length=50, unique=True)
    descripcion = models.CharField(max_length=150)
    activo = models.BooleanField(default=True)
    requiere_referencia = models.BooleanField(
        default=False,
        verbose_name=_('Requiere Número de Transacción')
    )
    orden = models.IntegerField(
        default=0,
        verbose_name=_('Orden de Visualización')
    )

    def __str__(self):
        return self.nombre

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Método de Pago'
        verbose_name_plural = 'Métodos de Pago'
        indexes = [
            models.Index(fields=['activo', 'orden']),
        ]

class DetallePago(AbstractBaseModel):
    pago_id = models.ForeignKey(Pago, on_delete=models.CASCADE, related_name='detalles')
    metodo_id = models.ForeignKey(MetodoPago, on_delete=models.CASCADE)
    monto_parcial = models.DecimalField(max_digits=10, decimal_places=2)
    referencia = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        verbose_name=_('Número de Autorización/Cheque')
    )

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Detalle de Pago'
        verbose_name_plural = 'Detalles de Pago'
        unique_together = ('pago_id', 'metodo_id')

# ========================================
# MÓDULO DE FIDELIZACIÓN
# ========================================

class ConfigFidelidad(AbstractBaseModel):
    MONEDA_CHOICES = [
        ('USD', 'Dólar Americano ($)'),
        ('EUR', 'Euro (€)'),
        ('GBP', 'Libra Esterlina (£)'),
    ]

    porc_ganancia = models.DecimalField(
        max_digits=5, 
        decimal_places=2,
        validators=[MinValueValidator(0)],
        verbose_name=_('Porcentaje de Ganancia de Puntos (%)'),
        help_text=_('Ejemplo: 5% significa que por cada $100 gastados, se ganan 5 puntos')
    )
    
    valor_punto = models.DecimalField(
        max_digits=8, 
        decimal_places=4,
        validators=[MinValueValidator(0)],
        verbose_name=_('Valor en Dólares por Punto'),
        help_text=_('Ejemplo: 0.01 significa que 100 puntos = $1 USD')
    )
    
    moneda = models.CharField(
        max_length=3, 
        choices=MONEDA_CHOICES, 
        default='USD', 
        verbose_name=_('Moneda Base')
    )
    
    dias_inactividad = models.IntegerField(
        default=365,
        validators=[MinValueValidator(30)],
        verbose_name=_('Días de Inactividad para Caducidad'),
        help_text=_('Días sin actividad antes de que los puntos caduquen')
    )
    
    pts_plata = models.IntegerField(
        default=5000, 
        validators=[MinValueValidator(1)], 
        verbose_name=_('Puntos para Nivel Plata')
    )
    pts_oro = models.IntegerField(
        default=25000, 
        validators=[MinValueValidator(1)], 
        verbose_name=_('Puntos para Nivel Oro')
    )
    pts_platino = models.IntegerField(
        default=50000, 
        validators=[MinValueValidator(1)], 
        verbose_name=_('Puntos para Nivel Platino')
    )
    
    fecha_modificacion = models.DateTimeField(auto_now=True)
    usuario_modificador_id = models.ForeignKey(
        Usuario, 
        on_delete=models.PROTECT, 
        verbose_name=_('Usuario de Modificación')
    )
    activa = models.BooleanField(
        default=True,
        verbose_name=_('Configuración Activa')
    )

    def __str__(self):
        return f"Config Fidelidad: {self.porc_ganancia}% | 1 pto = ${self.valor_punto}"

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Configuración de Fidelidad'
        verbose_name_plural = 'Configuraciones de Fidelidad'
        indexes = [
            models.Index(fields=['activa', 'fecha_modificacion']),
        ]


class Bono(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Activo', 'Activo'),
        ('Inactivo', 'Inactivo'),
        ('Expirado', 'Expirado'),
    ]

    nombre = models.CharField(max_length=100)
    tipo = models.CharField(
        max_length=50,
        verbose_name=_('Tipo de Bono'),
        help_text=_('Bienvenida | Cumpleaños | Promocional')
    )
    valor_puntos = models.DecimalField(max_digits=10, decimal_places=2)
    fecha_inicio = models.DateField()
    fecha_fin = models.DateField()
    config_id = models.ForeignKey(ConfigFidelidad, on_delete=models.CASCADE, related_name='bonos')
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Activo')
    usos_maximos = models.IntegerField(
        null=True,
        blank=True,
        verbose_name=_('Límite de Usos'),
        help_text=_('null = ilimitado')
    )
    usos_actuales = models.IntegerField(default=0)

    def __str__(self):
        return self.nombre

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Bono'
        verbose_name_plural = 'Bonos'
        indexes = [
            models.Index(fields=['fecha_inicio', 'fecha_fin']),
            models.Index(fields=['estado']),
            models.Index(fields=['estado', 'fecha_fin']),
        ]


class BeneficioNivel(AbstractBaseModel):
    TIPO_BENEFICIO = [
        ('descuento_porcentaje', 'Descuento Porcentaje'),
        ('descuento_fijo', 'Descuento Fijo'),
        ('upgrade', 'Upgrade de Habitación'),
        ('puntos_extra', 'Puntos Extra por Reserva'),
        ('amenidad', 'Amenidad (Desayuno, Spa, etc.)'),
        ('info', 'Beneficio Informativo')
    ]
    
    NIVEL_CHOICES = [
        ('Bronce', 'Bronce'),
        ('Plata', 'Plata'),
        ('Oro', 'Oro'),
        ('Platino', 'Platino')
    ]
    
    nivel = models.CharField(max_length=20, choices=NIVEL_CHOICES)
    tipo = models.CharField(max_length=30, choices=TIPO_BENEFICIO)
    nombre = models.CharField(max_length=200, verbose_name=_('Nombre del Beneficio'))
    descripcion = models.TextField(blank=True, verbose_name=_('Descripción Detallada'))
    
    valor_descuento = models.DecimalField(
        max_digits=5, 
        decimal_places=2, 
        null=True, 
        blank=True,
        validators=[MinValueValidator(0)],
        help_text=_("Porcentaje (ej: 10.00 para 10%) o monto fijo")
    )
    
    aplica_auto_reserva = models.BooleanField(
        default=False,
        verbose_name=_('Se aplica automáticamente en reservas')
    )
    
    activo = models.BooleanField(default=True, verbose_name=_('Activo'))
    orden = models.IntegerField(default=0, verbose_name=_('Orden de visualización'))
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.nivel} - {self.nombre}"
    
    class Meta(AbstractBaseModel.Meta):
        ordering = ['nivel', 'orden']
        verbose_name = 'Beneficio por Nivel'
        verbose_name_plural = 'Beneficios por Nivel'
        indexes = [
            models.Index(fields=['nivel', 'orden']),
            models.Index(fields=['nivel', 'activo']),
        ]


class ReglaBeneficio(AbstractBaseModel):
    """Condiciones para activar beneficios"""
    
    TIPO_REGLA_CHOICES = [
        ('num_habitaciones', 'Número de Habitaciones'),
        ('num_noches', 'Número de Noches'),
        ('anticipacion_dias', 'Anticipación en Días'),
        ('monto_minimo', 'Monto Mínimo'),
        ('categoria_habitacion', 'Categoría de Habitación'),
        ('dia_semana', 'Día de la Semana'),
    ]
    
    OPERADOR_CHOICES = [
        ('>=', 'Mayor o Igual'),
        ('>', 'Mayor'),
        ('=', 'Igual'),
        ('<', 'Menor'),
        ('<=', 'Menor o Igual'),
        ('BETWEEN', 'Entre'),
        ('IN', 'En Lista'),
    ]
    
    beneficio_nivel_id = models.ForeignKey(
        BeneficioNivel, 
        on_delete=models.CASCADE,
        related_name='reglas'
    )
    
    tipo_regla = models.CharField(max_length=50, choices=TIPO_REGLA_CHOICES)
    operador = models.CharField(max_length=10, choices=OPERADOR_CHOICES)
    valor_minimo = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        null=True, 
        blank=True
    )
    valor_maximo = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        null=True, 
        blank=True
    )
    valor_texto = models.CharField(
        max_length=200,
        null=True,
        blank=True,
        help_text=_('Para IN o valores categóricos (ej: "Suite,Deluxe")')
    )
    
    activo = models.BooleanField(default=True)
    orden = models.IntegerField(default=0)
    
    def __str__(self):
        return f"{self.beneficio_nivel_id.nombre} - {self.get_tipo_regla_display()}"
    
    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Regla de Beneficio'
        verbose_name_plural = 'Reglas de Beneficios'
        indexes = [
            models.Index(fields=['beneficio_nivel_id']),
            models.Index(fields=['beneficio_nivel_id', 'activo']),
            models.Index(fields=['tipo_regla', 'activo']),
        ]


class TarjetaFidelidad(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Activa', 'Activa'),
        ('Desactivada', 'Desactivada'),
    ]

    cliente_id = models.OneToOneField(
        Cliente, 
        on_delete=models.CASCADE,
        related_name='tarjeta_fidelidad'
    )
    config_id = models.ForeignKey(ConfigFidelidad, on_delete=models.PROTECT)
    
    # Puntos
    saldo_puntos = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Puntos Disponibles')
    )
    puntos_estatus = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        default=0,
        verbose_name=_('Puntos Históricos para Nivel')
    )
    puntos_totales_ganados = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        default=0,
        verbose_name=_('Total Histórico de Puntos Ganados (Lifetime)')
    )
    puntos_totales_canjeados = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        default=0,
        verbose_name=_('Total Histórico de Puntos Usados')
    )
    
    # Nivel y período
    nivel = models.CharField(max_length=20, default='Bronce')
    anio_estatus = models.IntegerField(
        default=timezone.now().year,
        verbose_name=_('Año del Período Actual')
    )
    
    # Fechas
    fecha_registro = models.DateTimeField(auto_now_add=True)
    fecha_desactivacion = models.DateTimeField(null=True, blank=True)
    ultima_actividad = models.DateTimeField(auto_now=True)
    
    # Estado
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Activa')

    def __str__(self):
        return f"Tarjeta {self.id} - {self.cliente_id} - {self.saldo_puntos} pts"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Tarjeta de Fidelidad'
        verbose_name_plural = 'Tarjetas de Fidelidad'
        indexes = [
            models.Index(fields=['cliente_id']),
            models.Index(fields=['nivel']),
            models.Index(fields=['estado', 'ultima_actividad']),
        ]


class AcumulacionPuntos(AbstractBaseModel):
    TIPO_CHOICES = [
        ('ganancia', 'Ganancia'),
        ('canje', 'Canje'),
        ('caducidad', 'Caducidad'),
        ('bono', 'Bono'),
        ('ajuste', 'Ajuste Manual'),
    ]
    
    tarjeta_id = models.ForeignKey(
        TarjetaFidelidad, 
        on_delete=models.CASCADE,
        related_name='acumulaciones'
    )
    reserva_id = models.ForeignKey(
        Reserva, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True
    )
    puntos = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Puntos'),
        help_text=_('Positivo = ganancia, Negativo = canje/caducidad')
    )
    monto_base = models.DecimalField(max_digits=10, decimal_places=2)
    porcentaje = models.DecimalField(max_digits=5, decimal_places=2)
    fecha_asignacion = models.DateTimeField(auto_now_add=True)
    fecha_expiracion = models.DateField()
    tipo = models.CharField(max_length=50, choices=TIPO_CHOICES)
    descripcion = models.CharField(max_length=200)
    usuario_responsable_id = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name=_('Usuario Responsable del Ajuste')
    )

    def __str__(self):
        return f"Puntos {self.puntos} - {self.descripcion}"

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Acumulación de Puntos'
        verbose_name_plural = 'Acumulaciones de Puntos'
        indexes = [
            models.Index(fields=['tarjeta_id']),
            models.Index(fields=['fecha_expiracion']),
            models.Index(fields=['tarjeta_id', 'tipo']),
            models.Index(fields=['fecha_asignacion']),
        ]


class Canjeo(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Canjeado', 'Canjeado'),
        ('Pendiente', 'Pendiente'),
        ('Cancelado', 'Cancelado'),
    ]
    
    TIPO_CHOICES = [
        ('descuento', 'Descuento'),
        ('upgrade', 'Upgrade'),
        ('noches_gratis', 'Noches Gratis'),
    ]

    tarjeta_id = models.ForeignKey(
        TarjetaFidelidad, 
        on_delete=models.CASCADE,
        related_name='canjeos'
    )
    reserva_id = models.ForeignKey(Reserva, on_delete=models.CASCADE, related_name='canjeos')
    habitacion_id = models.ForeignKey(
        Habitacion, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True
    )
    puntos_usados = models.DecimalField(max_digits=10, decimal_places=2)
    valor_dinero = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Equivalente en Dinero del Canje')
    )
    tipo = models.CharField(max_length=50, choices=TIPO_CHOICES)
    fecha = models.DateTimeField(auto_now_add=True)
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Pendiente')
    fecha_cancelacion = models.DateTimeField(null=True, blank=True)
    usuario_responsable_id = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name=_('Usuario que Procesó el Canje')
    )

    def __str__(self):
        return f"Canjeo {self.id} - {self.puntos_usados} pts"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Canjeo'
        verbose_name_plural = 'Canjeos'
        indexes = [
            models.Index(fields=['tarjeta_id']),
            models.Index(fields=['fecha']),
            models.Index(fields=['estado']),
            models.Index(fields=['reserva_id']),
        ]
# ========================================
# MÓDULO DE PROMOCIONES INSTANTÁNEAS
# ========================================

class PromocionInstantanea(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Activa', 'Activa'),
        ('Pausada', 'Pausada'),
        ('Agotada', 'Agotada'),
        ('Expirada', 'Expirada'),
    ]
    
    TIPO_BENEFICIO_CHOICES = [
        ('descuento_porcentaje', 'Descuento Porcentaje'),
        ('descuento_fijo', 'Descuento Fijo'),
        ('upgrade', 'Upgrade'),
        ('amenidad', 'Amenidad'),
        ('puntos_extra', 'Puntos Extra'),
    ]
    
    UBICACION_WEB_CHOICES = [
        ('banner_principal', 'Banner Principal'),
        ('popup', 'Popup'),
        ('sidebar', 'Barra Lateral'),
        ('listado_habitaciones', 'Listado de Habitaciones'),
    ]
    
    # Información básica
    titulo = models.CharField(max_length=200)
    descripcion = models.TextField()
    imagen = models.ImageField(upload_to='promociones/', null=True, blank=True)
    
    # Alcance y filtros
    nivel_requerido = models.CharField(
        max_length=20,
        null=True,
        blank=True,
        choices=BeneficioNivel.NIVEL_CHOICES,
        help_text=_('null = todos los niveles')
    )
    habitacion_id = models.ForeignKey(
        Habitacion,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='promociones'
    )
    categoria_id = models.ForeignKey(
        CategoriaHabitacion,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='promociones'
    )
    
    # Tipo de beneficio
    tipo_beneficio = models.CharField(max_length=50, choices=TIPO_BENEFICIO_CHOICES)
    valor_beneficio = models.DecimalField(max_digits=10, decimal_places=2)
    descripcion_beneficio = models.CharField(
        max_length=200,
        null=True,
        blank=True,
        help_text=_('Ej: "Desayuno buffet gratis", "Upgrade a Suite"')
    )
    
    # Vigencia
    fecha_inicio = models.DateTimeField()
    fecha_fin = models.DateTimeField()
    
    # Límites
    usos_maximos = models.IntegerField(
        verbose_name=_('Máximo de Clientes'),
        help_text=_('Ej: 1=solo el primero, 5=primeros 5')
    )
    usos_actuales = models.IntegerField(default=0)
    uso_por_cliente = models.IntegerField(
        default=1,
        verbose_name=_('Usos por Cliente'),
        help_text=_('Veces que UN cliente puede usar esta promo')
    )
    
    # Visibilidad web
    mostrar_en_web = models.BooleanField(default=True)
    prioridad = models.IntegerField(
        default=0,
        verbose_name=_('Prioridad de Visualización'),
        help_text=_('Mayor número = se muestra primero')
    )
    ubicacion_web = models.CharField(
        max_length=50,
        choices=UBICACION_WEB_CHOICES,
        default='banner_principal'
    )
    
    # Estado y auditoría
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Activa')
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    usuario_creador_id = models.ForeignKey(Usuario, on_delete=models.PROTECT)

    def __str__(self):
        return f"{self.titulo} ({self.estado})"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Promoción Instantánea'
        verbose_name_plural = 'Promociones Instantáneas'
        indexes = [
            models.Index(fields=['estado', 'prioridad']),
            models.Index(fields=['fecha_inicio', 'fecha_fin']),
            models.Index(fields=['mostrar_en_web', 'estado']),
            models.Index(fields=['habitacion_id']),
            models.Index(fields=['categoria_id']),
            models.Index(fields=['nivel_requerido']),
        ]


class AplicacionPromocion(BaseEstadoModel):
    ESTADO_CHOICES = [
        ('Aplicado', 'Aplicado'),
        ('Cancelado', 'Cancelado'),
        ('Revertido', 'Revertido'),
    ]
    
    promocion_id = models.ForeignKey(
        PromocionInstantanea,
        on_delete=models.CASCADE,
        related_name='aplicaciones'
    )
    reserva_id = models.ForeignKey(Reserva, on_delete=models.CASCADE, related_name='promociones_aplicadas')
    cliente_id = models.ForeignKey(Cliente, on_delete=models.CASCADE, related_name='promociones_usadas')
    
    # Valores aplicados
    fecha_aplicacion = models.DateTimeField(auto_now_add=True)
    valor_aplicado = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        verbose_name=_('Monto Real de Descuento o Valor del Beneficio')
    )
    descripcion_aplicacion = models.CharField(max_length=300, null=True, blank=True)
    
    # Estado
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='Aplicado')
    fecha_cancelacion = models.DateTimeField(null=True, blank=True)
    motivo_cancelacion = models.CharField(max_length=200, null=True, blank=True)

    def __str__(self):
        return f"Aplicación {self.id} - {self.promocion_id.titulo}"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Aplicación de Promoción'
        verbose_name_plural = 'Aplicaciones de Promociones'
        indexes = [
            models.Index(fields=['promocion_id']),
            models.Index(fields=['reserva_id']),
            models.Index(fields=['cliente_id']),
            models.Index(fields=['promocion_id', 'cliente_id']),
            models.Index(fields=['fecha_aplicacion']),
            models.Index(fields=['estado']),
        ]
# ========================================
# MÓDULO DE NOTIFICACIONES
# ========================================

class Notificacion(AbstractBaseModel):
    TIPO_CHOICES = [
        ('promocion', 'Promoción'),
        ('beneficio_ganado', 'Beneficio Ganado'),
        ('puntos_por_expirar', 'Puntos por Expirar'),
        ('nivel_upgrade', 'Upgrade de Nivel'),
        ('reserva_confirmada', 'Reserva Confirmada'),
        ('pago_recibido', 'Pago Recibido'),
        ('alerta', 'Alerta'),
    ]
    
    PRIORIDAD_CHOICES = [
        ('Alta', 'Alta'),
        ('Normal', 'Normal'),
        ('Baja', 'Baja'),
    ]
    
    # Destinatario
    cliente_id = models.ForeignKey(
        Cliente,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notificaciones',
        help_text=_('null = notificación global para todos')
    )
    nivel_destinatario = models.CharField(
        max_length=20,
        null=True,
        blank=True,
        choices=BeneficioNivel.NIVEL_CHOICES,
        help_text=_('Si es global, filtrar por nivel')
    )
    
    # Contenido
    tipo = models.CharField(max_length=50, choices=TIPO_CHOICES)
    titulo = models.CharField(max_length=200)
    mensaje = models.TextField()
    icono = models.CharField(
        max_length=50,
        null=True,
        blank=True,
        help_text=_('Emoji o clase de ícono: 🎁 | 🎉 | ⚠️ | ✅')
    )
    
    # Origen/Relación
    promocion_id = models.ForeignKey(
        PromocionInstantanea,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notificaciones'
    )
    beneficio_id = models.ForeignKey(
        BeneficioNivel,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notificaciones'
    )
    reserva_id = models.ForeignKey(
        Reserva,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notificaciones'
    )
    
    # Estado de lectura
    leida = models.BooleanField(default=False)
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_lectura = models.DateTimeField(null=True, blank=True)
    fecha_envio_email = models.DateTimeField(null=True, blank=True)
    
    # Prioridad y visibilidad
    prioridad = models.CharField(max_length=20, choices=PRIORIDAD_CHOICES, default='Normal')
    expira_en = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name=_('Dejar de mostrar después de esta fecha/hora')
    )
    accion_url = models.CharField(
        max_length=300,
        null=True,
        blank=True,
        help_text=_('URL a donde redirigir al hacer clic')
    )
    accion_texto = models.CharField(
        max_length=100,
        null=True,
        blank=True,
        help_text=_('Texto del botón de acción')
    )
    
    # Auditoría
    usuario_creador_id = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        verbose_name=_('Usuario que Creó la Notificación')
    )

    def __str__(self):
        return f"{self.titulo} - {self.tipo}"

    class Meta(AbstractBaseModel.Meta):
        verbose_name = 'Notificación'
        verbose_name_plural = 'Notificaciones'
        ordering = ['-fecha_creacion']
        indexes = [
            models.Index(fields=['cliente_id', 'leida']),
            models.Index(fields=['cliente_id', 'fecha_creacion']),
            models.Index(fields=['fecha_creacion']),
            models.Index(fields=['tipo', 'prioridad']),
            models.Index(fields=['leida', 'expira_en']),
            models.Index(fields=['nivel_destinatario']),
        ]

# ========================================
# MÓDULO DE REPORTERÍA
# ========================================

class Reporte(BaseEstadoModel):
    TIPO_REPORTE_CHOICES = [
        # Reportes de Reservas
        ('reservas_diarias', 'Reservas Diarias'),
        ('reservas_mensuales', 'Reservas Mensuales'),
        ('reservas_estado', 'Reservas por Estado'),
        ('reservas_habitacion', 'Reservas por Habitación'),
        ('ingresos_reservas', 'Ingresos por Reservas'),
        ('ocupacion_habitaciones', 'Ocupación de Habitaciones'),
        ('cancelaciones', 'Análisis de Cancelaciones'),
        
        # Reportes de Fidelización
        ('miembros_activos', 'Miembros Activos del Programa'),
        ('distribucion_puntos', 'Distribución de Puntos'),
        ('distribucion_niveles', 'Distribución por Niveles'),
        ('canjes_realizados', 'Canjes Realizados'),
        ('actividad_miembros', 'Actividad de Miembros'),
        ('puntos_por_caducar', 'Puntos Próximos a Caducar'),
        ('rendimiento_programa', 'Rendimiento del Programa'),
        
        # Reportes Financieros
        ('ingresos_totales', 'Ingresos Totales'),
        ('pagos_pendientes', 'Pagos Pendientes'),
        ('metodos_pago', 'Análisis de Métodos de Pago'),
    ]
    
    FORMATO_CHOICES = [
        ('pdf', 'PDF'),
        ('excel', 'Excel'),
        ('json', 'JSON'),
    ]
    
    ESTADO_CHOICES = [
        ('Generado', 'Generado'),
        ('En Proceso', 'En Proceso'),
        ('Error', 'Error'),
    ]
    
    tipo = models.CharField(max_length=50, choices=TIPO_REPORTE_CHOICES)
    formato = models.CharField(max_length=10, choices=FORMATO_CHOICES)
    fecha_generacion = models.DateTimeField(auto_now_add=True)
    fecha_inicio = models.DateField(null=True, blank=True)
    fecha_fin = models.DateField(null=True, blank=True)
    usuario_id = models.ForeignKey(
        Usuario,
        on_delete=models.SET_NULL,
        null=True,
        related_name='reportes_generados'
    )
    archivo = models.FileField(upload_to='reportes/%Y/%m/', null=True, blank=True)
    parametros = models.JSONField(default=dict, blank=True)
    total_registros = models.IntegerField(default=0)
    tiempo_seg = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        null=True,
        blank=True,
        verbose_name=_('Tiempo de Generación (segundos)')
    )
    estado = models.CharField(max_length=20, choices=ESTADO_CHOICES, default='En Proceso')
    mensaje_error = models.TextField(blank=True)
    tamanio_bytes = models.IntegerField(
        null=True,
        blank=True,
        verbose_name=_('Tamaño del Archivo Generado')
    )

    def __str__(self):
        return f"{self.get_tipo_display()} - {self.formato.upper()} - {self.fecha_generacion.strftime('%Y-%m-%d %H:%M')}"

    class Meta(BaseEstadoModel.Meta):
        verbose_name = 'Reporte'
        verbose_name_plural = 'Reportes'
        ordering = ['-fecha_generacion']
        indexes = [
            models.Index(fields=['-fecha_generacion']),
            models.Index(fields=['tipo', 'formato']),
            models.Index(fields=['usuario_id', '-fecha_generacion']),
            models.Index(fields=['estado']),
        ]