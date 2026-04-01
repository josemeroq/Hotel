from django.contrib import admin
from django.utils.html import format_html, mark_safe
from django.utils import timezone
from django.db.models import Q, F
from django.urls import path
from django.shortcuts import render, redirect
from django.contrib import messages
from django.http import FileResponse
from datetime import datetime, timedelta
import time

from .models import (
    Cliente, Usuario, CategoriaHabitacion, Habitacion,
    Reserva, Pago, MetodoPago, DetallePago,
    ConfigFidelidad, Bono,
    TarjetaFidelidad, AcumulacionPuntos, Canjeo, BeneficioNivel, ReglaBeneficio,
    PromocionInstantanea, AplicacionPromocion, Notificacion,
    Reporte
)

def badge(text, bg, color='#fff', extra_style=''):
    return format_html(
        '<span style="background:{};color:{};padding:4px 10px;border-radius:8px;'
        'font-size:11px;font-weight:600;{};">{}</span>',
        bg, color, extra_style, text
    )

NIVEL_COLORS = {
    'Bronce': ('#cd7f32', '#fff'),
    'Plata':  ('#9ca3af', '#fff'),
    'Oro':    ('#f59e0b', '#000'),
    'Platino':('#6366f1', '#fff'),
}

# ========================================
# USUARIOS Y CLIENTES
# ========================================

@admin.register(Usuario)
class UsuarioAdmin(admin.ModelAdmin):
    list_display = ('id', 'nombre', 'email', 'rol', 'fecha_registro', 'is_active')
    list_filter = ('rol', 'is_active')
    search_fields = ('nombre', 'email')
    readonly_fields = ('fecha_registro',)


@admin.register(Cliente)
class ClienteAdmin(admin.ModelAdmin):
    list_display = (
        'id', 'nombre', 'apellido', 'email',
        'fidelizacion_badge', 'tiene_tarjeta'
    )
    list_filter = ('tiene_fidelizacion', 'genero', 'nacionalidad')
    search_fields = ('nombre', 'apellido', 'email')
    readonly_fields = ('edad', 'fecha_registro')

    def fidelizacion_badge(self, obj):
        if obj.tiene_fidelizacion:
            return badge('✅ Activa', '#dcfce7', '#166534')
        return badge('❌ Inactiva', '#f3f4f6', '#6b7280')
    fidelizacion_badge.short_description = 'Fidelización'

    def tiene_tarjeta(self, obj):
        try:
            tarjeta = TarjetaFidelidad.objects.get(cliente_id=obj)
            return format_html(
                '<a href="/admin/core/tarjetafidelidad/{}/change/" style="color:#3b82f6;font-weight:600;">📋 Ver tarjeta</a>',
                tarjeta.id
            )
        except TarjetaFidelidad.DoesNotExist:
            return format_html('<span style="color:#9ca3af;">Sin tarjeta</span>')
    tiene_tarjeta.short_description = 'Tarjeta'


# ========================================
# HABITACIONES
# ========================================

@admin.register(CategoriaHabitacion)
class CategoriaHabitacionAdmin(admin.ModelAdmin):
    list_display = ('id', 'nombre', 'capacidad', 'puntos_noche', 'activo', 'orden', 'preview_imagen')
    list_filter = ('activo',)
    search_fields = ('nombre',)
    list_editable = ('activo', 'orden')

    def preview_imagen(self, obj):
        if obj.imagen:
            return format_html('<img src="{}" width="80" style="border-radius:8px;"/>', obj.imagen.url)
        return format_html('<span style="color:#9ca3af;">Sin imagen</span>')
    preview_imagen.short_description = 'Imagen'


@admin.register(Habitacion)
class HabitacionAdmin(admin.ModelAdmin):
    list_display = ('id', 'numero', 'categoria_id', 'precio_noche', 'estado', 'permite_mascotas', 'solo_no_fumadores', 'accesible')
    list_filter = ('estado', 'categoria_id', 'permite_mascotas', 'solo_no_fumadores', 'accesible')
    search_fields = ('numero',)
    list_editable = ('estado',)
    readonly_fields = ('fecha_creacion', 'fecha_ultima_modificacion')


# ========================================
# RESERVAS
# ========================================

@admin.register(Reserva)
class ReservaAdmin(admin.ModelAdmin):
    list_display = ('id', 'cliente_id', 'habitacion_id', 'fecha_entrada', 'fecha_salida', 'costo_total_display', 'estado_badge')
    list_filter = ('estado', 'fecha_entrada')
    search_fields = ('cliente_id__nombre', 'habitacion_id__numero')
    readonly_fields = ('fecha_creacion', 'fecha_modificacion', 'fecha_cancelacion')
    actions = ['realizar_checkin', 'realizar_checkout', 'cancelar_reserva']

    def costo_total_display(self, obj):
        return format_html('<span style="color:#16a34a;font-weight:600;">${}</span>', obj.costo_total)
    costo_total_display.short_description = 'Costo Total'

    def estado_badge(self, obj):
        configs = {
            'Pendiente':  ('#fef3c7', '#92400e'),
            'Confirmada': ('#dbeafe', '#1e40af'),
            'Check-in':   ('#dcfce7', '#166534'),
            'Check-out':  ('#e0e7ff', '#4338ca'),
            'Cancelada':  ('#fee2e2', '#991b1b'),
        }
        bg, color = configs.get(obj.estado, ('#f3f4f6', '#6b7280'))
        return badge(obj.estado, bg, color)
    estado_badge.short_description = 'Estado'

    @admin.action(description='✅ Realizar Check-in')
    def realizar_checkin(self, request, queryset):
        reservas = queryset.filter(estado__in=['Confirmada', 'Pendiente'])
        count = reservas.update(estado='Check-in', fecha_checkin_real=timezone.now())
        Habitacion.objects.filter(id__in=reservas.values_list('habitacion_id', flat=True)).update(estado='Ocupada')
        self.message_user(request, f'✅ {count} reserva(s) en Check-in')

    @admin.action(description='🚪 Realizar Check-out')
    def realizar_checkout(self, request, queryset):
        reservas = queryset.filter(estado='Check-in')
        count = reservas.update(estado='Check-out', fecha_checkout_real=timezone.now())
        Habitacion.objects.filter(id__in=reservas.values_list('habitacion_id', flat=True)).update(estado='Limpieza')
        self.message_user(request, f'✅ {count} reserva(s) en Check-out')

    @admin.action(description='❌ Cancelar Reserva')
    def cancelar_reserva(self, request, queryset):
        reservas = queryset.filter(estado__in=['Confirmada', 'Pendiente'])
        count = reservas.update(estado='Cancelada', fecha_cancelacion=timezone.now())
        Habitacion.objects.filter(id__in=reservas.values_list('habitacion_id', flat=True)).update(estado='Disponible')
        self.message_user(request, f'✅ {count} reserva(s) cancelada(s)')


# ========================================
# PAGOS
# ========================================

@admin.register(Pago)
class PagoAdmin(admin.ModelAdmin):
    list_display = ('id', 'reserva_id', 'fecha', 'monto', 'estado', 'referencia_externa')
    list_filter = ('estado', 'fecha')
    search_fields = ('reserva_id__id', 'referencia_externa')
    readonly_fields = ('fecha',)


@admin.register(MetodoPago)
class MetodoPagoAdmin(admin.ModelAdmin):
    list_display = ('id', 'nombre', 'descripcion', 'activo', 'requiere_referencia', 'orden')
    list_filter = ('activo',)
    list_editable = ('activo', 'orden')


@admin.register(DetallePago)
class DetallePagoAdmin(admin.ModelAdmin):
    list_display = ('id', 'pago_id', 'metodo_id', 'monto_parcial', 'referencia')


# ════════════════════════════════════════════════════════════════════
#  CONFIGURACIÓN DE FIDELIDAD  ← MEJORADO
# ════════════════════════════════════════════════════════════════════

@admin.register(ConfigFidelidad)
class ConfigFidelidadAdmin(admin.ModelAdmin):
    """
    ✅ GUÍA RÁPIDA:
    1. porc_ganancia: por cada $1 que paga el cliente, cuántos CENTAVOS valen en puntos.
       Ejemplo: 10 → gana 10 puntos por cada $100 pagados.
    2. valor_punto: cuánto vale 1 punto en dólares (ej: $0.01 = 1¢ por punto).
    3. pts_plata / pts_oro / pts_platino: puntos de estatus mínimos para subir de nivel.
    """

    list_display = (
        'id',
        'ganancia_explicada',
        'conversion_visual',
        'dias_inactividad',
        'niveles_visual',
        'activa_badge',
        'fecha_modificacion',
    )
    list_filter = ('activa', 'moneda')
    readonly_fields = ('fecha_modificacion', 'calculadora_preview')

    fieldsets = (
        # ── Sección 1: Acumulación ──────────────────────────────────
        ('💰 Cómo acumulan puntos los clientes', {
            'fields': ('porc_ganancia', 'valor_punto', 'moneda', 'calculadora_preview'),
            'description': mark_safe(
                '<div style="background:#eff6ff;border-left:4px solid #3b82f6;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '<strong>¿Cómo funciona?</strong><br>'
                '• <strong>% Ganancia</strong>: define cuántos puntos se otorgan por cada $100 pagados.<br>'
                '&nbsp;&nbsp;Ejemplo → 10% = el cliente paga $200 → gana 20 puntos.<br>'
                '• <strong>Valor del punto</strong>: cuánto vale 1 punto en dólares al canjear.<br>'
                '&nbsp;&nbsp;Ejemplo → $0.01 = 100 puntos = $1.00 de descuento.'
                '</div>'
            ),
        }),
        # ── Sección 2: Niveles ─────────────────────────────────────
        ('⭐ Umbrales de Nivel', {
            'fields': ('pts_plata', 'pts_oro', 'pts_platino'),
            'description': mark_safe(
                '<div style="background:#fefce8;border-left:4px solid #eab308;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '<strong>Puntos de ESTATUS requeridos para subir de nivel:</strong><br>'
                '🥉 <strong>Bronce</strong>: 0 hasta (Plata - 1) puntos → nivel inicial de todos<br>'
                '🥈 <strong>Plata</strong>: desde pts_plata hasta (Oro - 1)<br>'
                '🥇 <strong>Oro</strong>: desde pts_oro hasta (Platino - 1)<br>'
                '💎 <strong>Platino</strong>: pts_platino en adelante → nivel máximo<br><br>'
                '⚠️ Los puntos de estatus NO se consumen — solo se acumulan para medir el nivel.'
                '</div>'
            ),
        }),
        # ── Sección 3: Inactividad ─────────────────────────────────
        ('⏰ Caducidad de Puntos', {
            'fields': ('dias_inactividad',),
            'description': mark_safe(
                '<div style="background:#fff7ed;border-left:4px solid #f97316;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '<strong>¿Cuándo caducan los puntos?</strong><br>'
                'Si el cliente no hace NINGUNA reserva en esta cantidad de días, '
                'sus puntos de saldo se marcarán como expirados.<br>'
                'La actividad reinicia el contador automáticamente.<br>'
                '💡 Valor recomendado: <strong>365 días</strong> (1 año).'
                '</div>'
            ),
        }),
        # ── Sección 4: Estado ──────────────────────────────────────
        ('⚙️ Estado de la Configuración', {
            'fields': ('activa', 'usuario_modificador_id', 'fecha_modificacion'),
            'description': mark_safe(
                '<div style="background:#fef2f2;border-left:4px solid #ef4444;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '⚠️ Solo puede haber <strong>una configuración activa</strong> a la vez.<br>'
                'Cambiar esta configuración afecta todos los cálculos futuros de puntos.'
                '</div>'
            ),
        }),
    )

    # ── Columnas del listado ────────────────────────────────────────

    def ganancia_explicada(self, obj):
        """Muestra el % de manera legible"""
        return format_html(
            '<div style="font-size:12px;">'
            '<strong style="font-size:16px;color:#059669;">{}%</strong><br>'
            '<span style="color:#6b7280;">por cada $100 pagados</span>'
            '</div>',
            obj.porc_ganancia
        )
    ganancia_explicada.short_description = '% Acumulación'

    def conversion_visual(self, obj):
        """Muestra la conversión puntos → dinero de forma clara"""
        try:
            puntos_por_dolar = int(1 / float(obj.valor_punto))
        except (ZeroDivisionError, TypeError):
            puntos_por_dolar = 0
        return format_html(
            '<div style="background:#eff6ff;padding:6px 10px;border-radius:8px;font-size:11px;text-align:center;">'
            '<strong style="font-size:14px;color:#1d4ed8;">{} pts</strong><br>'
            '<span style="color:#6b7280;">= $1.00 {}</span>'
            '</div>',
            puntos_por_dolar, obj.moneda
        )
    conversion_visual.short_description = 'Conversión'

    def niveles_visual(self, obj):
        """Muestra los umbrales de nivel con colores"""
        # ⚠️ format_html no acepta {:,} — hay que formatear los números antes
        plata   = f'{obj.pts_plata:,}'
        oro     = f'{obj.pts_oro:,}'
        platino = f'{obj.pts_platino:,}'
        return format_html(
            '<div style="font-size:10px;line-height:1.8;">'
            '<span style="background:#9ca3af;color:#fff;padding:1px 6px;border-radius:4px;">🥈 Plata: {}</span><br>'
            '<span style="background:#f59e0b;color:#000;padding:1px 6px;border-radius:4px;">🥇 Oro: {}</span><br>'
            '<span style="background:#6366f1;color:#fff;padding:1px 6px;border-radius:4px;">💎 Platino: {}+</span>'
            '</div>',
            plata, oro, platino
        )
    niveles_visual.short_description = 'Niveles'

    def activa_badge(self, obj):
        if obj.activa:
            return badge('✅ Activa', '#dcfce7', '#166534')
        return badge('❌ Inactiva', '#f3f4f6', '#6b7280')
    activa_badge.short_description = 'Estado'

    def calculadora_preview(self, obj):
        """Preview calculadora: muestra ejemplos con los valores actuales"""
        if not obj.pk:
            return format_html(
                '<div style="color:#9ca3af;font-style:italic;">Guarda primero para ver los cálculos.</div>'
            )
        try:
            porc = float(obj.porc_ganancia)
            vp = float(obj.valor_punto)
        except (TypeError, ValueError):
            return '-'

        ejemplos = [
            (50,  porc * 50 / 100),
            (100, porc * 100 / 100),
            (300, porc * 300 / 100),
            (500, porc * 500 / 100),
        ]

        filas = ''.join(
            f'<tr>'
            f'<td style="padding:6px 12px;color:#374151;">${monto:.0f}</td>'
            f'<td style="padding:6px 12px;font-weight:700;color:#059669;">{puntos:.0f} pts</td>'
            f'<td style="padding:6px 12px;color:#6b7280;">${puntos * vp:.2f}</td>'
            f'</tr>'
            for monto, puntos in ejemplos
        )

        return format_html(
            '<div style="max-width:420px;">'
            '<p style="font-weight:700;margin-bottom:8px;color:#1f2937;">🧮 Simulador de puntos con los valores actuales:</p>'
            '<table style="border-collapse:collapse;width:100%;background:#f9fafb;border-radius:8px;overflow:hidden;">'
            '<thead><tr style="background:#e5e7eb;">'
            '<th style="padding:8px 12px;text-align:left;font-size:12px;">Cliente paga</th>'
            '<th style="padding:8px 12px;text-align:left;font-size:12px;">Gana</th>'
            '<th style="padding:8px 12px;text-align:left;font-size:12px;">Equiv. en $</th>'
            '</tr></thead>'
            '<tbody>{}</tbody>'
            '</table>'
            '</div>',
            format_html(filas)
        )
    calculadora_preview.short_description = '🧮 Simulador'

    def save_model(self, request, obj, form, change):
        if request.user.is_authenticated:
            obj.usuario_modificador_id = request.user
        super().save_model(request, obj, form, change)

    def has_delete_permission(self, request, obj=None):
        return False


# ========================================
# BONOS
# ========================================

@admin.register(Bono)
class BonoAdmin(admin.ModelAdmin):
    list_display = ('id', 'nombre', 'tipo', 'valor_puntos', 'fecha_inicio', 'fecha_fin', 'estado', 'usos_actuales', 'usos_maximos')
    list_filter = ('estado', 'tipo')
    search_fields = ('nombre',)


# ════════════════════════════════════════════════════════════════════
#  BENEFICIOS POR NIVEL  ← MEJORADO
# ════════════════════════════════════════════════════════════════════

class ReglaBeneficioInline(admin.TabularInline):
    model = ReglaBeneficio
    extra = 1
    fields = ('tipo_regla', 'operador', 'valor_minimo', 'valor_maximo', 'valor_texto', 'activo', 'orden')
    classes = ('collapse',)


@admin.register(BeneficioNivel)
class BeneficioNivelAdmin(admin.ModelAdmin):
    list_display = (
        'id', 'nivel_badge', 'nombre', 'tipo_badge',
        'valor_display', 'aplica_auto_badge', 'activo_badge', 'orden'
    )
    list_filter = ('nivel', 'tipo', 'activo', 'aplica_auto_reserva')
    search_fields = ('nombre', 'descripcion')
    list_editable = ('orden',)
    ordering = ['nivel', 'orden']
    inlines = [ReglaBeneficioInline]

    fieldsets = (
        ('🎯 ¿A qué nivel aplica este beneficio?', {
            'fields': ('nivel', 'tipo', 'nombre', 'descripcion'),
            'description': mark_safe(
                '<div style="background:#eff6ff;border-left:4px solid #3b82f6;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '<strong>Tipos disponibles:</strong><br>'
                '💸 <strong>Descuento porcentaje</strong>: reduce el precio de la reserva (ej: 10% off)<br>'
                '💵 <strong>Descuento fijo</strong>: reduce un monto exacto (ej: $20 off)<br>'
                '⬆️ <strong>Upgrade</strong>: mejora de habitación gratuita<br>'
                '🌟 <strong>Puntos extra</strong>: multiplica los puntos ganados<br>'
                '🎁 <strong>Amenidad</strong>: beneficio físico (desayuno, spa, etc.)<br>'
                'ℹ️ <strong>Info</strong>: solo informativo, no se aplica automáticamente'
                '</div>'
            ),
        }),
        ('💰 Valor del Beneficio', {
            'fields': ('valor_descuento',),
            'description': mark_safe(
                '<div style="background:#fefce8;border-left:4px solid #eab308;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                'Para <strong>descuento_porcentaje</strong>: ingresa el porcentaje (ej: <code>10.00</code> = 10%)<br>'
                'Para <strong>descuento_fijo</strong>: ingresa el monto en dólares (ej: <code>20.00</code> = $20)<br>'
                'Para otros tipos: dejar en blanco o en 0.'
                '</div>'
            ),
        }),
        ('⚙️ ¿Cuándo se aplica?', {
            'fields': ('aplica_auto_reserva', 'activo', 'orden'),
            'description': mark_safe(
                '<div style="background:#fff7ed;border-left:4px solid #f97316;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '✅ <strong>aplica_auto_reserva = SÍ</strong>: el descuento se aplica automáticamente '
                'cuando el cliente hace una reserva. El precio ya llega reducido.<br>'
                '❌ <strong>aplica_auto_reserva = NO</strong>: el beneficio es informativo '
                '(ej: "Acceso al lounge") — recepción lo gestiona manualmente.'
                '</div>'
            ),
        }),
    )

    def nivel_badge(self, obj):
        bg, color = NIVEL_COLORS.get(obj.nivel, ('#999', '#fff'))
        return badge(obj.nivel, bg, color)
    nivel_badge.short_description = 'Nivel'

    def tipo_badge(self, obj):
        icons = {
            'descuento_porcentaje': '💸',
            'descuento_fijo': '💵',
            'upgrade': '⬆️',
            'puntos_extra': '🌟',
            'amenidad': '🎁',
            'info': 'ℹ️',
        }
        return format_html('{} {}', icons.get(obj.tipo, '❓'), obj.get_tipo_display())
    tipo_badge.short_description = 'Tipo'

    def valor_display(self, obj):
        if obj.valor_descuento:
            sufijo = '%' if obj.tipo == 'descuento_porcentaje' else '$'
            prefijo = '' if obj.tipo == 'descuento_porcentaje' else '$'
            return format_html(
                '<strong style="color:#059669;font-size:15px;">{}{}{}</strong>',
                prefijo, obj.valor_descuento, sufijo if obj.tipo == 'descuento_porcentaje' else ''
            )
        return format_html('<span style="color:#9ca3af;">—</span>')
    valor_display.short_description = 'Valor'

    def aplica_auto_badge(self, obj):
        if obj.aplica_auto_reserva:
            return badge('AUTO ✓', '#dcfce7', '#166534')
        return badge('MANUAL', '#f3f4f6', '#6b7280')
    aplica_auto_badge.short_description = 'Aplicación'

    def activo_badge(self, obj):
        return format_html('✅' if obj.activo else '❌')
    activo_badge.short_description = 'Activo'

    actions = ['duplicar_beneficio', 'activar_beneficios', 'desactivar_beneficios']

    @admin.action(description='📋 Duplicar beneficio')
    def duplicar_beneficio(self, request, queryset):
        if queryset.count() != 1:
            self.message_user(request, '❌ Selecciona solo UN beneficio para duplicar', level='error')
            return
        original = queryset.first()
        nuevo = BeneficioNivel.objects.create(
            nivel=original.nivel, tipo=original.tipo,
            nombre=f'{original.nombre} (Copia)',
            descripcion=original.descripcion,
            valor_descuento=original.valor_descuento,
            aplica_auto_reserva=original.aplica_auto_reserva,
            activo=False, orden=original.orden + 1
        )
        for r in original.reglas.all():
            ReglaBeneficio.objects.create(
                beneficio_nivel_id=nuevo,
                tipo_regla=r.tipo_regla, operador=r.operador,
                valor_minimo=r.valor_minimo, valor_maximo=r.valor_maximo,
                valor_texto=r.valor_texto, activo=r.activo, orden=r.orden
            )
        self.message_user(request, f'✅ Duplicado: {nuevo.nombre}')

    @admin.action(description='✅ Activar seleccionados')
    def activar_beneficios(self, request, queryset):
        self.message_user(request, f'✅ {queryset.update(activo=True)} beneficio(s) activado(s)')

    @admin.action(description='❌ Desactivar seleccionados')
    def desactivar_beneficios(self, request, queryset):
        self.message_user(request, f'✅ {queryset.update(activo=False)} beneficio(s) desactivado(s)')


# ════════════════════════════════════════════════════════════════════
#  REGLAS DE BENEFICIO  ← MEJORADO
# ════════════════════════════════════════════════════════════════════

@admin.register(ReglaBeneficio)
class ReglaBeneficioAdmin(admin.ModelAdmin):
    list_display = ('id', 'beneficio_preview', 'tipo_regla_badge', 'operador_badge', 'valores_display', 'activo_badge', 'orden')
    list_filter = ('activo', 'tipo_regla', 'operador')
    list_editable = ('orden',)
    search_fields = ('beneficio_nivel_id__nombre',)

    fieldsets = (
        ('🎯 Beneficio que controla esta regla', {
            'fields': ('beneficio_nivel_id',),
            'description': mark_safe(
                '<div style="background:#eff6ff;border-left:4px solid #3b82f6;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                'Esta regla define <strong>cuándo</strong> se activa el beneficio seleccionado.<br>'
                'Si no hay reglas → el beneficio aplica siempre (para todos los del nivel).'
                '</div>'
            ),
        }),
        ('📋 Condición', {
            'fields': ('tipo_regla', 'operador'),
            'description': mark_safe(
                '<div style="background:#fefce8;border-left:4px solid #eab308;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '<strong>Ejemplos de condiciones:</strong><br>'
                '🌙 <code>num_noches >= 3</code> → solo si reserva 3+ noches<br>'
                '💰 <code>monto_minimo >= 200</code> → solo si el total es $200+<br>'
                '📅 <code>anticipacion_dias >= 7</code> → solo si reserva con 7+ días de anticipación<br>'
                '🏷️ <code>categoria_habitacion IN Suite</code> → solo en suites'
                '</div>'
            ),
        }),
        ('🔢 Valores de la Condición', {
            'fields': ('valor_minimo', 'valor_maximo', 'valor_texto'),
            'description': mark_safe(
                '<div style="background:#f0fdf4;border-left:4px solid #22c55e;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '• Solo <strong>valor_minimo</strong>: para operadores >=, >, ==<br>'
                '• <strong>valor_minimo + valor_maximo</strong>: para rango BETWEEN<br>'
                '• Solo <strong>valor_texto</strong>: para categorías o días ("Suite,Deluxe" / "Lunes,Martes")'
                '</div>'
            ),
        }),
        ('⚙️ Control', {'fields': ('activo', 'orden')}),
    )

    def beneficio_preview(self, obj):
        bg, color = NIVEL_COLORS.get(obj.beneficio_nivel_id.nivel, ('#999', '#fff'))
        return format_html(
            '<div style="font-size:11px;">'
            '<span style="background:{};color:{};padding:2px 6px;border-radius:6px;">{}</span> {}'
            '</div>',
            bg, color, obj.beneficio_nivel_id.nivel, obj.beneficio_nivel_id.nombre[:35]
        )
    beneficio_preview.short_description = 'Beneficio'

    def tipo_regla_badge(self, obj):
        icons = {
            'num_habitaciones': '🏠', 'num_noches': '🌙', 'anticipacion_dias': '📅',
            'monto_minimo': '💰', 'categoria_habitacion': '🏷️', 'dia_semana': '📆',
        }
        return format_html('{} {}', icons.get(obj.tipo_regla, '📋'), obj.get_tipo_regla_display())
    tipo_regla_badge.short_description = 'Condición'

    def operador_badge(self, obj):
        return format_html(
            '<code style="background:#f3f4f6;padding:3px 8px;border-radius:4px;font-weight:700;">{}</code>',
            obj.operador
        )
    operador_badge.short_description = 'Operador'

    def valores_display(self, obj):
        if obj.valor_texto:
            return format_html('<span style="color:#3b82f6;font-style:italic;">"{}"</span>', obj.valor_texto)
        elif obj.valor_maximo:
            return format_html('<span style="color:#059669;font-weight:600;">{} → {}</span>', obj.valor_minimo, obj.valor_maximo)
        elif obj.valor_minimo is not None:
            return format_html('<span style="color:#059669;font-weight:600;">{}</span>', obj.valor_minimo)
        return '—'
    valores_display.short_description = 'Valor(es)'

    def activo_badge(self, obj):
        return format_html('✅' if obj.activo else '❌')
    activo_badge.short_description = 'Activo'


# ========================================
# TARJETAS DE FIDELIDAD
# ========================================

@admin.register(TarjetaFidelidad)
class TarjetaFidelidadAdmin(admin.ModelAdmin):
    list_display = ('id', 'cliente_id', 'saldo_puntos', 'puntos_estatus', 'nivel', 'estado', 'ultima_actividad')
    list_filter = ('nivel', 'estado')
    search_fields = ('cliente_id__nombre', 'cliente_id__apellido')
    readonly_fields = ('fecha_registro', 'ultima_actividad', 'puntos_totales_ganados', 'puntos_totales_canjeados')

    fieldsets = (
        ('Cliente', {'fields': ('cliente_id', 'config_id')}),
        ('Puntos', {'fields': ('saldo_puntos', 'puntos_estatus', 'puntos_totales_ganados', 'puntos_totales_canjeados')}),
        ('Nivel y Estado', {'fields': ('nivel', 'anio_estatus', 'estado')}),
        ('Fechas', {'fields': ('fecha_registro', 'ultima_actividad', 'fecha_desactivacion')}),
    )


@admin.register(AcumulacionPuntos)
class AcumulacionPuntosAdmin(admin.ModelAdmin):
    list_display = ('id', 'tarjeta_id', 'puntos', 'tipo', 'descripcion', 'fecha_asignacion', 'fecha_expiracion')
    list_filter = ('tipo', 'fecha_asignacion')
    search_fields = ('descripcion', 'tarjeta_id__cliente_id__nombre')
    readonly_fields = ('fecha_asignacion',)


@admin.register(Canjeo)
class CanjeoAdmin(admin.ModelAdmin):
    list_display = ('id', 'tarjeta_id', 'puntos_usados', 'valor_dinero', 'tipo', 'fecha', 'estado')
    list_filter = ('estado', 'tipo')
    search_fields = ('tarjeta_id__cliente_id__nombre',)
    readonly_fields = ('fecha',)


# ════════════════════════════════════════════════════════════════════
#  PROMOCIONES INSTANTÁNEAS  ← MEJORADO
# ════════════════════════════════════════════════════════════════════

@admin.register(PromocionInstantanea)
class PromocionInstantaneaAdmin(admin.ModelAdmin):
    """
    ✅ GUÍA: Para que una promoción se aplique automáticamente al reservar necesita:
    1. Estado = Activa
    2. Fecha inicio ≤ HOY ≤ Fecha fin
    3. usos_actuales < usos_maximos
    4. Si tiene nivel_requerido → el cliente debe tener ese nivel
    5. Si tiene habitacion_id o categoria_id → solo aplica a esas habitaciones
    """

    list_display = (
        'id', 'titulo_preview', 'tipo_badge', 'valor_badge',
        'alcance_display', 'vigencia_badge', 'cupos_badge', 'estado_badge'
    )
    list_filter = ('estado', 'tipo_beneficio', 'nivel_requerido', 'mostrar_en_web')
    search_fields = ('titulo', 'descripcion')
    readonly_fields = ('fecha_creacion', 'usos_actuales', 'checklist_validacion', 'preview_card')

    fieldsets = (
        # ── Paso 1 ─────────────────────────────────────────────────
        ('📝 Paso 1 · Información básica', {
            'fields': ('titulo', 'descripcion', 'imagen'),
            'description': mark_safe(
                '<div style="background:#eff6ff;border-left:4px solid #3b82f6;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                'El <strong>título</strong> es lo que verá el cliente en la notificación y en la web.<br>'
                'Hazlo atractivo: <em>"Flash Sale: 30% en Suites este fin de semana"</em>'
                '</div>'
            ),
        }),
        # ── Paso 2 ─────────────────────────────────────────────────
        ('🎯 Paso 2 · Alcance (¿a quién aplica?)', {
            'fields': ('nivel_requerido', 'habitacion_id', 'categoria_id'),
            'description': mark_safe(
                '<div style="background:#fefce8;border-left:4px solid #eab308;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '<strong>Deja en BLANCO para que aplique a todos:</strong><br>'
                '• <strong>nivel_requerido</strong> vacío → aplica a cualquier nivel de cliente<br>'
                '• <strong>habitacion_id</strong> vacío → aplica a todas las habitaciones<br>'
                '• <strong>categoria_id</strong> vacío → aplica a todas las categorías<br><br>'
                '⚠️ Si especificas habitación Y categoría, ambas condiciones deben cumplirse.'
                '</div>'
            ),
        }),
        # ── Paso 3 ─────────────────────────────────────────────────
        ('💰 Paso 3 · Beneficio (¿qué descuento?)', {
            'fields': ('tipo_beneficio', 'valor_beneficio', 'descripcion_beneficio'),
            'description': mark_safe(
                '<div style="background:#f0fdf4;border-left:4px solid #22c55e;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '💸 <strong>Descuento porcentaje</strong>: valor = 20 → 20% del precio de la habitación<br>'
                '💵 <strong>Descuento fijo</strong>: valor = 50 → $50 de descuento directo<br>'
                '🌟 <strong>Puntos extra</strong>: valor = 500 → bonifica 500 puntos al pagar<br>'
                '⬆️ <strong>Upgrade</strong>: valor = 0 → la descripción indica el tipo de mejora<br>'
                '🎁 <strong>Amenidad</strong>: valor = 0 → la descripción explica el beneficio'
                '</div>'
            ),
        }),
        # ── Paso 4 ─────────────────────────────────────────────────
        ('📅 Paso 4 · Vigencia', {
            'fields': ('fecha_inicio', 'fecha_fin'),
            'description': mark_safe(
                '<div style="background:#fff7ed;border-left:4px solid #f97316;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                'La promoción <strong>solo estará activa entre estas fechas</strong>.<br>'
                'Fuera del rango, aunque el estado sea "Activa", no se aplicará.<br>'
                '💡 Para que empiece HOY: pon fecha_inicio = ahora mismo.'
                '</div>'
            ),
        }),
        # ── Paso 5 ─────────────────────────────────────────────────
        ('🎫 Paso 5 · Límites de uso', {
            'fields': ('usos_maximos', 'usos_actuales', 'uso_por_cliente'),
            'description': mark_safe(
                '<div style="background:#fdf4ff;border-left:4px solid #a855f7;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '• <strong>usos_maximos</strong>: total de veces que se puede usar entre TODOS los clientes<br>'
                '• <strong>uso_por_cliente</strong>: cuántas veces puede usarla UN mismo cliente<br>'
                '• <strong>usos_actuales</strong>: campo de solo lectura, se actualiza automáticamente<br><br>'
                'Cuando usos_actuales = usos_maximos → la promo pasa a estado "Agotada".'
                '</div>'
            ),
        }),
        # ── Paso 6 ─────────────────────────────────────────────────
        ('🌐 Paso 6 · Visibilidad web', {
            'fields': ('mostrar_en_web', 'prioridad', 'ubicacion_web'),
            'description': mark_safe(
                '<div style="background:#f0f9ff;border-left:4px solid #0ea5e9;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                '• <strong>mostrar_en_web</strong>: si aparece en el banner/sección de ofertas del sitio<br>'
                '• <strong>prioridad</strong>: número más alto = aparece primero (ej: 10 > 5 > 1)<br>'
                '• <strong>ubicacion_web</strong>: en qué sección del sitio se muestra'
                '</div>'
            ),
        }),
        # ── Revisión final ─────────────────────────────────────────
        ('✅ Revisión Final', {
            'fields': ('estado', 'checklist_validacion', 'preview_card', 'fecha_creacion', 'usuario_creador_id'),
            'description': mark_safe(
                '<div style="background:#fef2f2;border-left:4px solid #ef4444;'
                'padding:12px 16px;border-radius:6px;margin-bottom:8px;font-size:13px;">'
                'Cambia el estado a <strong>"Activa"</strong> solo cuando hayas completado todos los pasos.'
                '</div>'
            ),
        }),
    )

    # ── Columnas listado ───────────────────────────────────────────

    def titulo_preview(self, obj):
        return format_html(
            '<div style="max-width:180px;">'
            '<strong style="font-size:12px;">{}</strong><br>'
            '<span style="color:#9ca3af;font-size:10px;">{}</span>'
            '</div>',
            obj.titulo[:35],
            obj.descripcion[:45] if obj.descripcion else '—'
        )
    titulo_preview.short_description = 'Promoción'

    def tipo_badge(self, obj):
        icons = {
            'descuento_porcentaje': '💸', 'descuento_fijo': '💵',
            'upgrade': '⬆️', 'amenidad': '🎁', 'puntos_extra': '🌟',
        }
        return format_html('{} {}', icons.get(obj.tipo_beneficio, '❓'), obj.get_tipo_beneficio_display())
    tipo_badge.short_description = 'Tipo'

    def valor_badge(self, obj):
        if obj.tipo_beneficio == 'descuento_porcentaje':
            return format_html('<strong style="color:#dc2626;font-size:16px;">{}% OFF</strong>', obj.valor_beneficio)
        elif obj.tipo_beneficio == 'descuento_fijo':
            return format_html('<strong style="color:#059669;font-size:14px;">${} OFF</strong>', obj.valor_beneficio)
        elif obj.tipo_beneficio == 'puntos_extra':
            return format_html('<strong style="color:#7c3aed;font-size:13px;">+{} pts</strong>', obj.valor_beneficio)
        return format_html('<span style="color:#9ca3af;">—</span>')
    valor_badge.short_description = 'Valor'

    def alcance_display(self, obj):
        partes = []
        if obj.nivel_requerido:
            bg, color = NIVEL_COLORS.get(obj.nivel_requerido, ('#999', '#fff'))
            partes.append(
                f'<span style="background:{bg};color:{color};padding:1px 5px;border-radius:4px;font-size:10px;">'
                f'{obj.nivel_requerido}</span>'
            )
        else:
            partes.append('<span style="color:#059669;font-size:10px;">Todos</span>')

        if obj.habitacion_id:
            partes.append(f'<span style="font-size:10px;color:#6b7280;">🏠 Hab.{obj.habitacion_id.numero}</span>')
        elif obj.categoria_id:
            partes.append(f'<span style="font-size:10px;color:#6b7280;">🏷️ {obj.categoria_id.nombre}</span>')

        return format_html('<div style="line-height:1.8;">{}</div>', format_html(' '.join(partes)))
    alcance_display.short_description = 'Alcance'

    def vigencia_badge(self, obj):
        ahora = timezone.now()
        if ahora < obj.fecha_inicio:
            return badge('⏳ Programada', '#fef3c7', '#92400e')
        elif ahora > obj.fecha_fin:
            return badge('⌛ Expirada', '#fee2e2', '#991b1b')
        else:
            dias = (obj.fecha_fin - ahora).days
            return format_html(
                '<span style="background:#dcfce7;color:#166534;padding:4px 8px;'
                'border-radius:6px;font-size:10px;font-weight:600;">✅ {} día{} restante{}</span>',
                dias, 's' if dias != 1 else '', 's' if dias != 1 else ''
            )
    vigencia_badge.short_description = 'Vigencia'

    def cupos_badge(self, obj):
        restantes = obj.usos_maximos - obj.usos_actuales
        pct = (restantes / obj.usos_maximos * 100) if obj.usos_maximos else 0
        bg, color = (
            ('#fee2e2', '#991b1b') if pct == 0 else
            ('#fed7aa', '#9a3412') if pct < 20 else
            ('#dcfce7', '#166534')
        )
        return format_html(
            '<span style="background:{};color:{};padding:4px 8px;'
            'border-radius:6px;font-size:11px;font-weight:600;">{} / {}</span>',
            bg, color, restantes, obj.usos_maximos
        )
    cupos_badge.short_description = 'Cupos'

    def estado_badge(self, obj):
        configs = {
            'Activa':   ('#dcfce7', '#166534'),
            'Pausada':  ('#fef3c7', '#92400e'),
            'Agotada':  ('#fee2e2', '#991b1b'),
            'Expirada': ('#f3f4f6', '#6b7280'),
        }
        bg, color = configs.get(obj.estado, ('#f3f4f6', '#6b7280'))
        return badge(obj.estado, bg, color)
    estado_badge.short_description = 'Estado'

    # ── Campos de solo lectura en formulario ──────────────────────

    def checklist_validacion(self, obj):
        """Lista visual de verificación antes de activar"""
        if not obj.pk:
            return format_html('<span style="color:#9ca3af;">Guarda primero para ver el checklist.</span>')

        ahora = timezone.now()
        checks = [
            ('Tiene título',        bool(obj.titulo)),
            ('Tiene tipo y valor',  bool(obj.tipo_beneficio and obj.valor_beneficio)),
            ('Vigencia válida',     obj.fecha_inicio < obj.fecha_fin),
            ('Todavía vigente',     obj.fecha_inicio <= ahora <= obj.fecha_fin),
            ('Tiene cupos',         obj.usos_actuales < obj.usos_maximos),
            ('Estado = Activa',     obj.estado == 'Activa'),
        ]

        filas = ''.join(
            f'<tr>'
            f'<td style="padding:6px 10px;">'
            f'{"✅" if ok else "❌"}</td>'
            f'<td style="padding:6px 10px;font-size:12px;">{label}</td>'
            f'</tr>'
            for label, ok in checks
        )
        total_ok = sum(1 for _, ok in checks if ok)
        color_total = '#166534' if total_ok == len(checks) else '#92400e'

        return format_html(
            '<div style="max-width:320px;">'
            '<table style="border-collapse:collapse;width:100%;background:#f9fafb;border-radius:8px;overflow:hidden;">'
            '<thead><tr style="background:#e5e7eb;">'
            '<th style="padding:8px 10px;text-align:left;font-size:11px;">✓</th>'
            '<th style="padding:8px 10px;text-align:left;font-size:11px;">Condición</th>'
            '</tr></thead>'
            '<tbody>{}</tbody>'
            '<tfoot><tr><td colspan="2" style="padding:8px 10px;font-weight:700;'
            'color:{};font-size:12px;">{}/{} condiciones cumplidas</td></tr></tfoot>'
            '</table></div>',
            format_html(filas), color_total, total_ok, len(checks)
        )
    checklist_validacion.short_description = '✅ Checklist de activación'

    def preview_card(self, obj):
        """Preview visual de cómo se verá la promo"""
        if not obj.pk:
            return '—'

        valor_txt = ''
        if obj.tipo_beneficio == 'descuento_porcentaje':
            valor_txt = f'{obj.valor_beneficio}% OFF'
        elif obj.tipo_beneficio == 'descuento_fijo':
            valor_txt = f'${obj.valor_beneficio} OFF'
        elif obj.tipo_beneficio == 'puntos_extra':
            valor_txt = f'+{obj.valor_beneficio} puntos'
        else:
            valor_txt = obj.descripcion_beneficio or obj.get_tipo_beneficio_display()

        nivel_html = ''
        if obj.nivel_requerido:
            bg, color = NIVEL_COLORS.get(obj.nivel_requerido, ('#999', '#fff'))
            nivel_html = (
                f'<span style="background:{bg};color:{color};padding:3px 8px;'
                f'border-radius:12px;font-size:11px;font-weight:600;">'
                f'Solo nivel {obj.nivel_requerido}</span>'
            )

        return format_html(
            '<div style="border:2px solid #e5e7eb;border-radius:12px;padding:18px;'
            'max-width:320px;background:linear-gradient(135deg,#fff 0%,#f9fafb 100%);">'
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;">'
            '<div style="flex:1;">'
            '<div style="font-size:16px;font-weight:700;color:#111827;margin-bottom:4px;">{}</div>'
            '<div style="font-size:12px;color:#6b7280;margin-bottom:10px;">{}</div>'
            '{}'
            '</div>'
            '<div style="background:#dc2626;color:#fff;padding:10px 14px;border-radius:8px;'
            'font-weight:900;font-size:18px;text-align:center;min-width:70px;margin-left:12px;">{}</div>'
            '</div>'
            '</div>',
            obj.titulo,
            obj.descripcion or '',
            format_html(nivel_html) if nivel_html else '',
            valor_txt
        )
    preview_card.short_description = '🖼️ Preview de la tarjeta'

    actions = ['duplicar_promocion', 'pausar_promociones', 'activar_promociones']

    @admin.action(description='📋 Duplicar promoción')
    def duplicar_promocion(self, request, queryset):
        if queryset.count() != 1:
            self.message_user(request, '❌ Selecciona solo UNA promoción para duplicar', level='error')
            return
        o = queryset.first()
        nueva = PromocionInstantanea.objects.create(
            titulo=f'{o.titulo} (Copia)', descripcion=o.descripcion,
            imagen=o.imagen, nivel_requerido=o.nivel_requerido,
            habitacion_id=o.habitacion_id, categoria_id=o.categoria_id,
            tipo_beneficio=o.tipo_beneficio, valor_beneficio=o.valor_beneficio,
            descripcion_beneficio=o.descripcion_beneficio,
            fecha_inicio=timezone.now(),
            fecha_fin=timezone.now() + timedelta(days=1),
            usos_maximos=o.usos_maximos, uso_por_cliente=o.uso_por_cliente,
            mostrar_en_web=o.mostrar_en_web, prioridad=o.prioridad,
            ubicacion_web=o.ubicacion_web, estado='Pausada',
            usuario_creador_id=request.user
        )
        self.message_user(request, f'✅ Promoción duplicada: {nueva.titulo}')

    @admin.action(description='⏸️ Pausar seleccionadas')
    def pausar_promociones(self, request, queryset):
        self.message_user(request, f'✅ {queryset.update(estado="Pausada")} promoción(es) pausada(s)')

    @admin.action(description='▶️ Activar seleccionadas')
    def activar_promociones(self, request, queryset):
        self.message_user(request, f'✅ {queryset.update(estado="Activa")} promoción(es) activada(s)')


@admin.register(AplicacionPromocion)
class AplicacionPromocionAdmin(admin.ModelAdmin):
    list_display = ('id', 'promocion_id', 'reserva_id', 'cliente_id', 'valor_aplicado', 'fecha_aplicacion', 'estado')
    list_filter = ('estado', 'fecha_aplicacion')
    readonly_fields = ('fecha_aplicacion',)


# ════════════════════════════════════════════════════════════════════
#  NOTIFICACIONES  ← MEJORADO
# ════════════════════════════════════════════════════════════════════

@admin.register(Notificacion)
class NotificacionAdmin(admin.ModelAdmin):
    """
    Las notificaciones se crean automáticamente por los signals de Django.
    Usa este panel principalmente para REVISAR y GESTIONAR notificaciones existentes,
    o para crear notificaciones manuales globales/por nivel.
    """

    list_display = (
        'id', 'destinatario_visual', 'tipo_badge',
        'titulo_y_mensaje', 'prioridad_badge',
        'leida_badge', 'expira_badge', 'fecha_corta'
    )
    list_filter = ('tipo', 'leida', 'prioridad', 'nivel_destinatario', 'fecha_creacion')
    search_fields = ('titulo', 'mensaje', 'cliente_id__nombre', 'cliente_id__apellido')
    readonly_fields = ('fecha_creacion', 'fecha_lectura', 'panel_preview')

    fieldsets = (
        # ── Sección 1: Destinatario ────────────────────────────────
        ('🎯 Destinatario — ¿A quién va esta notificación?', {
            'fields': ('cliente_id', 'nivel_destinatario'),
            'description': mark_safe(
                '<div style="background:#eff6ff;border-left:4px solid #3b82f6;'
                'padding:14px 18px;border-radius:8px;margin-bottom:10px;font-size:13px;">'
                '<strong>Elige UNO de estos modos:</strong><br><br>'
                '👤 <strong>Solo cliente_id</strong> → notificación personal para ese cliente<br>'
                '🎯 <strong>Solo nivel_destinatario</strong> → todos los clientes de ese nivel la ven<br>'
                '🌍 <strong>Ambos vacíos</strong> → notificación GLOBAL para todos los clientes<br><br>'
                '⚠️ No pongas ambos a la vez.'
                '</div>'
            ),
        }),
        # ── Sección 2: Contenido ──────────────────────────────────
        ('📝 Contenido de la Notificación', {
            'fields': ('tipo', 'titulo', 'mensaje', 'icono', 'panel_preview'),
            'description': mark_safe(
                '<div style="background:#f0fdf4;border-left:4px solid #22c55e;'
                'padding:14px 18px;border-radius:8px;margin-bottom:10px;font-size:13px;">'
                '<strong>Tipos y cuándo usarlos:</strong><br><br>'
                '🔥 <strong>promocion</strong>: para avisar de ofertas/descuentos activos<br>'
                '🎁 <strong>beneficio_ganado</strong>: cuando el cliente gana un beneficio de nivel<br>'
                '⏰ <strong>puntos_por_expirar</strong>: aviso automático de puntos a caducar<br>'
                '⭐ <strong>nivel_upgrade</strong>: cuando el cliente sube de nivel<br>'
                '✅ <strong>reserva_confirmada</strong>: confirmación de reserva<br>'
                '💰 <strong>pago_recibido</strong>: confirmación de pago + puntos ganados<br>'
                '⚠️ <strong>alerta</strong>: mensajes importantes de gestión<br><br>'
                '<strong>Ícono:</strong> usa emojis directamente (🎉 🏆 🌟 ⭐ 🔥 💎 🎁 ✅)'
                '</div>'
            ),
        }),
        # ── Sección 3: Acción ─────────────────────────────────────
        ('👆 Botón de Acción (opcional)', {
            'fields': ('accion_texto', 'accion_url'),
            'description': mark_safe(
                '<div style="background:#fefce8;border-left:4px solid #eab308;'
                'padding:14px 18px;border-radius:8px;margin-bottom:10px;font-size:13px;">'
                'Si rellenas ambos campos, el popup mostrará un botón.<br><br>'
                '<strong>Ejemplos:</strong><br>'
                '• accion_texto = "Ver oferta" | accion_url = "/habitaciones"<br>'
                '• accion_texto = "Mis puntos" | accion_url = "/fidelizacion"<br>'
                '• accion_texto = "Ver reserva" | accion_url = "/mis-reservas"'
                '</div>'
            ),
        }),
        # ── Sección 4: Control ────────────────────────────────────
        ('⚙️ Control y Prioridad', {
            'fields': ('prioridad', 'expira_en'),
            'description': mark_safe(
                '<div style="background:#fff7ed;border-left:4px solid #f97316;'
                'padding:14px 18px;border-radius:8px;margin-bottom:10px;font-size:13px;">'
                '<strong>Prioridad:</strong><br>'
                '🔴 <strong>Alta</strong>: aparece primero, popup permanente hasta que la lean<br>'
                '🔵 <strong>Normal</strong>: se muestra en orden de llegada<br>'
                '⚪ <strong>Baja</strong>: aparece al final de la lista<br><br>'
                '<strong>expira_en</strong>: fecha/hora límite — después de esta fecha '
                'la notificación no aparece en el popup (pero sí en el panel).'
                '</div>'
            ),
        }),
        # ── Sección 5: Relaciones ─────────────────────────────────
        ('🔗 Relaciones (opcionales)', {
            'fields': ('promocion_id', 'beneficio_id', 'reserva_id', 'usuario_creador_id'),
            'classes': ('collapse',),
            'description': mark_safe(
                'Vincula la notificación a una entidad específica del sistema. '
                'Normalmente se rellenan automáticamente por los signals de Django.'
            ),
        }),
        # ── Sección 6: Auditoría ──────────────────────────────────
        ('📊 Estado y Auditoría', {
            'fields': ('leida', 'fecha_creacion', 'fecha_lectura', 'fecha_envio_email'),
            'classes': ('collapse',),
        }),
    )

    # ── Columnas listado ───────────────────────────────────────────

    def destinatario_visual(self, obj):
        if obj.cliente_id:
            return format_html(
                '<div style="font-size:12px;">'
                '<span style="font-size:16px;">👤</span><br>'
                '<strong>{}</strong><br>'
                '<span style="color:#9ca3af;font-size:10px;">{}</span>'
                '</div>',
                obj.cliente_id.nombre,
                obj.cliente_id.apellido
            )
        elif obj.nivel_destinatario:
            bg, color = NIVEL_COLORS.get(obj.nivel_destinatario, ('#999', '#fff'))
            return format_html(
                '<div style="font-size:12px;text-align:center;">'
                '<span style="background:{};color:{};padding:4px 8px;border-radius:8px;font-weight:600;">'
                '🎯 {}'
                '</span>'
                '</div>',
                bg, color, obj.nivel_destinatario
            )
        return format_html(
            '<span style="background:#3b82f6;color:#fff;padding:4px 8px;'
            'border-radius:8px;font-size:11px;font-weight:600;">🌍 GLOBAL</span>'
        )
    destinatario_visual.short_description = 'Destinatario'

    def tipo_badge(self, obj):
        icons = {
            'promocion': '🔥', 'beneficio_ganado': '🎁',
            'puntos_por_expirar': '⏰', 'nivel_upgrade': '⭐',
            'reserva_confirmada': '✅', 'pago_recibido': '💰', 'alerta': '⚠️',
        }
        return format_html(
            '<span style="font-size:13px;" title="{}">{}</span>',
            obj.get_tipo_display(),
            icons.get(obj.tipo, '🔔')
        )
    tipo_badge.short_description = 'Tipo'

    def titulo_y_mensaje(self, obj):
        return format_html(
            '<div style="max-width:260px;">'
            '<strong style="font-size:12px;">{}</strong><br>'
            '<span style="color:#6b7280;font-size:10px;">{}</span>'
            '</div>',
            obj.titulo[:50],
            obj.mensaje[:70] if obj.mensaje else ''
        )
    titulo_y_mensaje.short_description = 'Contenido'

    def prioridad_badge(self, obj):
        configs = {
            'Alta':   ('#fee2e2', '#991b1b'),
            'Normal': ('#dbeafe', '#1e40af'),
            'Baja':   ('#f3f4f6', '#6b7280'),
        }
        bg, color = configs.get(obj.prioridad, ('#f3f4f6', '#6b7280'))
        return badge(obj.prioridad, bg, color)
    prioridad_badge.short_description = 'Prioridad'

    def leida_badge(self, obj):
        if obj.leida:
            return format_html('<span title="Leída">✅</span>')
        return format_html(
            '<span style="background:#dc2626;color:#fff;padding:2px 7px;'
            'border-radius:6px;font-size:10px;font-weight:700;">NUEVA</span>'
        )
    leida_badge.short_description = 'Leída'

    def expira_badge(self, obj):
        if not obj.expira_en:
            return format_html('<span style="color:#9ca3af;font-size:10px;">Sin venc.</span>')
        ahora = timezone.now()
        if obj.expira_en < ahora:
            return format_html(
                '<span style="color:#dc2626;font-size:10px;">⌛ Expirada</span>'
            )
        dias = (obj.expira_en - ahora).days
        return format_html(
            '<span style="color:#059669;font-size:10px;">⏳ {} días</span>', dias
        )
    expira_badge.short_description = 'Vence'

    def fecha_corta(self, obj):
        return obj.fecha_creacion.strftime('%d/%m %H:%M')
    fecha_corta.short_description = 'Creada'

    def panel_preview(self, obj):
        """Preview visual del popup que verá el cliente"""
        if not obj.pk:
            return format_html(
                '<div style="color:#9ca3af;font-style:italic;">Guarda para ver el preview.</div>'
            )
        prioridad_color = {
            'Alta': '#dc2626', 'Normal': '#3b82f6', 'Baja': '#9ca3af'
        }.get(obj.prioridad, '#3b82f6')

        btn_html = ''
        if obj.accion_texto:
            btn_html = (
                f'<button style="background:#3b82f6;color:#fff;border:none;padding:8px 16px;'
                f'border-radius:6px;font-size:12px;margin-top:12px;cursor:pointer;">'
                f'{obj.accion_texto}</button>'
            )

        return format_html(
            '<div style="border:3px solid {};border-radius:12px;padding:16px;'
            'max-width:340px;background:#fff;box-shadow:0 4px 12px rgba(0,0,0,0.1);">'
            '<div style="display:flex;align-items:flex-start;gap:12px;">'
            '<span style="font-size:36px;line-height:1;">{}</span>'
            '<div style="flex:1;">'
            '<div style="font-weight:700;font-size:14px;color:#111827;margin-bottom:4px;">{}</div>'
            '<div style="font-size:12px;color:#6b7280;">{}</div>'
            '</div>'
            '</div>'
            '{}'
            '</div>',
            prioridad_color,
            obj.icono or '🔔',
            obj.titulo,
            obj.mensaje or '',
            format_html(btn_html) if btn_html else ''
        )
    panel_preview.short_description = '🖼️ Preview del popup'

    actions = ['marcar_leidas', 'marcar_no_leidas']

    @admin.action(description='✅ Marcar como leídas')
    def marcar_leidas(self, request, queryset):
        count = queryset.update(leida=True, fecha_lectura=timezone.now())
        self.message_user(request, f'✅ {count} notificación(es) marcada(s) como leída(s)')

    @admin.action(description='📧 Marcar como no leídas')
    def marcar_no_leidas(self, request, queryset):
        count = queryset.update(leida=False, fecha_lectura=None)
        self.message_user(request, f'✅ {count} notificación(es) marcada(s) como no leída(s)')


# ========================================
# REPORTES
# ========================================

@admin.register(Reporte)
class ReporteAdmin(admin.ModelAdmin):
    list_display = [
        'id', 'tipo_display_badge', 'formato_badge', 'estado_badge',
        'fecha_generacion_corta', 'usuario_nombre_corto',
        'total_registros', 'tiempo_seg_badge', 'acciones_rapidas'
    ]
    list_filter = ['tipo', 'formato', 'estado', 'fecha_generacion']
    search_fields = ['tipo', 'usuario_id__nombre', 'usuario_id__email']
    readonly_fields = ['fecha_generacion', 'tiempo_seg', 'preview_archivo', 'usuario_id', 'estado']
    date_hierarchy = 'fecha_generacion'
    ordering = ['-fecha_generacion']
    list_per_page = 25

    fieldsets = (
        ('📊 Información del Reporte', {
            'fields': ('tipo', 'formato', 'estado', 'fecha_generacion', 'tiempo_seg'),
        }),
        ('📅 Rango de Fechas', {'fields': ('fecha_inicio', 'fecha_fin')}),
        ('📄 Archivo y Resultados', {
            'fields': ('preview_archivo', 'archivo', 'total_registros', 'tamanio_bytes'),
        }),
        ('👤 Usuario y Configuración', {
            'fields': ('usuario_id', 'parametros', 'mensaje_error'),
            'classes': ('collapse',),
        }),
    )

    def get_urls(self):
        urls = super().get_urls()
        custom = [
            path('generar-reporte/', self.admin_site.admin_view(self.generar_reporte_view), name='core_reporte_generar'),
            path('<int:pk>/descargar/', self.admin_site.admin_view(self.descargar_reporte_view), name='core_reporte_descargar'),
        ]
        return custom + urls

    def generar_reporte_view(self, request):
        """Vista del admin para generar reportes — llama a los servicios reales."""
        from core.reportes.servicios.reservacion_reports import ReservacionReportService
        from core.reportes.servicios.loyalty_reports import LoyaltyReportService
        from core.reportes.views import TIPOS_RESERVAS, TIPOS_FIDELIZACION
        from datetime import datetime, timedelta
        from django.conf import settings
        import time, os

        if request.method == 'POST':
            tipo             = request.POST.get('tipo', '').strip()
            formato          = request.POST.get('formato', '').strip()
            fecha_inicio_str = request.POST.get('fecha_inicio', '').strip()
            fecha_fin_str    = request.POST.get('fecha_fin', '').strip()

            try:
                fecha_inicio = (datetime.strptime(fecha_inicio_str, '%Y-%m-%d').date()
                                if fecha_inicio_str
                                else (timezone.now().date() - timedelta(days=30)))
            except ValueError:
                fecha_inicio = timezone.now().date() - timedelta(days=30)

            try:
                fecha_fin = (datetime.strptime(fecha_fin_str, '%Y-%m-%d').date()
                             if fecha_fin_str
                             else timezone.now().date())
            except ValueError:
                fecha_fin = timezone.now().date()

            reporte = Reporte.objects.create(
                tipo=tipo, formato=formato,
                fecha_inicio=fecha_inicio, fecha_fin=fecha_fin,
                usuario_id=request.user, estado='En Proceso',
            )
            inicio = time.time()

            try:
                if tipo in TIPOS_RESERVAS:
                    service = ReservacionReportService()
                elif tipo in TIPOS_FIDELIZACION:
                    service = LoyaltyReportService()
                else:
                    raise ValueError(f"Tipo no soportado: {tipo}")

                resultado = service.generar_reporte(
                    tipo=tipo, formato=formato,
                    fecha_inicio=fecha_inicio, fecha_fin=fecha_fin,
                )

                tiempo = round(time.time() - inicio, 2)

                archivo_relativo        = resultado.get('archivo')
                reporte.estado          = 'Generado'
                reporte.total_registros = resultado.get('total_registros', 0)
                reporte.tiempo_seg      = tiempo

                if archivo_relativo:
                    reporte.archivo = archivo_relativo
                    ruta_abs = os.path.join(settings.MEDIA_ROOT, archivo_relativo)
                    if os.path.exists(ruta_abs):
                        reporte.tamanio_bytes = os.path.getsize(ruta_abs)

                reporte.save()
                messages.success(
                    request,
                    f'✅ Reporte "{tipo}" generado en {tiempo}s — '
                    f'{reporte.total_registros} registros'
                )
                return redirect('/admin/core/reporte/')

            except Exception as e:
                reporte.estado        = 'Error'
                reporte.mensaje_error = str(e)
                reporte.save()
                messages.error(request, f'❌ Error al generar reporte: {e}')
                return redirect('/admin/core/reporte/generar-reporte/')

        context = {
            'title':        'Generar Nuevo Reporte',
            'has_permission': True,
            'opts':         self.model._meta,
            'tipos_reportes': {
                'Reservaciones': [
                    ('reservas_diarias',       'Reservas Diarias'),
                    ('reservas_mensuales',      'Reservas Mensuales'),
                    ('reservas_estado',         'Reservas por Estado'),
                    ('reservas_habitacion',     'Reservas por Habitación'),
                    ('ingresos_reservas',       'Ingresos por Reservas'),
                    ('ocupacion_habitaciones',  'Ocupación de Habitaciones'),
                    ('cancelaciones',           'Análisis de Cancelaciones'),
                ],
                'Fidelización': [
                    ('miembros_activos',        'Miembros Activos'),
                    ('distribucion_puntos',     'Distribución de Puntos'),
                    ('distribucion_niveles',    'Distribución por Niveles'),
                    ('canjes_realizados',       'Canjes Realizados'),
                    ('actividad_miembros',      'Actividad de Miembros'),
                    ('puntos_por_caducar',      'Puntos por Caducar'),
                    ('rendimiento_programa',    'Rendimiento del Programa'),
                ],
            },
            'formatos': Reporte.FORMATO_CHOICES,
        }
        return render(request, 'admin/core/generar_reporte.html', context)

    def descargar_reporte_view(self, request, pk):
        reporte = self.get_object(request, pk)
        if not reporte or not reporte.archivo:
            messages.error(request, '❌ Archivo no disponible')
            return redirect('/admin/core/reporte/')
        try:
            return FileResponse(reporte.archivo.open('rb'), as_attachment=True, filename=reporte.archivo.name.split('/')[-1])
        except Exception as e:
            messages.error(request, f'❌ Error al descargar: {e}')
            return redirect(f'/admin/core/reporte/{pk}/change/')

    def tipo_display_badge(self, obj):
        return format_html('<span style="font-size:12px;">📊 {}</span>', obj.get_tipo_display()[:30])
    tipo_display_badge.short_description = 'Tipo'

    def formato_badge(self, obj):
        colors = {'pdf': '#e53e3e', 'excel': '#38a169', 'json': '#3182ce'}
        color = colors.get(obj.formato, '#718096')
        return format_html(
            '<span style="background:{};color:#fff;padding:4px 10px;border-radius:12px;font-size:11px;font-weight:600;">{}</span>',
            color, obj.formato.upper()
        )
    formato_badge.short_description = 'Formato'

    def estado_badge(self, obj):
        configs = {
            'Generado':   ('#c6f6d5', '#38a169', '✅'),
            'En Proceso': ('#fef5e7', '#d69e2e', '⏳'),
            'Error':      ('#fed7d7', '#e53e3e', '❌'),
        }
        bg, color, icon = configs.get(obj.estado, ('#e2e8f0', '#718096', '❓'))
        return format_html(
            '<span style="background:{};color:{};padding:5px 12px;border-radius:14px;font-size:11px;font-weight:600;">{} {}</span>',
            bg, color, icon, obj.estado
        )
    estado_badge.short_description = 'Estado'

    def fecha_generacion_corta(self, obj):
        return obj.fecha_generacion.strftime('%d/%m/%Y %H:%M') if obj.fecha_generacion else '—'
    fecha_generacion_corta.short_description = 'Generado'

    def usuario_nombre_corto(self, obj):
        return format_html('<span>👤 {}</span>', obj.usuario_id.nombre[:20]) if obj.usuario_id else format_html('<span style="color:#a0aec0;">Sistema</span>')
    usuario_nombre_corto.short_description = 'Usuario'

    def tiempo_seg_badge(self, obj):
        if not obj.tiempo_seg:
            return '—'
        t = float(obj.tiempo_seg)
        color = '#38a169' if t < 1 else '#d69e2e' if t < 5 else '#e53e3e'
        return format_html('<span style="color:{};font-weight:600;">⚡ {}s</span>', color, t)
    tiempo_seg_badge.short_description = 'Tiempo'

    def acciones_rapidas(self, obj):
        if obj.archivo:
            return format_html(
                '<a href="/admin/core/reporte/{}/descargar/" style="background:#3182ce;color:#fff;'
                'padding:4px 8px;border-radius:4px;text-decoration:none;font-size:11px;">📥</a>',
                obj.id
            )
        return '—'
    acciones_rapidas.short_description = 'Acciones'

    def preview_archivo(self, obj):
        if not obj.archivo:
            return format_html('<div style="padding:16px;background:#fed7d7;color:#e53e3e;border-radius:8px;text-align:center;">❌ Sin archivo generado</div>')
        return format_html(
            '<div style="padding:14px;background:#e6fffa;border:2px solid #38a169;border-radius:8px;">'
            '<p style="margin:0;"><strong>✅ Archivo disponible</strong></p>'
            '<a href="/admin/core/reporte/{}/descargar/" style="display:inline-block;background:#38a169;'
            'color:#fff;padding:10px 20px;margin-top:10px;border-radius:6px;text-decoration:none;font-weight:600;">📥 Descargar</a>'
            '</div>',
            obj.id
        )
    preview_archivo.short_description = 'Archivo'

    change_list_template = "admin/core/reporte_change_list_jazzmin.html"

    def changelist_view(self, request, extra_context=None):
        extra_context = extra_context or {}
        extra_context['show_generar_button'] = True
        extra_context['generar_url'] = '/admin/core/reporte/generar-reporte/'
        return super().changelist_view(request, extra_context)

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('usuario_id')

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_add_permission(self, request):
        return False