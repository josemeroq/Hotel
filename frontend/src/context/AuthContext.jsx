import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { jwtDecode } from 'jwt-decode';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const TIMEOUT_INACTIVIDAD    = 30 * 60 * 1000; // 30 min
  const INTERVALO_VERIFICACION = 60 * 1000;       // revisar token expirado cada 1 min
  // Throttle reducido: reiniciar timer si no hubo actividad en los últimos 5 segundos
  // (antes era 60s — demasiado agresivo, podía perderse actividad real)
  const THROTTLE_ACTIVIDAD = 5 * 1000;

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [user, setUser]             = useState(null);

  const userRef            = useRef(null);
  const timeoutRef         = useRef(null);
  const ultimoThrottleRef  = useRef(0);
  // Guardar isLoggedIn en ref para usarlo dentro de callbacks sin re-crear funciones
  const isLoggedInRef      = useRef(false);

  useEffect(() => { userRef.current   = user;        }, [user]);
  useEffect(() => { isLoggedInRef.current = isLoggedIn; }, [isLoggedIn]);

  const leerDatosGuardados = useCallback(() => {
    try {
      const raw = localStorage.getItem('user_data');
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }, []);

  const cerrarSesion = useCallback((motivo = 'manual') => {
    const userId = userRef.current?.id;

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('last_activity');
    localStorage.removeItem('notificaciones_vistas');
    localStorage.removeItem('user_data');
    localStorage.removeItem('recordarme');
    if (userId) localStorage.removeItem(`carrito_${userId}`);

    if (motivo !== 'manual') {
      sessionStorage.setItem('sesion_cerrada_motivo', motivo);
    }

    setIsLoggedIn(false);
    setUser(null);
  }, []);

  // ── Reiniciar timer de inactividad ─────────────────────────────────────────
  const reiniciarTimerInactividad = useCallback(() => {
    const recordarme = localStorage.getItem('recordarme') === 'true';
    if (recordarme) return; // sesión permanente → nunca expira por inactividad

    // Limpiar timer anterior siempre antes de crear uno nuevo
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    // Solo programar si hay sesión activa
    if (!localStorage.getItem('access_token')) return;

    timeoutRef.current = setTimeout(() => {
      const aun_recordarme = localStorage.getItem('recordarme') === 'true';
      const token          = localStorage.getItem('access_token');
      if (!aun_recordarme && token && isLoggedInRef.current) {
        cerrarSesion('inactividad');
      }
    }, TIMEOUT_INACTIVIDAD);
  }, [TIMEOUT_INACTIVIDAD, cerrarSesion]);

  // ── Verificar que el token JWT no haya expirado ────────────────────────────
  const verificarSesion = useCallback(() => {
    const token = localStorage.getItem('access_token');

    if (!token) {
      setIsLoggedIn(false);
      setUser(null);
      return false;
    }

    try {
      const decoded = jwtDecode(token);

      if (decoded.exp * 1000 < Date.now()) {
        cerrarSesion('token_expirado');
        return false;
      }

      setIsLoggedIn(true);

      const datosGuardados = leerDatosGuardados();
      const mismoUsuario   = datosGuardados?.id === decoded.user_id;

      setUser({
        id:                 decoded.user_id,
        email:              decoded.email,
        rol:                decoded.rol,
        cliente_id:         decoded.cliente_id,
        nombre:             (mismoUsuario && datosGuardados?.nombre)   ? datosGuardados.nombre   : decoded.nombre,
        apellido:           (mismoUsuario && datosGuardados?.apellido) ? datosGuardados.apellido : decoded.apellido,
        tiene_fidelizacion: mismoUsuario
          ? (datosGuardados?.tiene_fidelizacion ?? decoded.tiene_fidelizacion)
          : decoded.tiene_fidelizacion,
      });

      return true;
    } catch {
      cerrarSesion();
      return false;
    }
  }, [leerDatosGuardados, cerrarSesion]);

  // ── Iniciar sesión ─────────────────────────────────────────────────────────
  const iniciarSesion = useCallback((token, userData, recordarme = false) => {
    localStorage.setItem('access_token', token);
    localStorage.setItem('recordarme',   recordarme.toString());

    try {
      const datosGuardados = JSON.parse(localStorage.getItem('user_data') || 'null');

      if (datosGuardados && datosGuardados.id === userData.id) {
        const datosFinales = {
          ...userData,
          nombre:             datosGuardados.nombre             || userData.nombre,
          apellido:           datosGuardados.apellido           || userData.apellido,
          tiene_fidelizacion: datosGuardados.tiene_fidelizacion ?? userData.tiene_fidelizacion,
        };
        localStorage.setItem('user_data', JSON.stringify(datosFinales));
        setIsLoggedIn(true);
        setUser(datosFinales);
      } else {
        localStorage.setItem('user_data', JSON.stringify(userData));
        setIsLoggedIn(true);
        setUser(userData);
      }
    } catch {
      localStorage.setItem('user_data', JSON.stringify(userData));
      setIsLoggedIn(true);
      setUser(userData);
    }

    reiniciarTimerInactividad();
  }, [reiniciarTimerInactividad]);

  const actualizarUsuario = useCallback((datosActualizados) => {
    setUser(prev => {
      if (!prev) return null;
      const actualizado = { ...prev, ...datosActualizados };
      localStorage.setItem('user_data', JSON.stringify(actualizado));
      return actualizado;
    });
  }, []);

  const actualizarFidelizacion = useCallback((tieneFidelizacion) => {
    setUser(prev => {
      if (!prev) return null;
      const actualizado = { ...prev, tiene_fidelizacion: tieneFidelizacion };
      localStorage.setItem('user_data', JSON.stringify(actualizado));
      return actualizado;
    });
  }, []);

  // ── Al montar: verificar sesión existente y arrancar timer ─────────────────
  useEffect(() => {
    const activa = verificarSesion();
    if (activa) reiniciarTimerInactividad();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // solo al montar

  // ── Sincronizar sesión entre pestañas ──────────────────────────────────────
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'access_token' || e.key === null) {
        verificarSesion();
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [verificarSesion]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (isLoggedInRef.current) verificarSesion();
    }, INTERVALO_VERIFICACION);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // sin dependencias — usa ref para leer isLoggedIn

  useEffect(() => {
    if (!isLoggedIn) return;

    const eventos = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click', 'mousemove'];

    const handler = () => {
      const ahora = Date.now();
      if (ahora - ultimoThrottleRef.current > THROTTLE_ACTIVIDAD) {
        ultimoThrottleRef.current = ahora;
        reiniciarTimerInactividad();
      }
    };

    eventos.forEach(e => window.addEventListener(e, handler, { passive: true }));
    return () => eventos.forEach(e => window.removeEventListener(e, handler));
  }, [isLoggedIn, reiniciarTimerInactividad, THROTTLE_ACTIVIDAD]);

  // ── Limpiar timer al desmontar ─────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const value = {
    isLoggedIn,
    user,
    iniciarSesion,
    cerrarSesion,
    verificarSesion,
    actualizarFidelizacion,
    actualizarUsuario,
    actualizarActividad: reiniciarTimerInactividad,
    esFidelizado: user?.tiene_fidelizacion || false,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};