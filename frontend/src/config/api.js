// No usamos IP ni http aquí.
// Siempre usamos rutas relativas para que Netlify haga el proxy.

export const API_BASE_URL = '';

export const API_ENDPOINTS = {
    // ========================================
    // AUTENTICACIÓN
    // ========================================
    LOGIN: '/api/auth/login/',
    REFRESH: '/api/auth/refresh/',

    // VERIFICACIÓN DE EMAIL
    VERIFICAR_EMAIL: (token) => `/api/auth/verificar-email/${token}/`,
    REENVIAR_VERIFICACION: '/api/auth/reenviar-verificacion/',

    // RECUPERACIÓN DE CONTRASEÑA
    SOLICITAR_RECUPERACION: '/api/auth/solicitar-recuperacion/',
    RESTABLECER_CONTRASENA: '/api/auth/restablecer-contrasena/',
    VERIFICAR_TOKEN_RECUPERACION: '/api/auth/verificar-token-recuperacion/',

    // ========================================
    // CLIENTES Y USUARIOS
    // ========================================
    CLIENTES: '/api/clientes/',
    CLIENTES_REGISTRO: '/api/clientes/registro/',
    CLIENTES_ACTIVAR_FIDELIZACION: '/api/clientes/activar-fidelizacion/',
    USUARIOS: '/api/usuarios/',

    // ========================================
    // HABITACIONES
    // ========================================
    HABITACIONES: '/api/habitaciones/',
    CATEGORIAS_HABITACION: '/api/categorias-habitacion/',

    // ========================================
    // RESERVAS
    // ========================================
    RESERVAS: '/api/reservas/',

    // ========================================
    // PAGOS
    // ========================================
    PAGOS: '/api/pagos/',
    PAGOS_CONFIRMAR: (id) => `/api/pagos/${id}/confirmar-pago/`,
    DETALLES_PAGO: '/api/detalles-pago/',
    METODOS_PAGO: '/api/metodos-pago/',

    // ========================================
    // STRIPE
    // ========================================
    STRIPE_PUBLIC_KEY: '/api/stripe/public-key/',
    STRIPE_CREAR_PAYMENT_INTENT: '/api/stripe/crear-payment-intent/',
    STRIPE_CONFIRMAR_PAGO: '/api/stripe/confirmar-pago/',

    // ========================================
    // FIDELIZACIÓN - TARJETAS
    // ========================================
    TARJETAS_FIDELIDAD: '/api/tarjetas-fidelidad/',
    TARJETAS_FIDELIDAD_ME: '/api/tarjetas-fidelidad/me/',
    TARJETAS_FIDELIDAD_ESTADISTICAS: (id) =>
        `/api/tarjetas-fidelidad/${id}/estadisticas/`,

    // ========================================
    // FIDELIZACIÓN - PUNTOS Y CANJEOS
    // ========================================
    FIDELIZACION_ESTADO_PUNTOS: '/api/fidelizacion/estado-puntos/',
    FIDELIZACION_SIMULAR_RESERVA: '/api/fidelizacion/simular-reserva/',
    ACUMULACION_PUNTOS: '/api/acumulacion-puntos/',
    ACUMULACION_PUNTOS_PROXIMOS_EXPIRAR:
        '/api/acumulacion-puntos/proximos-a-expirar/',
    CANJEOS: '/api/canjeos/',
    CANJEOS_CANJEAR_RESERVA: '/api/canjeos/canjear-reserva/',

    // ========================================
    // FIDELIZACIÓN - CONFIGURACIÓN Y BENEFICIOS
    // ========================================
    CONFIGURACION_FIDELIDAD: '/api/configuracion-fidelidad/',
    BONOS: '/api/bonos/',
    BENEFICIOS_NIVEL: '/api/beneficios-nivel/',
    BENEFICIOS_ME: '/api/beneficios/me/',
    BENEFICIOS_CALCULAR_PRECIO: '/api/beneficios/calcular-precio/',
    REGLAS_BENEFICIO: '/api/reglas-beneficio/',

    // ========================================
    // PROMOCIONES INSTANTÁNEAS
    // ========================================
    PROMOCIONES_INSTANTANEAS: '/api/promociones-instantaneas/',
    APLICACIONES_PROMOCION: '/api/aplicaciones-promocion/',

    // ========================================
    // NOTIFICACIONES
    // ========================================
    NOTIFICACIONES: '/api/notificaciones/',
    NOTIFICACIONES_MARCAR_LEIDA: (id) =>
        `/api/notificaciones/${id}/marcar-leida/`,
    NOTIFICACIONES_MARCAR_TODAS_LEIDAS:
        '/api/notificaciones/marcar-todas-leidas/',

    // ========================================
    // REPORTES
    // ========================================
    REPORTES: '/api/reportes/',
};

// ========================================
// HELPERS PARA CONSTRUIR URLs DINÁMICAS
// ========================================

export const buildUrl = (endpoint, params = {}) => {
    let url = `${API_BASE_URL}${endpoint}`;
    const queryParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== '') {
            queryParams.append(key, value);
        }
    });

    const queryString = queryParams.toString();
    return queryString ? `${url}?${queryString}` : url;
};

