export const debugNotifications = () => {
    console.log('🔍 =================================');
    console.log('🔍 DEBUG: ESTADO DE NOTIFICACIONES');
    console.log('🔍 =================================');
    
    // 1. Token de autenticación
    const token = localStorage.getItem('access_token');
    console.log('1️⃣ Token presente:', token ? '✅ SÍ' : '❌ NO');
    
    if (token) {
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            console.log('   - Usuario:', payload.nombre);
            console.log('   - Email:', payload.email);
            console.log('   - Cliente ID:', payload.cliente_id);
        } catch (e) {
            console.log('   ❌ Error al decodificar token');
        }
    }
    
    // 2. Notificaciones vistas
    const vistas = localStorage.getItem('notificaciones_vistas');
    console.log('\n2️⃣ Notificaciones vistas:', vistas || '[]');
    
    if (vistas) {
        try {
            const array = JSON.parse(vistas);
            console.log(`   - Total vistas: ${array.length}`);
            console.log('   - IDs:', array);
        } catch (e) {
            console.log('   ❌ Error al parsear notificaciones vistas');
        }
    }
    
    // 3. Última actividad
    const lastActivity = localStorage.getItem('last_activity');
    if (lastActivity) {
        const diff = Date.now() - parseInt(lastActivity);
        console.log(`\n3️⃣ Última actividad: hace ${Math.floor(diff / 1000)} segundos`);
    }
    
    // 4. Endpoints configurados
    console.log('\n4️⃣ Configuración API:');
    console.log('   - Base URL:', import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000');
    console.log('   - Endpoint notificaciones: /api/notificaciones/');
    
    console.log('\n🔍 =================================\n');
};

/**
 * LIMPIAR NOTIFICACIONES VISTAS
 * 
 * Ejecuta en la consola:
 * window.limpiarNotificacionesVistas()
 */
export const limpiarNotificacionesVistas = () => {
    localStorage.removeItem('notificaciones_vistas');
    console.log('✅ Notificaciones vistas limpiadas');
    console.log('🔄 Recarga la página para ver popups de nuevo');
};

/**
 * FORZAR RECARGA DE NOTIFICACIONES
 * 
 * Ejecuta en la consola:
 * window.forzarRecargaNotificaciones()
 */
export const forzarRecargaNotificaciones = async () => {
    const token = localStorage.getItem('access_token');
    
    if (!token) {
        console.error('❌ No hay sesión activa');
        return;
    }
    
    console.log('🔄 Forzando recarga de notificaciones...');
    
    try {
        const baseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
        const response = await fetch(`${baseUrl}/api/notificaciones/?no_leidas=true`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            console.error('❌ Error:', response.status, response.statusText);
            return;
        }
        
        const data = await response.json();
        
        console.log('✅ Notificaciones obtenidas:', {
            total: data.length,
            noLeidas: data.filter(n => !n.leida).length,
            notificaciones: data.map(n => ({
                id: n.id,
                titulo: n.titulo,
                tipo: n.tipo,
                leida: n.leida,
                fecha: n.fecha_creacion,
                prioridad: n.prioridad
            }))
        });
        
        return data;
    } catch (error) {
        console.error('❌ Error al obtener notificaciones:', error);
    }
};

// Exponer funciones globalmente para debugging
if (typeof window !== 'undefined') {
    window.debugNotifications = debugNotifications;
    window.limpiarNotificacionesVistas = limpiarNotificacionesVistas;
    window.forzarRecargaNotificaciones = forzarRecargaNotificaciones;
}

export default {
    debugNotifications,
    limpiarNotificacionesVistas,
    forzarRecargaNotificaciones
};