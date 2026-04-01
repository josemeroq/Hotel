from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
from django.db.models import F

from .models import (
    Cliente, TarjetaFidelidad, ConfigFidelidad,
    Bono, AcumulacionPuntos, Pago, Canjeo,
    Notificacion, Reserva, PromocionInstantanea,
    BeneficioNivel, ReglaBeneficio
)


# =====================================================================================
# SEÑAL: Crear Tarjeta de Fidelidad cuando se activa Fidelización
# =====================================================================================

@receiver(post_save, sender=Cliente)
def gestionar_fidelizacion_cliente(sender, instance, created, **kwargs):
    """
    Crear tarjeta de fidelidad automáticamente cuando un cliente activa el programa.
    🔔 Crea notificación de bienvenida.
    """
    if not instance.tiene_fidelizacion:
        return

    if TarjetaFidelidad.objects.filter(cliente_id=instance).exists():
        return

    config = ConfigFidelidad.objects.filter(activa=True).first()
    if not config:
        config = ConfigFidelidad.objects.first()

    if not config:
        print("⚠️ No hay configuración de fidelidad disponible")
        return

    bono_bienvenida = Bono.objects.filter(
        tipo='Bienvenida',
        estado='Activo',
        fecha_inicio__lte=timezone.now().date(),
        fecha_fin__gte=timezone.now().date()
    ).first()

    puntos_iniciales = Decimal('0.00')
    if bono_bienvenida:
        puntos_iniciales = bono_bienvenida.valor_puntos

    tarjeta = TarjetaFidelidad.objects.create(
        cliente_id=instance,
        config_id=config,
        saldo_puntos=puntos_iniciales,
        puntos_estatus=puntos_iniciales,
        puntos_totales_ganados=puntos_iniciales,
        puntos_totales_canjeados=Decimal('0.00'),
        nivel='Bronce',
        estado='Activa',
        ultima_actividad=timezone.now(),
        anio_estatus=timezone.now().year
    )

    if puntos_iniciales > 0:
        AcumulacionPuntos.objects.create(
            tarjeta_id=tarjeta,
            puntos=puntos_iniciales,
            tipo='bono',
            descripcion='Bono de Bienvenida',
            fecha_asignacion=timezone.now(),
            fecha_expiracion=timezone.now().date() + timedelta(days=config.dias_inactividad),
            monto_base=Decimal('0.00'),
            porcentaje=Decimal('0.00')
        )

    mensaje = f'¡Bienvenido al Programa de Fidelidad nivel {tarjeta.nivel}!'
    if puntos_iniciales > 0:
        mensaje += f' Comenzaste con {int(puntos_iniciales)} puntos de regalo.'

    Notificacion.objects.create(
        cliente_id=instance,
        tipo='nivel_upgrade',
        titulo='🎉 ¡Bienvenido a Manta Real Rewards!',
        mensaje=mensaje,
        icono='🎉',
        prioridad='Alta',
        accion_texto='Ver mis beneficios',
        accion_url='/fidelizacion'          # ✅ ruta correcta del frontend
    )

    print(f"✅ Tarjeta de fidelidad creada para {instance.nombre} {instance.apellido}")


# =====================================================================================
# SEÑAL: Detectar Cambios de Nivel (ANTES de guardar)
# =====================================================================================

@receiver(pre_save, sender=TarjetaFidelidad)
def detectar_cambio_nivel(sender, instance, **kwargs):
    """
    Detecta cuando un cliente sube de nivel y crea notificación.
    🔔 Se ejecuta ANTES de guardar para comparar con el valor anterior.
    """
    if not instance.pk:
        return

    try:
        tarjeta_anterior = TarjetaFidelidad.objects.get(pk=instance.pk)

        if tarjeta_anterior.nivel != instance.nivel:
            niveles_orden = {'Bronce': 1, 'Plata': 2, 'Oro': 3, 'Platino': 4}
            subio = niveles_orden.get(instance.nivel, 0) > niveles_orden.get(tarjeta_anterior.nivel, 0)

            if subio:
                beneficios = BeneficioNivel.objects.filter(
                    nivel=instance.nivel,
                    activo=True
                )

                mensaje = f'¡Felicitaciones! Has alcanzado el nivel {instance.nivel}. '

                descuentos = beneficios.filter(tipo='descuento_porcentaje').first()
                if descuentos:
                    mensaje += f'Ahora recibes {descuentos.valor_descuento}% de descuento automático. '

                amenidades = beneficios.filter(tipo='amenidad').count()
                if amenidades > 0:
                    mensaje += f'Además tienes acceso a {amenidades} beneficio(s) exclusivo(s).'

                Notificacion.objects.create(
                    cliente_id=instance.cliente_id,
                    tipo='nivel_upgrade',
                    titulo=f'⭐ ¡Nuevo Nivel: {instance.nivel}!',
                    mensaje=mensaje,
                    icono='⭐',
                    prioridad='Alta',
                    accion_texto='Ver mis beneficios',
                    accion_url='/fidelizacion'      # ✅ ruta correcta
                )

                print(f"🎉 {instance.cliente_id.nombre} subió a {instance.nivel}!")

    except TarjetaFidelidad.DoesNotExist:
        pass


# =====================================================================================
# SEÑAL: Acumular Puntos Automáticamente al Confirmar Pago
# =====================================================================================

@receiver(post_save, sender=Pago)
def acumular_puntos_por_pago(sender, instance, created, **kwargs):
    """
    Se ejecuta cuando un pago se marca como 'Pagado'.
    Acumula puntos automáticamente en la tarjeta del cliente.
    🔔 Crea notificación de puntos ganados.
    """
    if instance.estado != 'Pagado':
        return

    if AcumulacionPuntos.objects.filter(
        reserva_id=instance.reserva_id,
        descripcion__contains=f'Pago #{instance.id}'
    ).exists():
        return

    cliente = instance.reserva_id.cliente_id

    if not cliente.tiene_fidelizacion:
        return

    try:
        tarjeta = TarjetaFidelidad.objects.select_for_update().get(
            cliente_id=cliente,
            estado='Activa'
        )
    except TarjetaFidelidad.DoesNotExist:
        print(f"⚠️ Cliente {cliente.nombre} no tiene tarjeta de fidelidad activa")
        return

    config = tarjeta.config_id
    monto_pagado = Decimal(str(instance.monto))
    puntos_ganados = (monto_pagado * config.porc_ganancia) / Decimal('100')
    puntos_ganados = puntos_ganados.quantize(Decimal('0.01'))

    if puntos_ganados < Decimal('0.01'):
        return

    AcumulacionPuntos.objects.create(
        tarjeta_id=tarjeta,
        puntos=puntos_ganados,
        monto_base=monto_pagado,
        porcentaje=config.porc_ganancia,
        fecha_asignacion=timezone.now(),
        fecha_expiracion=timezone.now().date() + timedelta(days=config.dias_inactividad),
        descripcion=f'Pago de Reserva #{instance.reserva_id.id} (Pago #{instance.id})',
        reserva_id=instance.reserva_id,
        tipo='ganancia'
    )

    tarjeta.saldo_puntos = F('saldo_puntos') + puntos_ganados
    tarjeta.puntos_estatus = F('puntos_estatus') + puntos_ganados
    tarjeta.puntos_totales_ganados = F('puntos_totales_ganados') + puntos_ganados
    tarjeta.ultima_actividad = timezone.now()
    tarjeta.save(update_fields=[
        'saldo_puntos',
        'puntos_estatus',
        'puntos_totales_ganados',
        'ultima_actividad'
    ])

    tarjeta.refresh_from_db()
    nivel_anterior = tarjeta.nivel

    if tarjeta.puntos_estatus >= config.pts_platino:
        nuevo_nivel = 'Platino'
    elif tarjeta.puntos_estatus >= config.pts_oro:
        nuevo_nivel = 'Oro'
    elif tarjeta.puntos_estatus >= config.pts_plata:
        nuevo_nivel = 'Plata'
    else:
        nuevo_nivel = 'Bronce'

    if nivel_anterior != nuevo_nivel:
        tarjeta.nivel = nuevo_nivel
        tarjeta.save(update_fields=['nivel'])
        print(f"🎉 ¡{cliente.nombre} {cliente.apellido} subió de nivel! {nivel_anterior} → {nuevo_nivel}")

    valor_dolares = float(puntos_ganados * config.valor_punto)
    reserva_id = instance.reserva_id.id

    Notificacion.objects.create(
        cliente_id=cliente,
        tipo='pago_recibido',
        titulo='💰 Pago Confirmado',
        mensaje=(
            f'Tu pago de ${float(monto_pagado):.2f} ha sido confirmado. '
            f'¡Ganaste {float(puntos_ganados):.0f} puntos! '
            f'(Equivalente a ${valor_dolares:.2f})'
        ),
        icono='💰',
        reserva_id=instance.reserva_id,
        prioridad='Normal',
        accion_texto='Ver mi reserva',
        accion_url='/mis-reservas'  # ✅ URL con ID específico
    )

    print(f"✅ {cliente.nombre} acumuló {puntos_ganados} puntos.")


# =====================================================================================
# SEÑAL: Notificar Beneficios en Reservas
# =====================================================================================

@receiver(post_save, sender=Reserva)
def notificar_beneficios_reserva(sender, instance, created, **kwargs):
    """
    - Al CREAR (Pendiente): solo notifica descuentos/beneficios aplicados.
    - Al CONFIRMAR (Pendiente → Confirmada): notifica que la reserva fue confirmada.
    """
    # ── Notificación de confirmación (solo al pasar a Confirmada) ──────────
    if not created and instance.estado == 'Confirmada':
        Notificacion.objects.create(
            cliente_id=instance.cliente_id,
            tipo='reserva_confirmada',
            titulo='✅ Reserva Confirmada',
            mensaje=(
                f'Tu reserva para la habitación {instance.habitacion_id.numero} '
                f'del {instance.fecha_entrada} al {instance.fecha_salida} '
                f'ha sido confirmada exitosamente.'
            ),
            icono='✅',
            reserva_id=instance,
            prioridad='Normal',
            accion_texto='Ver mi reserva',
            accion_url='/mis-reservas'
        )
        return  # No procesar beneficios en updates

    # ── Notificaciones de beneficios (solo al crear) ───────────────────────
    if not created:
        return

    if not instance.cliente_id.tiene_fidelizacion:
        return

    try:
        tarjeta = TarjetaFidelidad.objects.get(
            cliente_id=instance.cliente_id,
            estado='Activa'
        )
    except TarjetaFidelidad.DoesNotExist:
        return

    reserva_url = '/mis-reservas'

    if instance.descuento > 0:
        Notificacion.objects.create(
            cliente_id=instance.cliente_id,
            tipo='beneficio_ganado',
            titulo='🎁 ¡Descuento Aplicado!',
            mensaje=f'Tu nivel {tarjeta.nivel} te ha dado un descuento de ${instance.descuento} en esta reserva.',
            icono='🎁',
            reserva_id=instance,
            prioridad='Normal',
            accion_texto='Ver mi reserva',
            accion_url=reserva_url
        )

    beneficios_aplicables = BeneficioNivel.objects.filter(
        nivel=tarjeta.nivel,
        aplica_auto_reserva=True,
        activo=True
    ).exclude(tipo='descuento_porcentaje')

    for beneficio in beneficios_aplicables:
        if verificar_reglas_beneficio(beneficio, instance):
            Notificacion.objects.create(
                cliente_id=instance.cliente_id,
                tipo='beneficio_ganado',
                titulo='🎉 ¡Beneficio Desbloqueado!',
                mensaje=f'Has ganado: {beneficio.nombre}',
                icono='🎉',
                beneficio_id=beneficio,
                reserva_id=instance,
                prioridad='Alta',
                accion_texto='Ver mi reserva',
                accion_url=reserva_url
            )

# =====================================================================================
# FUNCIÓN AUXILIAR: Verificar Reglas de Beneficios
# =====================================================================================

def verificar_reglas_beneficio(beneficio, reserva):
    """Verifica si una reserva cumple con las reglas de un beneficio."""
    reglas = ReglaBeneficio.objects.filter(
        beneficio_nivel_id=beneficio,
        activo=True
    )

    if not reglas.exists():
        return True

    for regla in reglas:
        if regla.tipo_regla == 'num_habitaciones':
            valor_reserva = 1
            if not evaluar_condicion(valor_reserva, regla.operador, regla.valor_minimo, regla.valor_maximo):
                return False

        elif regla.tipo_regla == 'num_noches':
            noches = (reserva.fecha_salida - reserva.fecha_entrada).days
            if not evaluar_condicion(noches, regla.operador, regla.valor_minimo, regla.valor_maximo):
                return False

        elif regla.tipo_regla == 'monto_minimo':
            if not evaluar_condicion(reserva.costo_total, regla.operador, regla.valor_minimo, regla.valor_maximo):
                return False

        elif regla.tipo_regla == 'categoria_habitacion':
            categoria_actual = reserva.habitacion_id.categoria_id.nombre
            if regla.operador == 'IN':
                categorias_validas = [c.strip() for c in regla.valor_texto.split(',')]
                if categoria_actual not in categorias_validas:
                    return False

    return True


def evaluar_condicion(valor, operador, minimo, maximo):
    """Evalúa una condición según el operador."""
    if operador == '>=':
        return valor >= (minimo or 0)
    elif operador == '>':
        return valor > (minimo or 0)
    elif operador == '=':
        return valor == (minimo or 0)
    elif operador == '<':
        return valor < (minimo or 0)
    elif operador == '<=':
        return valor <= (minimo or 0)
    elif operador == 'BETWEEN':
        return (minimo or 0) <= valor <= (maximo or 0)
    return False


# =====================================================================================
# SEÑAL: Notificar Puntos por Expirar
# =====================================================================================

@receiver(post_save, sender=AcumulacionPuntos)
def verificar_puntos_por_expirar(sender, instance, created, **kwargs):
    """
    Notifica cuando hay puntos próximos a expirar (30 días o menos).
    """
    if not created or instance.tipo != 'ganancia':
        return

    dias_restantes = (instance.fecha_expiracion - timezone.now().date()).days

    if 0 < dias_restantes <= 30 and instance.puntos > 0:
        prioridad = 'Alta' if dias_restantes <= 7 else 'Normal'

        Notificacion.objects.create(
            cliente_id=instance.tarjeta_id.cliente_id,
            tipo='puntos_por_expirar',
            titulo='⏰ Puntos por Expirar',
            mensaje=(
                f'Tienes {int(instance.puntos)} puntos que expirarán en {dias_restantes} días. '
                f'¡Úsalos antes de perderlos!'
            ),
            icono='⏰',
            prioridad=prioridad,
            accion_texto='Ver mis puntos',
            accion_url='/fidelizacion',            
            expira_en=instance.fecha_expiracion
        )


# =====================================================================================
# SEÑAL: Actualizar Nivel tras Acumulación Manual
# =====================================================================================

@receiver(post_save, sender=AcumulacionPuntos)
def actualizar_nivel_tras_acumular_puntos(sender, instance, created, **kwargs):
    """
    Actualiza automáticamente el nivel cada vez que se acumulan puntos.
    Útil para acumulaciones manuales desde el admin o scripts.
    """
    if created and instance.puntos > 0:
        tarjeta = instance.tarjeta_id
        tarjeta.refresh_from_db()

        config = tarjeta.config_id
        nivel_anterior = tarjeta.nivel

        if tarjeta.puntos_estatus >= config.pts_platino:
            nuevo_nivel = 'Platino'
        elif tarjeta.puntos_estatus >= config.pts_oro:
            nuevo_nivel = 'Oro'
        elif tarjeta.puntos_estatus >= config.pts_plata:
            nuevo_nivel = 'Plata'
        else:
            nuevo_nivel = 'Bronce'

        if nivel_anterior != nuevo_nivel:
            tarjeta.nivel = nuevo_nivel
            tarjeta.save(update_fields=['nivel'])
            print(f"🎉 [SIGNAL] {tarjeta.cliente_id.nombre} subió de {nivel_anterior} a {nuevo_nivel}!")


# =====================================================================================
# SEÑAL: Notificar Nuevas Promociones
# =====================================================================================

@receiver(post_save, sender=PromocionInstantanea)
def notificar_nueva_promocion(sender, instance, created, **kwargs):
    """
    Notifica cuando se crea una nueva promoción.
    """
    if not created or not instance.mostrar_en_web or instance.estado != 'Activa':
        return

    # URL de acción: si la promo es para una habitación específica, redirigir allí
    if instance.habitacion_id:
        accion_url = '/habitaciones'   
    else:
        accion_url = '/habitaciones'                                   

    if instance.nivel_requerido:
        tarjetas = TarjetaFidelidad.objects.filter(
            nivel=instance.nivel_requerido,
            estado='Activa'
        ).select_related('cliente_id')

        for tarjeta in tarjetas:
            Notificacion.objects.create(
                cliente_id=tarjeta.cliente_id,
                tipo='promocion',
                titulo='🔥 Nueva Promoción Exclusiva',
                mensaje=f'{instance.titulo}: {instance.descripcion}',
                icono='🔥',
                promocion_id=instance,
                prioridad='Alta',
                accion_texto='Ver promoción',
                accion_url=accion_url,            
                expira_en=instance.fecha_fin
            )
    else:
        Notificacion.objects.create(
            cliente_id=None,
            nivel_destinatario=None,
            tipo='promocion',
            titulo='🔥 Promoción Flash',
            mensaje=f'{instance.titulo}: {instance.descripcion}',
            icono='🔥',
            promocion_id=instance,
            prioridad='Alta',
            accion_texto='Reservar ahora',
            accion_url=accion_url,                
            expira_en=instance.fecha_fin
        )


# =====================================================================================
# SEÑAL: Notificar Canje Exitoso
# =====================================================================================

@receiver(post_save, sender=Canjeo)
def notificar_canje_exitoso(sender, instance, created, **kwargs):
    """Notifica cuando se realiza un canje exitoso."""
    if created and instance.estado == 'Canjeado':
        reserva_id = instance.reserva_id.id
        Notificacion.objects.create(
            cliente_id=instance.tarjeta_id.cliente_id,
            tipo='beneficio_ganado',
            titulo='✅ Canje Exitoso',
            mensaje=f'Has canjeado {int(instance.puntos_usados)} puntos por ${instance.valor_dinero} en tu reserva.',
            icono='✅',
            reserva_id=instance.reserva_id,
            prioridad='Normal',
            accion_texto='Ver mi reserva',
            accion_url='/mis-reservas' 
        )


# =====================================================================================
# SEÑAL: Registrar Actividad por Canje
# =====================================================================================

@receiver(post_save, sender=Canjeo)
def registrar_actividad_por_canje(sender, instance, created, **kwargs):
    """Si el cliente canjea puntos, se considera ACTIVIDAD."""
    if created and instance.estado == 'Canjeado':
        tarjeta = instance.tarjeta_id
        tarjeta.ultima_actividad = timezone.now()
        tarjeta.save(update_fields=['ultima_actividad'])
        print(f"🔄 Actividad actualizada por canje para {tarjeta.cliente_id.nombre}")


# =====================================================================================
# SEÑAL: Verificar Reseteo Anual de Niveles
# =====================================================================================

@receiver(post_save, sender=TarjetaFidelidad)
def verificar_reseteo_anual(sender, instance, **kwargs):
    """Resetea los puntos de estatus cada año calendario."""
    anio_actual = timezone.now().year

    if instance.anio_estatus < anio_actual:
        instance.puntos_estatus = Decimal('0.00')
        instance.anio_estatus = anio_actual
        instance.nivel = 'Bronce'
        instance.save(update_fields=['puntos_estatus', 'anio_estatus', 'nivel'])
        print(f"🔄 Reseteo anual para {instance.cliente_id.nombre}: Nivel reiniciado a Bronce")


# =====================================================================================
# FUNCIONES AUXILIARES
# =====================================================================================

def verificar_puntos_expirados():
    """
    Función auxiliar para verificar y marcar puntos expirados.
    Puede ejecutarse con un comando de Django o tarea programada.
    """
    hoy = timezone.now().date()

    puntos_expirados = AcumulacionPuntos.objects.filter(
        fecha_expiracion__lt=hoy,
        tipo='ganancia'
    )

    for acumulacion in puntos_expirados:
        tarjeta = acumulacion.tarjeta_id

        if acumulacion.puntos > 0:
            tarjeta.saldo_puntos = F('saldo_puntos') - acumulacion.puntos
            tarjeta.save(update_fields=['saldo_puntos'])

            acumulacion.puntos = 0
            acumulacion.save(update_fields=['puntos'])

            print(f"⏰ Puntos expirados para {tarjeta.cliente_id.nombre}: {acumulacion.puntos}")


def recalcular_niveles_todos():
    """Recalcular niveles de todas las tarjetas activas."""
    tarjetas = TarjetaFidelidad.objects.filter(estado='Activa')

    for tarjeta in tarjetas:
        config = tarjeta.config_id
        nivel_anterior = tarjeta.nivel

        if tarjeta.puntos_estatus >= config.pts_platino:
            nuevo_nivel = 'Platino'
        elif tarjeta.puntos_estatus >= config.pts_oro:
            nuevo_nivel = 'Oro'
        elif tarjeta.puntos_estatus >= config.pts_plata:
            nuevo_nivel = 'Plata'
        else:
            nuevo_nivel = 'Bronce'

        if nivel_anterior != nuevo_nivel:
            tarjeta.nivel = nuevo_nivel
            tarjeta.save(update_fields=['nivel'])
            print(f"🔧 Nivel recalculado: {tarjeta.cliente_id.nombre} → {nuevo_nivel}")


def verificar_cupos_promociones():
    """
    Función para ejecutar periódicamente (via comando/cron).
    Notifica cuando quedan pocos cupos en promociones.
    """
    ahora = timezone.now()

    promociones = PromocionInstantanea.objects.filter(
        estado='Activa',
        fecha_inicio__lte=ahora,
        fecha_fin__gte=ahora,
        mostrar_en_web=True
    )

    for promo in promociones:
        cupos = promo.usos_maximos - promo.usos_actuales
        porcentaje = (cupos / promo.usos_maximos) * 100 if promo.usos_maximos > 0 else 0

        if porcentaje < 20 and cupos > 0:
            ya_notificado = Notificacion.objects.filter(
                promocion_id=promo,
                tipo='alerta',
                fecha_creacion__gte=ahora - timedelta(hours=6)
            ).exists()

            if not ya_notificado:
                # URL específica de la habitación si la promo la tiene
                if promo.habitacion_id:
                    accion_url = '/habitaciones'
                else:
                    accion_url = '/habitaciones'

                Notificacion.objects.create(
                    cliente_id=None,
                    tipo='alerta',
                    titulo='⚠️ ¡Últimos Cupos!',
                    mensaje=f'Solo quedan {cupos} cupos para: {promo.titulo}',
                    icono='⚠️',
                    promocion_id=promo,
                    prioridad='Alta',
                    accion_texto='Reservar ahora',
                    accion_url=accion_url,     
                    expira_en=promo.fecha_fin
                )
                print(f"⚠️ Notificación de cupos bajos: {promo.titulo} ({cupos} restantes)")