// src/components/Notificaciones/NotificationProvider.jsx
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { API_BASE_URL, API_ENDPOINTS } from '../../config/api';

const NotificationContext = createContext();

export const useNotifications = () => {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error('useNotifications debe usarse dentro de NotificationProvider');
    }
    return context;
};

export const NotificationProvider = ({ children }) => {
    const [notificaciones, setNotificaciones] = useState([]);
    const [noLeidas, setNoLeidas] = useState(0);
    const [popupsActivos, setPopupsActivos] = useState([]);

    // ✅ Ref inicializada como array vacío garantizado
    const notificacionesVistasRef = useRef([]);

    // ✅ Cargar desde localStorage al montar + limpiar IDs con más de 24h
    useEffect(() => {
        try {
            // Cargar IDs vistos
            const guardadas = localStorage.getItem('notificaciones_vistas');
            const ids = guardadas ? JSON.parse(guardadas) : [];

            // Cargar timestamps de cuándo se vio cada ID
            const timestampsRaw = localStorage.getItem('notificaciones_timestamps');
            const timestamps = timestampsRaw ? JSON.parse(timestampsRaw) : {};

            const ahora = Date.now();
            const VEINTICUATRO_HORAS = 24 * 60 * 60 * 1000;

            // Filtrar IDs que tienen menos de 24h — los viejos se eliminan
            const idsFiltrados = ids.filter(id => {
                const ts = timestamps[id];
                if (!ts) return false; // Si no tiene timestamp, eliminar
                return (ahora - ts) < VEINTICUATRO_HORAS;
            });

            // Limpiar timestamps de IDs eliminados
            const timestampsFiltrados = {};
            idsFiltrados.forEach(id => {
                timestampsFiltrados[id] = timestamps[id];
            });

            // Guardar versión limpia
            notificacionesVistasRef.current = idsFiltrados;
            localStorage.setItem('notificaciones_vistas', JSON.stringify(idsFiltrados));
            localStorage.setItem('notificaciones_timestamps', JSON.stringify(timestampsFiltrados));

        } catch (e) {
            console.error('Error al cargar notificaciones vistas:', e);
            notificacionesVistasRef.current = [];
        }
    }, []);

    // ✅ BUG FIX 1: Limpiar popups y estado cuando el usuario cierra sesión
    useEffect(() => {
        const interval = setInterval(() => {
            if (!localStorage.getItem('access_token')) {
                setNotificaciones([]);
                setNoLeidas(0);
                setPopupsActivos([]);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    // ✅ Sin dependencias → nunca se recrea → intervalo siempre estable
    const fetchNotificaciones = useCallback(async () => {
        const token = localStorage.getItem('access_token');
        if (!token) return;

        try {
            const response = await fetch(
                `${API_BASE_URL}${API_ENDPOINTS.NOTIFICACIONES}`,
                {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            if (!response.ok) {
                console.warn('⚠️ Respuesta no OK:', response.status);
                return;
            }

            const data = await response.json();
            const vistas = notificacionesVistasRef.current;

            // ✅ BUG FIX 2: Solo mostrar popup si:
            //   - NO está marcada como leída en el servidor (leida: false)
            //   - NO ha sido vista localmente antes (no está en el ref)
            const nuevas = data.filter(notif =>
                !notif.leida && !vistas.includes(notif.id)
            );

            if (nuevas.length > 0) {
                setPopupsActivos(prev => {
                    const idsActivos = prev.map(p => p.id);
                    const sinDuplicados = nuevas.filter(n => !idsActivos.includes(n.id));
                    const nuevosPopups = sinDuplicados.map(notif => ({
                        ...notif,
                        mostrarDesde: Date.now(),
                        duracion: 120000 // 2 minutos
                    }));
                    return [...prev, ...nuevosPopups];
                });

                // Guardar IDs nuevos en ref y localStorage con timestamp
                const nuevosIds = nuevas.map(n => n.id);
                const actualizados = [...new Set([...vistas, ...nuevosIds])].slice(-500);
                notificacionesVistasRef.current = actualizados;
                localStorage.setItem('notificaciones_vistas', JSON.stringify(actualizados));

                // ✅ Guardar timestamp de cuándo se vio cada ID (para limpieza de 24h)
                try {
                    const tsRaw = localStorage.getItem('notificaciones_timestamps');
                    const timestamps = tsRaw ? JSON.parse(tsRaw) : {};
                    const ahora = Date.now();
                    nuevosIds.forEach(id => { timestamps[id] = ahora; });
                    localStorage.setItem('notificaciones_timestamps', JSON.stringify(timestamps));
                } catch (e) {}

                // Reproducir sonido
                try {
                    const audio = new Audio('/notification-sound.mp3');
                    audio.volume = 0.5;
                    audio.play().catch(() => {});
                } catch (e) {}
            }

            setNotificaciones(data);
            setNoLeidas(data.filter(n => !n.leida).length);

        } catch (error) {
            console.error('❌ Error al obtener notificaciones:', error);
        }
    }, []); // Sin dependencias → estable para siempre

    // Auto-ocultar popups cuando caducan
    useEffect(() => {
        const interval = setInterval(() => {
            const ahora = Date.now();
            setPopupsActivos(prev =>
                prev.filter(popup => (ahora - popup.mostrarDesde) < popup.duracion)
            );
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    // ✅ Polling cada 5 segundos — estable porque fetchNotificaciones no cambia
    useEffect(() => {
        const token = localStorage.getItem('access_token');
        if (!token) return;

        fetchNotificaciones();

        const interval = setInterval(() => {
            if (localStorage.getItem('access_token')) {
                fetchNotificaciones();
            }
        }, 5000);

        return () => clearInterval(interval);
    }, [fetchNotificaciones]);

    // Sincronización entre pestañas (login / logout)
    useEffect(() => {
        const handleStorageChange = (e) => {
            if (e.key === 'access_token') {
                if (e.newValue) {
                    fetchNotificaciones();
                } else {
                    setNotificaciones([]);
                    setNoLeidas(0);
                    setPopupsActivos([]);
                }
            }
        };
        window.addEventListener('storage', handleStorageChange);
        return () => window.removeEventListener('storage', handleStorageChange);
    }, [fetchNotificaciones]);

    // ✅ Marcar como leída y cerrar popup automáticamente
    const marcarLeida = async (id) => {
        const token = localStorage.getItem('access_token');
        if (!token) return;

        try {
            const url = `${API_BASE_URL}${API_ENDPOINTS.NOTIFICACIONES_MARCAR_LEIDA(id)}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (response.ok) {
                setNotificaciones(prev =>
                    prev.map(n => n.id === id ? { ...n, leida: true } : n)
                );
                setNoLeidas(prev => Math.max(0, prev - 1));
                setPopupsActivos(prev => prev.filter(p => p.id !== id));
            } else {
                console.error(`❌ Error al marcar notificación ${id}: ${response.status}`);
            }
        } catch (error) {
            console.error('❌ Error al marcar notificación:', error);
        }
    };

    // Cerrar popup sin marcar como leída
    const cerrarPopup = (id) => {
        setPopupsActivos(prev => prev.filter(p => p.id !== id));
    };

    // Marcar todas como leídas
    const marcarTodasLeidas = async () => {
        const token = localStorage.getItem('access_token');
        if (!token) return;

        try {
            const url = `${API_BASE_URL}${API_ENDPOINTS.NOTIFICACIONES_MARCAR_TODAS_LEIDAS}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (response.ok) {
                setNotificaciones(prev => prev.map(n => ({ ...n, leida: true })));
                setPopupsActivos([]);
                setNoLeidas(0);
            } else {
                console.error(`❌ Error al marcar todas como leídas: ${response.status}`);
            }
        } catch (error) {
            console.error('❌ Error al marcar todas:', error);
        }
    };

    const value = {
        notificaciones,
        noLeidas,
        popupsActivos,
        cerrarPopup,
        marcarLeida,
        marcarTodasLeidas,
        refetch: fetchNotificaciones,
        verificarAhora: () => {
            if (localStorage.getItem('access_token')) {
                fetchNotificaciones();
            }
        }
    };

    return (
        <NotificationContext.Provider value={value}>
            {children}
        </NotificationContext.Provider>
    );
};