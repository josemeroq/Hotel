import React, { useState, useEffect, useCallback } from "react";
import Header from "../components/Header";
import { useNavigate } from "react-router-dom";
import { authenticatedFetch } from '../utils/authUtils';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { jwtDecode } from 'jwt-decode';
import Alert from '../components/Alert';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

export default function Habitaciones() {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const { carrito, agregarAlCarrito: agregarAlCarritoGlobal, eliminarDelCarrito, limpiarCarrito } = useCart();

  const [formData, setFormData] = useState({
    entrada: "", salida: "", adultos: 2, ninos: 0,
    permiteMascotas: false, soloNoFumadores: false, requiereAccesibilidad: false,
  });

  const [todasLasHabitaciones, setTodasLasHabitaciones]   = useState([]);
  const [reservasExistentes, setReservasExistentes]       = useState([]);
  const [recomendaciones, setRecomendaciones]             = useState([]);
  const [cargando, setCargando]                           = useState(false);
  const [mostrarCarrito, setMostrarCarrito]               = useState(false);
  const [procesando, setProcesando]                       = useState(false);
  const [puntosDisponibles, setPuntosDisponibles]         = useState(0);
  const [tieneFidelizacion, setTieneFidelizacion]         = useState(false);
  const [tarjetaId, setTarjetaId]                         = useState(null);
  const [habitacionSeleccionada, setHabitacionSeleccionada] = useState(null);

  const [canjeExitoso, setCanjeExitoso] = useState(null);

  const [alerta, setAlerta]               = useState({ tipo: '', mensaje: '' });
  const [alertaCarrito, setAlertaCarrito] = useState({ tipo: '', mensaje: '' });
  const [toast, setToast]                 = useState({ visible: false, mensaje: '' });

  const mostrarAlerta = useCallback((tipo, mensaje) => {
    setAlerta({ tipo, mensaje });
    setTimeout(() => setAlerta({ tipo: '', mensaje: '' }), 5000);
  }, []);

  const mostrarAlertaCarrito = useCallback((tipo, mensaje) => {
    setAlertaCarrito({ tipo, mensaje });
    setTimeout(() => setAlertaCarrito({ tipo: '', mensaje: '' }), 5000);
  }, []);

  const mostrarToast = useCallback((mensaje) => {
    setToast({ visible: true, mensaje });
    setTimeout(() => setToast({ visible: false, mensaje: '' }), 3000);
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let finalValue = type === "checkbox" ? checked : value;
    if (name === "adultos" || name === "ninos") finalValue = parseInt(value, 10) || 0;
    setFormData({ ...formData, [name]: finalValue });
  };

  const puedeUsarPuntos = (habitacion) => {
    if (!tieneFidelizacion) return false;
    const categoria = habitacion?.categoria_id || habitacion?.categoria;
    if (!categoria?.puntos_noche) return false;
    const puntos = parseFloat(categoria.puntos_noche);
    return !isNaN(puntos) && puntos > 0;
  };

  const habitacionDisponible = (habitacionId, fechaEntrada, fechaSalida) => {
    if (!fechaEntrada || !fechaSalida) return false;
    const entrada = new Date(fechaEntrada + 'T00:00:00');
    const salida  = new Date(fechaSalida  + 'T00:00:00');

    const habsEnCarritoActual = new Set(carrito.map(i => i.habitacion.id));

    const reservasActivas = reservasExistentes.filter(r => {
      const habId = r.habitacion_id?.id || r.habitacion_id;
      if (habId !== habitacionId) return false;
      if (r.estado === 'Pendiente' && habsEnCarritoActual.has(habitacionId)) return false;
      return r.estado === 'Pendiente' || r.estado === 'Confirmada' || r.estado === 'Check-in';
    });

    if (reservasActivas.length === 0) return true;
    for (const reserva of reservasActivas) {
      const rEntrada = new Date(reserva.fecha_entrada + 'T00:00:00');
      const rSalida  = new Date(reserva.fecha_salida  + 'T00:00:00');
      if (entrada < rSalida && salida > rEntrada) return false;
    }
    return true;
  };

  const recargarReservas = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}${API_ENDPOINTS.RESERVAS}`);
      if (res.ok) {
        const data = await res.json();
        setReservasExistentes(data);
        return data;
      }
    } catch (e) { console.error(e); }
    return reservasExistentes;
  };

  useEffect(() => {
    const cargarDatos = async () => {
      setCargando(true);
      try {
        const habRes  = await fetch(`${API_BASE_URL}${API_ENDPOINTS.HABITACIONES}`);
        const habData = await habRes.json();
        setTodasLasHabitaciones(habData);
        await recargarReservas();

        if (isLoggedIn) {
          try {
            const tarRes = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.TARJETAS_FIDELIDAD_ME}`);
            if (tarRes.ok) {
              const tarData = await tarRes.json();
              setPuntosDisponibles(Math.round(parseFloat(tarData.saldo_puntos || 0)));
              setTieneFidelizacion(tarData.estado === 'Activa');
              setTarjetaId(tarData.id || null);
            } else {
              setPuntosDisponibles(0); setTieneFidelizacion(false); setTarjetaId(null);
            }
          } catch {
            setPuntosDisponibles(0); setTieneFidelizacion(false); setTarjetaId(null);
          }
        } else {
          setPuntosDisponibles(0); setTieneFidelizacion(false); setTarjetaId(null);
        }
      } catch (e) { console.error(e); }
      finally { setCargando(false); }
    };
    cargarDatos();
  }, [isLoggedIn]);

  useEffect(() => {
    if (!formData.entrada || !formData.salida) { setRecomendaciones([]); return; }
    const fE = new Date(formData.entrada);
    const fS = new Date(formData.salida);
    if (fS <= fE) { setRecomendaciones([]); return; }

    const totalPersonas = formData.adultos + formData.ninos;

    const disponibles = todasLasHabitaciones.filter((hab) => {
      const cat = hab.categoria_id || hab.categoria;
      if (!cat) return false;
      if (totalPersonas > cat.capacidad)                          return false;
      if (formData.permiteMascotas && !hab.permite_mascotas)      return false;
      if (formData.soloNoFumadores && !hab.solo_no_fumadores)     return false;
      if (formData.requiereAccesibilidad && !hab.accesible)       return false;
      if (!habitacionDisponible(hab.id, formData.entrada, formData.salida)) return false;
      return true;
    });

    const ordenadas = disponibles.sort((a, b) => {
      const catA = a.categoria_id || a.categoria;
      const catB = b.categoria_id || b.categoria;
      const difA = catA.capacidad - totalPersonas;
      const difB = catB.capacidad - totalPersonas;
      if (difA !== difB) return difA - difB;
      return parseFloat(a.precio_noche) - parseFloat(b.precio_noche);
    });

    setRecomendaciones(ordenadas);
  }, [formData, todasLasHabitaciones, reservasExistentes]);

  // ─────────────────────────────────────────────────────────────────────────
  // BUG FIX: Prevenir duplicados en carrito (misma habitación + mismas fechas)
  //
  // PROBLEMA ORIGINAL: el CartContext asigna un ID único a cada ítem con
  // Date.now(), por lo que la misma habitación podía estar en el carrito
  // como "canje de puntos" Y como "pago normal" simultáneamente.
  // Al procesar, el segundo POST /reservas fallaba porque ya existía
  // una reserva Pendiente para esa habitación en esas fechas.
  //
  // SOLUCIÓN: antes de agregar, buscar si ya existe un ítem con el mismo
  // habitacion.id + entrada + salida. Si existe con el MISMO modo → avisar.
  // Si existe con DISTINTO modo → preguntar si desea reemplazarlo.
  // ─────────────────────────────────────────────────────────────────────────

  /** Encuentra un ítem en el carrito con la misma habitación y fechas, sin importar el modo de pago */
  const itemExistenteEnCarrito = (habitacionId, entrada, salida) =>
    carrito.find(
      i => i.habitacion.id === habitacionId &&
           i.entrada        === entrada      &&
           i.salida         === salida
    ) ?? null;

  const agregarAlCarrito = async (habitacion, usarPuntos = false) => {
    if (!habitacionDisponible(habitacion.id, formData.entrada, formData.salida)) {
      mostrarAlerta('error', 'La habitación ya no está disponible.');
      await recargarReservas();
      return;
    }

    const entrada = new Date(formData.entrada + 'T00:00:00');
    const salida  = new Date(formData.salida  + 'T00:00:00');
    const noches  = Math.ceil((salida - entrada) / 86400000);

    if (usarPuntos && !tieneFidelizacion) {
      mostrarAlerta('warning', 'No tienes el programa de fidelización activado. Puedes reservar normalmente con pago en efectivo.');
      return;
    }

    const categoria = habitacion.categoria_id || habitacion.categoria;
    const ptsNec    = usarPuntos ? Math.round(parseFloat(categoria.puntos_noche) * noches) : 0;

    if (usarPuntos && ptsNec > puntosDisponibles) {
      mostrarAlerta('error', `Puntos insuficientes. Necesitas ${ptsNec} pts pero tienes ${puntosDisponibles}.`);
      return;
    }

    // ── Validación de duplicados ──────────────────────────────────────────
    const itemExistente = itemExistenteEnCarrito(habitacion.id, formData.entrada, formData.salida);

    if (itemExistente) {
      if (itemExistente.pagarConPuntos === usarPuntos) {
        // Mismo modo: ya está en el carrito, no hacer nada
        mostrarAlerta('warning', `La habitación ${habitacion.numero} ya está en tu carrito.`);
        setHabitacionSeleccionada(null);
        return;
      }

      // Modo diferente (puntos ↔ dinero): preguntar si desea cambiar
      const modoActual = itemExistente.pagarConPuntos ? 'canje de puntos (💎)' : 'pago con dinero (💳)';
      const modoNuevo  = usarPuntos                   ? 'canje de puntos (💎)' : 'pago con dinero (💳)';
      const confirmar  = window.confirm(
        `La habitación ${habitacion.numero} ya está en tu carrito como ${modoActual}.\n\n` +
        `¿Cambiar a ${modoNuevo}? Se eliminará el ítem anterior.`
      );
      if (!confirmar) return;

      // Eliminar el ítem previo para reemplazarlo
      eliminarDelCarrito(itemExistente.id);
    }
    // ─────────────────────────────────────────────────────────────────────

    agregarAlCarritoGlobal({
      habitacion,
      entrada: formData.entrada,
      salida:  formData.salida,
      adultos: formData.adultos,
      ninos:   formData.ninos,
      viaja_con_mascotas:    formData.permiteMascotas,
      requiere_accesibilidad: formData.requiereAccesibilidad,
      pagarConPuntos:   usarPuntos,
      puntosNecesarios: ptsNec
    });

    mostrarToast(`🛏️ Habitación ${habitacion.numero} agregada al carrito`);
    setHabitacionSeleccionada(null);
  };

  const calcularTotales = () => {
    let d = 0, p = 0;
    carrito.forEach(i => {
      const n = Math.ceil((new Date(i.salida) - new Date(i.entrada)) / 86400000);
      i.pagarConPuntos ? p += i.puntosNecesarios : d += parseFloat(i.habitacion.precio_noche) * n;
    });
    return { totalDinero: d.toFixed(2), totalPuntos: p };
  };

  const procesarReservas = async () => {
    if (carrito.length === 0) return;
    if (!isLoggedIn) { navigate('/auth'); return; }

    setProcesando(true);

    try {
      const token   = localStorage.getItem('access_token');
      const decoded = jwtDecode(token);
      const clienteId = decoded.cliente_id || decoded.user_id; // eslint-disable-line
      await recargarReservas();

      for (const item of carrito) {
        if (!habitacionDisponible(item.habitacion.id, item.entrada, item.salida)) {
          mostrarAlertaCarrito('error', `La habitación ${item.habitacion.numero} ya no está disponible.`);
          setProcesando(false);
          return;
        }
      }

      const reservasCreadas = [];

      for (const item of carrito) {
        const noches          = Math.ceil((new Date(item.salida) - new Date(item.entrada)) / 86400000); // eslint-disable-line
        const costoHabitacion = parseFloat(item.habitacion.precio_noche) * noches; // eslint-disable-line

        const datosReserva = {
          habitacion_write: item.habitacion.id,
          fecha_entrada: item.entrada,
          fecha_salida:  item.salida,
          adultos: item.adultos,
          ninos:   item.ninos,
          viaja_con_mascotas:    item.viaja_con_mascotas    || false,
          requiere_accesibilidad: item.requiere_accesibilidad || false,
          estado: 'Pendiente'
        };

        const response = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.RESERVAS}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datosReserva)
        });

        if (!response.ok) {
          const errorData = await response.json();
          let errorMsg = 'Error al crear reserva: ';
          if (errorData.detail) {
            errorMsg += errorData.detail;
          } else if (typeof errorData === 'object') {
            errorMsg += Object.entries(errorData)
              .map(([campo, mensajes]) => `${campo}: ${Array.isArray(mensajes) ? mensajes.join(', ') : mensajes}`)
              .join(' | ');
          } else {
            errorMsg += response.statusText;
          }
          throw new Error(errorMsg);
        }

        const reservaCreada = await response.json();

        if (item.pagarConPuntos && tieneFidelizacion) {
          if (!tarjetaId) {
            throw new Error('No se encontró tu tarjeta de fidelización. Recarga la página e intenta de nuevo.');
          }
          const canjeoBody = {
            tarjeta:       tarjetaId,
            reserva:       reservaCreada.id,
            habitacion:    item.habitacion.id,
            puntos_usados: item.puntosNecesarios,
            tipo:          'noches_gratis'
          };
          console.log('📤 Enviando canjeo:', canjeoBody);
          const canjeoResponse = await authenticatedFetch(
            `${API_BASE_URL}${API_ENDPOINTS.CANJEOS_CANJEAR_RESERVA}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(canjeoBody)
            }
          );
          if (!canjeoResponse.ok) {
            const errData = await canjeoResponse.json().catch(() => ({}));
            console.error('❌ Error canjeo:', errData);
            throw new Error(
              'Error al procesar el canje: ' +
              (errData.detail || Object.values(errData).flat().join(' | ') || 'Error desconocido')
            );
          }
        }

        reservasCreadas.push({ ...reservaCreada, pagarConPuntos: item.pagarConPuntos });
      }

      const reservasConDinero = reservasCreadas.filter(r => !r.pagarConPuntos);

      if (reservasConDinero.length > 0) {
        limpiarCarrito();
        navigate('/pago', { state: { reservas: reservasConDinero } });
      } else {
        const puntosUsados = carrito.reduce((acc, i) => acc + (i.puntosNecesarios || 0), 0);
        limpiarCarrito();
        setMostrarCarrito(false);
        setCanjeExitoso({ puntos: puntosUsados, habitaciones: reservasCreadas.length });
        setTimeout(() => {
          setCanjeExitoso(null);
          navigate('/mis-reservas');
        }, 3500);
      }
    } catch (error) {
      console.error('Error al procesar reservas:', error);
      mostrarAlertaCarrito('error', error.message || 'Error al procesar las reservas.');
    } finally {
      setProcesando(false);
    }
  };

  const calcularNoches = () => {
    if (!formData.entrada || !formData.salida) return 0;
    return Math.ceil((new Date(formData.salida) - new Date(formData.entrada)) / 86400000);
  };

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <Header />

      <main className="max-w-[1400px] mx-auto pt-32 pb-20 px-8 lg:px-20">

        <div className="mb-10 border-b border-slate-100 pb-10 flex flex-col md:flex-row justify-between items-end gap-6">
          <div className="space-y-3">
            <p className="text-blue-600 font-bold tracking-[0.3em] text-[9px] uppercase">Disponibilidad</p>
            <h1 className="text-4xl lg:text-5xl font-light tracking-tight text-slate-800">
              Encuentra tu <span className="font-serif italic text-blue-600">estadía.</span>
            </h1>
          </div>
          <div className="flex items-center gap-6">
            {isLoggedIn && tieneFidelizacion && (
              <div className="text-[11px] tracking-widest uppercase text-slate-400 font-light">
                Saldo Elite: <span className="text-blue-600 ml-2">💎 {puntosDisponibles} pts</span>
              </div>
            )}
            {isLoggedIn && !tieneFidelizacion && (
              <div className="text-[11px] tracking-widest uppercase text-amber-600 font-light">
                ⭐ Activa tu membresía en tu perfil
              </div>
            )}
          </div>
        </div>

        {alerta.mensaje && (
          <Alert
            type={alerta.tipo}
            message={alerta.mensaje}
            dismissible
            onDismiss={() => setAlerta({ tipo: '', mensaje: '' })}
            className="mb-8"
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16">

          <aside className="lg:col-span-3">
            <div className="bg-slate-50/50 p-8 rounded-[2rem] border border-slate-100 sticky top-32">
              <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-slate-600 mb-6">Preferencias</h2>
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-slate-700 font-medium ml-1">Check-in</label>
                  <input type="date" name="entrada" value={formData.entrada} onChange={handleChange}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full bg-white border-none rounded-xl p-3 text-xs shadow-sm focus:ring-1 focus:ring-blue-100 outline-none text-slate-600" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-widest text-slate-700 font-medium ml-1">Check-out</label>
                  <input type="date" name="salida" value={formData.salida} onChange={handleChange}
                    min={formData.entrada || new Date().toISOString().split('T')[0]}
                    className="w-full bg-white border-none rounded-xl p-3 text-xs shadow-sm focus:ring-1 focus:ring-blue-100 outline-none text-slate-600" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase tracking-widest text-slate-700 font-medium ml-1">Adultos</label>
                    <select name="adultos" value={formData.adultos} onChange={handleChange}
                      className="w-full bg-white border-none rounded-xl p-3 text-xs shadow-sm outline-none text-slate-600">
                      {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase tracking-widest text-slate-700 font-medium ml-1">Niños</label>
                    <select name="ninos" value={formData.ninos} onChange={handleChange}
                      className="w-full bg-white border-none rounded-xl p-3 text-xs shadow-sm outline-none text-slate-600">
                      {[0,1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                </div>
                <div className="pt-6 space-y-4 border-t border-slate-100">
                  {[
                    { name: 'permiteMascotas',      label: '🐾 Viajo con mascota' },
                    { name: 'soloNoFumadores',      label: '🚭 Solo no fumadores' },
                    { name: 'requiereAccesibilidad', label: '♿ Accesibilidad necesaria' }
                  ].map(({ name, label }) => (
                    <label key={name} className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" name={name} checked={formData[name]} onChange={handleChange}
                        className="w-4 h-4 rounded border-slate-200 text-blue-600 focus:ring-0" />
                      <span className="text-[10px] uppercase tracking-widest text-slate-700 font-medium">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          <section className="lg:col-span-9">
            {cargando ? (
              <p className="text-center font-serif italic text-slate-400 py-20 text-lg">Preparando opciones...</p>
            ) : recomendaciones.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                {recomendaciones.map((item) => {
                  const totalPersonas     = formData.adultos + formData.ninos;
                  const categoria         = item.categoria_id || item.categoria;
                  const esSugerenciaIdeal = categoria.capacidad === totalPersonas;

                  // Muestra si ya está en el carrito y en qué modo
                  const enCarrito   = itemExistenteEnCarrito(item.id, formData.entrada, formData.salida);

                  return (
                    <div key={item.id} className="group">
                      <div
                        onClick={() => setHabitacionSeleccionada(item)}
                        className="relative h-72 overflow-hidden rounded-[2rem] mb-6 bg-slate-50 border border-slate-100 shadow-sm transition-all duration-500 hover:shadow-2xl hover:-translate-y-1 cursor-pointer"
                      >
                        {esSugerenciaIdeal && (
                          <div className="absolute top-4 left-4 z-10 bg-blue-600 text-white text-[9px] font-bold uppercase tracking-widest px-4 py-2 rounded-full shadow-lg">
                            Recomendada ✨
                          </div>
                        )}
                        {/* Badge "en carrito" – indica el modo actual */}
                        {enCarrito && (
                          <div className={`absolute ${esSugerenciaIdeal ? 'top-14' : 'top-4'} left-4 z-10 text-[9px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-full shadow-lg text-white ${
                            enCarrito.pagarConPuntos ? 'bg-blue-500' : 'bg-emerald-600'
                          }`}>
                            {enCarrito.pagarConPuntos ? '💎 En carrito (pts)' : '🛒 En carrito'}
                          </div>
                        )}
                        <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
                          {item.permite_mascotas    && <div className="bg-white/90 backdrop-blur-sm text-slate-700 text-[8px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full shadow-md">🐾 Mascotas OK</div>}
                          {item.solo_no_fumadores   && <div className="bg-white/90 backdrop-blur-sm text-slate-700 text-[8px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full shadow-md">🚭 No fumadores</div>}
                          {item.accesible           && <div className="bg-white/90 backdrop-blur-sm text-slate-700 text-[8px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full shadow-md">♿ Accesible</div>}
                        </div>
                        <img
                          src={categoria.get_imagen_url || categoria.imagen_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=2070"}
                          alt={item.numero}
                          className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110 group-hover:rotate-1"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/20 to-transparent flex flex-col justify-end p-8 text-white">
                          <p className="text-[9px] font-bold tracking-[0.3em] uppercase opacity-80 mb-1">Habitación {item.numero}</p>
                          <h3 className="text-xl font-serif italic mb-2">{categoria.nombre}</h3>
                          <p className="text-[10px] text-white/60 uppercase tracking-widest">Click para más detalles →</p>
                        </div>
                      </div>

                      <div className="px-2">
                        <div className="flex justify-between items-center mb-6">
                          <div className="flex gap-4 text-[10px] text-slate-400 font-light tracking-widest uppercase">
                            <span className={esSugerenciaIdeal ? "text-blue-600 font-bold" : ""}>Cap: {categoria.capacidad} pers.</span>
                            <span>•</span>
                            <span>Wifi Incluido</span>
                          </div>
                          <div className="text-right">
                            <span className="text-xl font-light text-slate-800">${item.precio_noche}</span>
                            <span className="text-[9px] text-slate-400 uppercase tracking-tighter block">noche</span>
                          </div>
                        </div>
                        <div className="flex gap-3">
                          {/* Botón "Reservar" — si ya está en carrito como dinero, muestra checkmark */}
                          <button
                            onClick={() => agregarAlCarrito(item, false)}
                            className={`flex-[2] text-[10px] font-bold tracking-[0.2em] uppercase py-4 rounded-xl transition-all duration-300 ${
                              enCarrito && !enCarrito.pagarConPuntos
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#0f172a] text-white hover:bg-blue-600'
                            }`}
                          >
                            {enCarrito && !enCarrito.pagarConPuntos ? '✓ En carrito' : 'Reservar ahora'}
                          </button>
                          {/* Botón "Puntos" — si ya está como puntos, muestra checkmark */}
                          {tieneFidelizacion && puedeUsarPuntos(item) && (
                            <button
                              onClick={() => agregarAlCarrito(item, true)}
                              disabled={puntosDisponibles < (item.categoria_id || item.categoria).puntos_noche}
                              className={`flex-1 text-[10px] font-bold py-4 rounded-xl transition-all disabled:opacity-30 ${
                                enCarrito && enCarrito.pagarConPuntos
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                              }`}
                            >
                              {enCarrito && enCarrito.pagarConPuntos
                                ? '💎 Canjeado'
                                : `💎 ${Math.round((item.categoria_id || item.categoria).puntos_noche)} pts`
                              }
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-32 border border-dashed border-slate-200 rounded-[3rem]">
                <p className="font-serif italic text-slate-400 text-base">
                  {formData.entrada && formData.salida
                    ? "No hay habitaciones disponibles con los filtros seleccionados. Intenta cambiar las fechas o preferencias."
                    : "Selecciona fechas de entrada y salida para ver habitaciones disponibles."
                  }
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* ── Botón flotante carrito ── */}
      <button
        onClick={() => setMostrarCarrito(true)}
        className="fixed bottom-8 right-8 z-[9998] flex items-center gap-3 bg-[#0f172a] hover:bg-blue-600 text-white pl-5 pr-6 py-4 rounded-full shadow-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-blue-500/30"
      >
        <span className="relative">
          <span className="text-xl">🛒</span>
          {carrito.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-blue-500 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center animate-bounce shadow-lg">
              {carrito.length}
            </span>
          )}
        </span>
        <span className="text-[11px] font-bold tracking-widest uppercase">
          {carrito.length === 0 ? 'Carrito' : `${carrito.length} item${carrito.length > 1 ? 's' : ''}`}
        </span>
      </button>

      {/* ── Toast ── */}
      <div className={`fixed bottom-28 right-8 z-[9999] transition-all duration-500 ${
        toast.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
      }`}>
        <div className="bg-slate-900 text-white text-xs font-medium px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700">
          <span className="text-green-400 text-base">✓</span>
          {toast.mensaje}
        </div>
      </div>

      {/* ── MODAL DETALLE HABITACIÓN ── */}
      {habitacionSeleccionada && (() => {
        const categoria = habitacionSeleccionada.categoria_id || habitacionSeleccionada.categoria;
        const enCarrito = itemExistenteEnCarrito(habitacionSeleccionada.id, formData.entrada, formData.salida);

        return (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-lg" onClick={() => setHabitacionSeleccionada(null)} />
            <div className="relative bg-white rounded-[2.5rem] max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-scale-in">
              <button
                onClick={() => setHabitacionSeleccionada(null)}
                className="absolute top-6 right-6 z-20 bg-white/90 backdrop-blur-sm text-slate-400 hover:text-slate-900 transition-colors text-2xl font-light w-10 h-10 rounded-full flex items-center justify-center shadow-lg"
              >✕</button>

              <div className="relative h-80 overflow-hidden rounded-t-[2.5rem]">
                <img
                  src={categoria.get_imagen_url || categoria.imagen_url || "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=2070"}
                  alt={habitacionSeleccionada.numero}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent" />
                <div className="absolute bottom-8 left-8 text-white">
                  <p className="text-[9px] font-bold tracking-[0.3em] uppercase opacity-80 mb-2">Habitación {habitacionSeleccionada.numero}</p>
                  <h2 className="text-3xl font-serif italic mb-3">{categoria.nombre}</h2>
                  {/* Badge "en carrito" en el modal */}
                  {enCarrito && (
                    <div className={`inline-flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full text-white mb-2 ${
                      enCarrito.pagarConPuntos ? 'bg-blue-500/80' : 'bg-emerald-600/80'
                    }`}>
                      {enCarrito.pagarConPuntos ? '💎 En carrito — canje de puntos' : '🛒 En carrito — pago con dinero'}
                    </div>
                  )}
                  <div className="flex gap-3 flex-wrap">
                    {habitacionSeleccionada.permite_mascotas    && <span className="bg-white/20 backdrop-blur-md text-white text-[9px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full">🐾 Mascotas OK</span>}
                    {habitacionSeleccionada.solo_no_fumadores   && <span className="bg-white/20 backdrop-blur-md text-white text-[9px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full">🚭 No fumadores</span>}
                    {habitacionSeleccionada.accesible           && <span className="bg-white/20 backdrop-blur-md text-white text-[9px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-full">♿ Accesible</span>}
                  </div>
                </div>
              </div>

              <div className="p-10">
                <div className="mb-8 pb-8 border-b border-slate-100">
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <p className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-2">Precio por noche</p>
                      <p className="text-4xl font-light text-slate-800">${habitacionSeleccionada.precio_noche}</p>
                    </div>
                    {tieneFidelizacion && puedeUsarPuntos(habitacionSeleccionada) && (
                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-widest text-blue-400 font-bold mb-2">Canje Elite</p>
                        <p className="text-2xl font-serif italic text-blue-600">💎 {Math.round(categoria.puntos_noche)} pts</p>
                      </div>
                    )}
                  </div>
                  {formData.entrada && formData.salida && calcularNoches() > 0 && (
                    <div className="bg-blue-50/50 rounded-2xl p-6 border border-blue-100">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="text-[9px] uppercase tracking-widest text-slate-500 font-bold mb-1">Total ({calcularNoches()} noches)</p>
                          <p className="text-2xl font-light text-slate-800">${(parseFloat(habitacionSeleccionada.precio_noche) * calcularNoches()).toFixed(2)}</p>
                        </div>
                        {tieneFidelizacion && puedeUsarPuntos(habitacionSeleccionada) && (
                          <div className="text-right">
                            <p className="text-[9px] uppercase tracking-widest text-blue-500 font-bold mb-1">O con puntos</p>
                            <p className="text-xl font-serif italic text-blue-600">💎 {Math.round(categoria.puntos_noche * calcularNoches())} pts</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-6 mb-8">
                  <div>
                    <h3 className="text-[10px] uppercase tracking-[0.3em] text-slate-400 font-bold mb-4">Características</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex items-center gap-3"><span className="text-2xl">👥</span><div><p className="text-xs font-medium text-slate-700">Capacidad</p><p className="text-[10px] text-slate-400">{categoria.capacidad} personas</p></div></div>
                      <div className="flex items-center gap-3"><span className="text-2xl">📶</span><div><p className="text-xs font-medium text-slate-700">WiFi</p><p className="text-[10px] text-slate-400">Alta velocidad</p></div></div>
                      {habitacionSeleccionada.permite_mascotas  && <div className="flex items-center gap-3"><span className="text-2xl">🐾</span><div><p className="text-xs font-medium text-slate-700">Mascotas</p><p className="text-[10px] text-slate-400">Bienvenidas</p></div></div>}
                      {habitacionSeleccionada.solo_no_fumadores && <div className="flex items-center gap-3"><span className="text-2xl">🚭</span><div><p className="text-xs font-medium text-slate-700">Ambiente</p><p className="text-[10px] text-slate-400">Libre de humo</p></div></div>}
                      {habitacionSeleccionada.accesible         && <div className="flex items-center gap-3"><span className="text-2xl">♿</span><div><p className="text-xs font-medium text-slate-700">Accesibilidad</p><p className="text-[10px] text-slate-400">Adaptada</p></div></div>}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-[10px] uppercase tracking-[0.3em] text-slate-400 font-bold mb-4">Descripción</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {categoria.descripcion || "Habitación elegante y confortable, diseñada para ofrecerte la mejor experiencia durante tu estadía."}
                    </p>
                  </div>
                </div>

                <div className="flex gap-4">
                  <button
                    onClick={() => agregarAlCarrito(habitacionSeleccionada, false)}
                    className={`flex-[2] text-[11px] font-bold tracking-[0.2em] uppercase py-5 rounded-xl transition-all duration-300 shadow-lg ${
                      enCarrito && !enCarrito.pagarConPuntos
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0f172a] text-white hover:bg-blue-600'
                    }`}
                  >
                    {enCarrito && !enCarrito.pagarConPuntos
                      ? '✓ En carrito (cambiar a dinero)'
                      : 'Agregar al carrito'
                    }
                  </button>
                  {tieneFidelizacion && puedeUsarPuntos(habitacionSeleccionada) && (
                    <button
                      onClick={() => agregarAlCarrito(habitacionSeleccionada, true)}
                      disabled={puntosDisponibles < categoria.puntos_noche}
                      className={`flex-1 text-[11px] font-bold py-5 rounded-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                        enCarrito && enCarrito.pagarConPuntos
                          ? 'bg-blue-600 text-white'
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      {enCarrito && enCarrito.pagarConPuntos
                        ? '💎 Canjeado (cambiar a puntos)'
                        : `💎 ${Math.round(categoria.puntos_noche)} pts`
                      }
                    </button>
                  )}
                </div>

                {/* Nota aclaratoria cuando ya está en carrito */}
                {enCarrito && (
                  <p className="text-[10px] text-center text-slate-400 italic mt-3">
                    {enCarrito.pagarConPuntos
                      ? 'Esta habitación ya está como canje de puntos. Presiona "Agregar al carrito" para cambiarla a pago con dinero.'
                      : 'Esta habitación ya está como pago con dinero. Presiona el botón de puntos para cambiarla a canje.'
                    }
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL CARRITO ── */}
      <div className={`fixed inset-0 z-[9999] transition-opacity duration-500 ${mostrarCarrito ? 'opacity-100 visible' : 'opacity-0 invisible'}`}>
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-md" onClick={() => setMostrarCarrito(false)} />
        <div className={`absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-[-20px_0_50px_rgba(0,0,0,0.1)] transition-transform duration-500 transform ${mostrarCarrito ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="p-12 h-full flex flex-col">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-light tracking-tight text-slate-800">Tu <span className="font-serif italic text-blue-600">Selección</span></h2>
              <button onClick={() => setMostrarCarrito(false)} className="text-slate-300 hover:text-blue-600 transition-colors text-2xl font-light">✕</button>
            </div>

            {alertaCarrito.mensaje && (
              <Alert
                type={alertaCarrito.tipo}
                message={alertaCarrito.mensaje}
                dismissible
                onDismiss={() => setAlertaCarrito({ tipo: '', mensaje: '' })}
                className="mb-6"
              />
            )}

            <div className="flex-1 overflow-y-auto pr-4 space-y-8">
              {carrito.length === 0 ? (
                <div className="text-center py-20">
                  <p className="text-[11px] text-slate-400 uppercase tracking-[0.2em]">El carrito está vacío</p>
                </div>
              ) : (
                carrito.map(item => (
                  <div key={item.id} className="relative flex justify-between items-start border-b border-slate-50 pb-6">
                    <div>
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-tighter mb-1">Habitación {item.habitacion.numero}</h4>
                      <p className="text-[10px] text-slate-400 font-light mb-2">{item.entrada} — {item.salida}</p>
                      <div className="flex gap-2 mb-2">
                        {/* Modo de pago claramente visible en el carrito */}
                        {item.pagarConPuntos
                          ? <span className="text-[8px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-semibold">💎 Canje de puntos</span>
                          : <span className="text-[8px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">💳 Pago con dinero</span>
                        }
                        {item.viaja_con_mascotas    && <span className="text-[8px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded">🐾</span>}
                        {item.requiere_accesibilidad && <span className="text-[8px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded">♿</span>}
                      </div>
                      <button onClick={() => eliminarDelCarrito(item.id)} className="text-[9px] text-red-300 uppercase tracking-widest hover:text-red-500 transition">
                        Eliminar
                      </button>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-light text-slate-800">
                        {item.pagarConPuntos
                          ? `💎 ${item.puntosNecesarios} pts`
                          : `$${(parseFloat(item.habitacion.precio_noche) * Math.ceil((new Date(item.salida) - new Date(item.entrada)) / 86400000)).toFixed(2)}`
                        }
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {carrito.length > 0 && (
              <div className="pt-10 space-y-6">
                <div className="flex justify-between items-end">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.3em]">Total</span>
                  <div className="text-right">
                    {parseFloat(calcularTotales().totalDinero) > 0 && <p className="text-3xl font-light text-slate-800">${calcularTotales().totalDinero}</p>}
                    {calcularTotales().totalPuntos > 0 && <p className="text-xs text-blue-600 font-serif italic">💎 {calcularTotales().totalPuntos} puntos elite</p>}
                  </div>
                </div>
                <button
                  onClick={procesarReservas}
                  disabled={procesando}
                  className="w-full bg-[#0f172a] text-white py-5 rounded-2xl text-[10px] font-bold tracking-[0.3em] uppercase hover:bg-blue-600 transition-all shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {procesando ? 'Procesando...' : 'Confirmar Reserva'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── MODAL CANJE EXITOSO ── */}
      {canjeExitoso && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-xl" />
          <div className="relative bg-white rounded-[2.5rem] max-w-sm w-full p-12 shadow-2xl text-center animate-canje-in overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 via-blue-600 to-indigo-600" />
            <div className="absolute -top-20 -right-20 w-56 h-56 bg-blue-50 rounded-full opacity-60" />
            <div className="absolute -bottom-16 -left-16 w-44 h-44 bg-indigo-50 rounded-full opacity-40" />
            <div className="relative mb-8 flex justify-center">
              <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-2xl shadow-blue-500/30 animate-icon-pop">
                <span className="text-4xl">💎</span>
              </div>
              <div className="absolute w-24 h-24 rounded-full border-4 border-blue-300 animate-ping opacity-20" />
            </div>
            <div className="relative space-y-3 mb-8">
              <p className="text-[9px] font-bold tracking-[0.4em] uppercase text-blue-500">Canje Exitoso</p>
              <h2 className="text-3xl font-light text-slate-800 leading-tight">¡Reserva <span className="font-serif italic text-blue-600">confirmada!</span></h2>
              <p className="text-slate-500 text-sm font-light leading-relaxed">
                Usaste{' '}
                <span className="font-semibold text-blue-600">💎 {canjeExitoso.puntos.toLocaleString()} puntos</span>
                {' '}para reservar{' '}
                {canjeExitoso.habitaciones === 1 ? 'tu habitación.' : `${canjeExitoso.habitaciones} habitaciones.`}
              </p>
            </div>
            <div className="relative">
              <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-blue-400 to-indigo-600 rounded-full animate-progress-bar" />
              </div>
              <p className="text-[9px] text-slate-400 uppercase tracking-widest mt-3 font-medium">Redirigiendo a tus reservas...</p>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes scale-in { 0% { transform: scale(0.9); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
        .animate-scale-in { animation: scale-in 0.3s ease-out; }
        @keyframes canje-in { 0% { transform: scale(0.7) translateY(40px); opacity: 0; } 60% { transform: scale(1.04) translateY(-4px); opacity: 1; } 100% { transform: scale(1) translateY(0); opacity: 1; } }
        .animate-canje-in { animation: canje-in 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        @keyframes icon-pop { 0% { transform: scale(0) rotate(-20deg); } 70% { transform: scale(1.15) rotate(5deg); } 100% { transform: scale(1) rotate(0deg); } }
        .animate-icon-pop { animation: icon-pop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.2s both; }
        @keyframes progress-bar { 0% { width: 0%; } 100% { width: 100%; } }
        .animate-progress-bar { animation: progress-bar 3.5s linear forwards; }
      `}</style>
    </div>
  );
}