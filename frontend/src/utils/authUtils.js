const API_URL = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'access_token';
const REFRESH_KEY = 'refresh_token';
const LAST_ACTIVITY_KEY = 'lastActivity';
const TIMEOUT_DURATION = 60 * 60 * 1000; // 60 minutos (antes 15 minutos)

// ============================================================================
// MANEJO DE TOKENS
// ============================================================================

/**
 * Guardar tokens en localStorage
 */
export const setTokens = (access, refresh) => {
    localStorage.setItem(TOKEN_KEY, access);
    if (refresh) {
        localStorage.setItem(REFRESH_KEY, refresh);
    }
    updateLastActivity();
};

/**
 * Obtener access token
 */
export const getAccessToken = () => localStorage.getItem(TOKEN_KEY);

/**
 * Obtener refresh token
 */
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);

/**
 * Limpiar todos los tokens
 */
export const clearTokens = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    localStorage.removeItem('user');
};

/**
 * Verificar si hay sesión activa
 */
export const isAuthenticated = () => {
    return !!getAccessToken();
};

// ============================================================================
// MANEJO DE ACTIVIDAD Y TIMEOUT
// ============================================================================

/**
 * Actualizar última actividad
 */
export const updateLastActivity = () => {
    localStorage.setItem(LAST_ACTIVITY_KEY, Date.now().toString());
};

/**
 * Verificar si la sesión ha expirado por inactividad
 */
export const checkSessionTimeout = () => {
    const lastActivity = localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!lastActivity) {
        // Si no hay actividad registrada, actualizar ahora
        updateLastActivity();
        return false;
    }
    
    const timeSinceLastActivity = Date.now() - parseInt(lastActivity);
    return timeSinceLastActivity > TIMEOUT_DURATION;
};

// ============================================================================
// VERIFICACIÓN Y REFRESH DE TOKENS
// ============================================================================

/**
 * Verificar si un token JWT está expirado
 */
export const isTokenExpired = (token) => {
    if (!token) return true;

    try {
        // Decodificar el payload del JWT
        const payload = JSON.parse(atob(token.split('.')[1]));
        const exp = payload.exp * 1000; // Convertir a milisegundos
        
        // Agregar un margen de 30 segundos para evitar race conditions
        return Date.now() >= (exp - 30000);
    } catch (error) {
        console.error('Error al decodificar token:', error);
        return true;
    }
};

/**
 * Refrescar el access token usando el refresh token
 */
export const refreshAccessToken = async () => {
    const refreshToken = getRefreshToken();
    
    if (!refreshToken) {
        console.log('No hay refresh token disponible');
        return null;
    }

    try {
        console.log('🔄 Intentando refrescar token...');
        
        const response = await fetch('/api/token/refresh/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ refresh: refreshToken }),
        });

        if (response.ok) {
            const data = await response.json();
            
            // Guardar el nuevo access token
            localStorage.setItem(TOKEN_KEY, data.access);
            if (data.refresh) {
                localStorage.setItem(REFRESH_KEY, data.refresh);
            }
            
            updateLastActivity();
            console.log('✅ Token refrescado exitosamente');
            return data.access;
        } else {
            console.log('❌ Error al refrescar token:', response.status);
            clearTokens();
            return null;
        }
    } catch (error) {
        console.error('❌ Error en refreshAccessToken:', error);
        clearTokens();
        return null;
    }
};

/**
 * Obtener un token válido (refresca automáticamente si está expirado)
 */
export const getValidToken = async () => {
    let token = getAccessToken();
    
    // Si no hay token, retornar null
    if (!token) {
        console.log('⚠️ No hay token disponible');
        return null;
    }

    // Si el token está expirado, intentar refrescarlo
    if (isTokenExpired(token)) {
        console.log('⏰ Token expirado, refrescando...');
        token = await refreshAccessToken();
        
        if (!token) {
            console.log('❌ No se pudo refrescar el token');
            return null;
        }
    }

    // Verificar timeout de sesión (COMENTADO TEMPORALMENTE PARA DEBUG)
    // DESCOMENTAR DESPUÉS DE RESOLVER EL PROBLEMA
    /*
    if (checkSessionTimeout()) {
        console.log('⏱️ Sesión expirada por inactividad');
        clearTokens();
        return null;
    }
    */

    // Actualizar actividad
    updateLastActivity();
    
    return token;
};

// ============================================================================
// FETCH AUTENTICADO
// ============================================================================

/**
 * Realizar fetch con autenticación automática
 * Maneja refresh de tokens y reintentos en caso de 401
 */
export const authenticatedFetch = async (url, options = {}) => {
    // 1. Obtener token válido (refresca si es necesario)
    let token = await getValidToken();
    
    if (!token) {
        throw new Error('No hay sesión activa. Por favor, inicia sesión.');
    }

    // 2. Preparar headers
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers,
        'Authorization': `Bearer ${token}`
    };

    // 3. Realizar la petición
    let response = await fetch(url, {
        ...options,
        headers
    });

    // 4. Si recibimos 401, intentar refrescar token UNA VEZ más
    if (response.status === 401) {
        console.log('🔄 Recibido 401, intentando refrescar token...');
        
        token = await refreshAccessToken();
        
        if (token) {
            // Reintentar con el nuevo token
            console.log('🔄 Reintentando petición con nuevo token...');
            response = await fetch(url, {
                ...options,
                headers: {
                    ...headers,
                    'Authorization': `Bearer ${token}`
                }
            });
        } else {
            console.log('❌ No se pudo refrescar el token, sesión expirada');
            clearTokens();
            throw new Error('Tu sesión ha expirado. Por favor, inicia sesión nuevamente.');
        }
    }

    return response;
};

// ============================================================================
// LOGIN Y LOGOUT
// ============================================================================

/**
 * Login y guardar tokens
 */
export const login = async (email, password) => {
    try {
        const response = await fetch('/api/token/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Credenciales inválidas');
        }

        const data = await response.json();
        
        // Guardar tokens
        setTokens(data.access, data.refresh);
        
        // Guardar información del usuario si está disponible
        if (data.user) {
            localStorage.setItem('user', JSON.stringify(data.user));
        }

        console.log('✅ Login exitoso');
        return data;
    } catch (error) {
        console.error('❌ Error en login:', error);
        throw error;
    }
};

/**
 * Logout y limpiar sesión
 */
export const logout = () => {
    clearTokens();
    console.log('👋 Sesión cerrada');
};

// ============================================================================
// UTILIDADES
// ============================================================================

/**
 * Obtener información del usuario del token
 */
export const getUserFromToken = (token) => {
    if (!token) return null;
    
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return {
            user_id: payload.user_id,
            email: payload.email,
            nombre: payload.nombre,
            rol: payload.rol,
            cliente_id: payload.cliente_id
        };
    } catch (error) {
        console.error('Error al decodificar token:', error);
        return null;
    }
};

/**
 * Verificar si el usuario tiene un rol específico
 */
export const hasRole = (role) => {
    const token = getAccessToken();
    if (!token) return false;
    
    const user = getUserFromToken(token);
    return user?.rol === role;
};