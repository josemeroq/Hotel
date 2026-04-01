import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import { authenticatedFetch } from '../utils/authUtils';
import Header from '../components/Header';
import Alert from '../components/Alert';
import ConfirmModal from '../components/ConfirmModal';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import { Printer } from 'lucide-react';

function resolverTipoDescuento(reserva) {
  const tipoBackend      = reserva.tipo_descuento_aplicado || 'ninguno';
  const descFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
  const descPromocion    = parseFloat(reserva.descuento_promocion    || 0);
  if (tipoBackend !== 'ninguno') return tipoBackend;
  if (descFidelizacion > 0 && descPromocion > 0)
    return descFidelizacion >= descPromocion ? 'fidelizacion' : 'promocion';
  if (descFidelizacion > 0) return 'fidelizacion';
  if (descPromocion > 0)    return 'promocion';
  return 'ninguno';
}

function montoDescuentoAplicado(reserva) {
  const tipo = resolverTipoDescuento(reserva);
  if (tipo === 'fidelizacion') return parseFloat(reserva.descuento_fidelizacion || reserva.descuento || 0);
  if (tipo === 'promocion')    return parseFloat(reserva.descuento_promocion    || reserva.descuento || 0);
  return parseFloat(reserva.descuento || 0);
}

// ─── Leer comprobante guardado en localStorage ────────────────────────────────
function leerComprobanteDeStorage(reservaId) {
  try {
    const raw = localStorage.getItem(`comprobante_reserva_${reservaId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function DescuentoBadge({ reserva }) {
  const tipo             = resolverTipoDescuento(reserva);
  const descFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
  const descPromocion    = parseFloat(reserva.descuento_promocion    || 0);
  const ambosPresentan   = descFidelizacion > 0 && descPromocion > 0;
  if (tipo === 'ninguno') return null;
  return (
    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
      {tipo === 'fidelizacion' && (
        <span className="inline-flex items-center gap-1.5 text-[10px] tracking-widest uppercase px-3 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
          ⭐ Descuento fidelización
        </span>
      )}
      {tipo === 'promocion' && (
        <span className="inline-flex items-center gap-1.5 text-[10px] tracking-widest uppercase px-3 py-1 rounded-full border border-orange-200 bg-orange-50 text-orange-700">
          🔥 Promoción / Beneficio
        </span>
      )}
      {ambosPresentan && (
        <span className="text-[10px] text-slate-400 italic">
          Se aplicó el mayor — el otro (${tipo === 'fidelizacion' ? descPromocion.toFixed(2) : descFidelizacion.toFixed(2)}) quedó sin efecto.
        </span>
      )}
    </div>
  );
}

function DesglosePrecio({ reserva }) {
  const tipo             = resolverTipoDescuento(reserva);
  const descFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
  const descPromocion    = parseFloat(reserva.descuento_promocion    || 0);
  const porcentaje       = parseFloat(reserva.porcentaje_descuento_aplicado || 0);
  const montoAplicado    = montoDescuentoAplicado(reserva);
  const precioBruto      = parseFloat(reserva.precio_sin_descuento || reserva.costo_total || 0);
  const ambosPresentan   = descFidelizacion > 0 && descPromocion > 0;
  if (tipo === 'ninguno') return null;
  return (
    <div className="mt-1 space-y-1.5">
      <div className="flex justify-between text-xs text-slate-400">
        <span>Precio original</span>
        <span className="line-through">${precioBruto.toFixed(2)}</span>
      </div>
      {descFidelizacion > 0 && (
        <div className={`flex justify-between text-xs ${tipo === 'fidelizacion' ? 'text-emerald-600 font-medium' : 'text-slate-300 line-through'}`}>
          <span className="flex items-center gap-1">
            ⭐ Desc. fidelización
            {tipo === 'fidelizacion' && porcentaje > 0 && (
              <span className="bg-emerald-100 text-emerald-700 rounded-full px-1.5 py-0.5 text-[9px] ml-1">{porcentaje}%</span>
            )}
          </span>
          <span>-${descFidelizacion.toFixed(2)}</span>
        </div>
      )}
      {descPromocion > 0 && (
        <div className={`flex justify-between text-xs ${tipo === 'promocion' ? 'text-orange-600 font-medium' : 'text-slate-300 line-through'}`}>
          <span>🔥 Desc. promoción / beneficio</span>
          <span>-${descPromocion.toFixed(2)}</span>
        </div>
      )}
      {ambosPresentan && <p className="text-[10px] text-slate-400 italic">Solo se aplica el mayor — regla automática del sistema.</p>}
      <div className="flex justify-between text-sm font-medium text-slate-700 pt-1 border-t border-slate-100">
        <span>Con descuento</span>
        <span className="text-emerald-600">
          ${(precioBruto - montoAplicado).toFixed(2)}
          <span className="ml-1 text-[10px] text-emerald-500">(-${montoAplicado.toFixed(2)})</span>
        </span>
      </div>
    </div>
  );
}

const DetailItem = ({ label, value }) => (
  <div className="space-y-1">
    <p className="text-[10px] tracking-tighter uppercase text-slate-400">{label}</p>
    <p className="text-sm text-slate-600 font-serif italic">{value}</p>
  </div>
);

// ─── Paginación ───────────────────────────────────────────────────────────────
function Paginacion({ pagina, total, porPagina, onChange }) {
  const totalPaginas = Math.ceil(total / porPagina);
  if (totalPaginas <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 mt-10">
      <button
        onClick={() => onChange(pagina - 1)}
        disabled={pagina === 1}
        className="w-9 h-9 flex items-center justify-center rounded-full border border-slate-200 text-slate-400 hover:border-slate-900 hover:text-slate-900 transition disabled:opacity-30 disabled:cursor-not-allowed text-xs"
      >←</button>
      {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(n => (
        <button
          key={n}
          onClick={() => onChange(n)}
          className={`w-9 h-9 flex items-center justify-center rounded-full text-xs font-medium transition ${
            n === pagina
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 text-slate-500 hover:border-slate-900 hover:text-slate-900'
          }`}
        >{n}</button>
      ))}
      <button
        onClick={() => onChange(pagina + 1)}
        disabled={pagina === totalPaginas}
        className="w-9 h-9 flex items-center justify-center rounded-full border border-slate-200 text-slate-400 hover:border-slate-900 hover:text-slate-900 transition disabled:opacity-30 disabled:cursor-not-allowed text-xs"
      >→</button>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function MisReservas() {
  const navigate = useNavigate();
  const location = useLocation();

  const [reservas, setReservas]         = useState([]);
  const [cargando, setCargando]         = useState(true);
  const [filtroEstado, setFiltroEstado] = useState('Todas');
  const [clienteId, setClienteId]       = useState(null);
  const [procesando, setProcesando]     = useState(false);
  const [paginaActual, setPaginaActual] = useState(1);
  const RESERVAS_POR_PAGINA = 5;

  const [reservaDestacadaId, setReservaDestacadaId] = useState(null);
  const reservaRefs = useRef({});

  const [alerta, setAlerta] = useState({ tipo: '', mensaje: '' });
  const [modalConfig, setModalConfig] = useState(null);

  const mostrarAlerta = useCallback((tipo, mensaje) => {
    setAlerta({ tipo, mensaje });
    setTimeout(() => setAlerta({ tipo: '', mensaje: '' }), 5000);
  }, []);

  useEffect(() => {
    const params    = new URLSearchParams(location.search);
    const reservaId = params.get('reserva');
    if (reservaId) {
      setReservaDestacadaId(parseInt(reservaId, 10));
      setFiltroEstado('Todas');
    }
  }, [location.search]);

  useEffect(() => {
    if (location.state?.mensaje) {
      mostrarAlerta('success', location.state.mensaje);
      window.history.replaceState({}, document.title);
    }
  }, [location, mostrarAlerta]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      mostrarAlerta('warning', 'Debes iniciar sesión para ver tus reservas.');
      navigate('/auth');
      return;
    }
    try {
      const decoded = jwtDecode(token);
      setClienteId(decoded.cliente_id || decoded.user_id);
    } catch {
      navigate('/auth');
    }
  }, [navigate, mostrarAlerta]);

  const cargarReservas = useCallback(async () => {
    if (!clienteId) return;
    setCargando(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.RESERVAS}`);
      if (!response.ok) throw new Error();
      const data = await response.json();
      const misReservas = data.filter(r => {
        const cid = typeof r.cliente_id === 'object' && r.cliente_id !== null
          ? r.cliente_id.id
          : r.cliente_id;
        return String(cid) === String(clienteId);
      });
      setReservas(
        misReservas.sort((a, b) => new Date(b.fecha_entrada) - new Date(a.fecha_entrada))
      );
    } catch {
      mostrarAlerta('error', 'No se pudieron cargar las reservas. Intenta nuevamente.');
    } finally {
      setCargando(false);
    }
  }, [clienteId, mostrarAlerta]);

  useEffect(() => { cargarReservas(); }, [cargarReservas]);
  useEffect(() => { setPaginaActual(1); }, [filtroEstado]);

  useEffect(() => {
    if (!reservaDestacadaId || cargando) return;
    const t1 = setTimeout(() => {
      reservaRefs.current[reservaDestacadaId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
    const t2 = setTimeout(() => {
      setReservaDestacadaId(null);
      window.history.replaceState({}, document.title, window.location.pathname);
    }, 4000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [reservaDestacadaId, cargando]);

  const calcularNoches = (e, s) => Math.ceil((new Date(s) - new Date(e)) / (1000 * 60 * 60 * 24));

  const continuarPago = async (reserva) => {
    setProcesando(true);
    try {
      const pagosResponse = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.PAGOS}`);
      if (pagosResponse.ok) {
        const pagos = await pagosResponse.json();
        const pagoExistente = pagos.find(p => p.reserva_id === reserva.id && p.estado !== 'Rechazado');
        if (pagoExistente?.estado === 'Pagado') {
          mostrarAlerta('success', 'Esta reserva ya fue pagada.');
          await cargarReservas();
          return;
        }
      }
      navigate('/pago', {
        state: {
          reservas: [{
            id:                            reserva.id,
            habitacion_numero:             reserva.habitacion_numero,
            fecha_entrada:                 reserva.fecha_entrada,
            fecha_salida:                  reserva.fecha_salida,
            costo_base_total:              reserva.costo_total,
            costo_total:                   reserva.costo_total,
            num_adultos:                   reserva.num_adultos,
            num_ninos:                     reserva.num_ninos,
            cantidad_adultos:              reserva.num_adultos,
            cantidad_ninos:                reserva.num_ninos,
            noches:                        calcularNoches(reserva.fecha_entrada, reserva.fecha_salida),
            precio_sin_descuento:          reserva.precio_sin_descuento          || reserva.costo_total,
            descuento_fidelizacion:        reserva.descuento_fidelizacion        || 0,
            descuento_promocion:           reserva.descuento_promocion           || 0,
            tipo_descuento_aplicado:       reserva.tipo_descuento_aplicado       || 'ninguno',
            porcentaje_descuento_aplicado: reserva.porcentaje_descuento_aplicado || 0,
            porcentaje_descuento:          reserva.porcentaje_descuento_aplicado || 0,
            promociones_aplicadas:         reserva.promociones_aplicadas         || [],
          }],
          esContinuacion: true,
        }
      });
    } catch {
      mostrarAlerta('error', 'Error al procesar. Intenta nuevamente.');
    } finally {
      setProcesando(false);
    }
  };

  // ── Ver comprobante: navega a /detalle-pago con los datos exactos guardados ─
  const verComprobante = (reserva) => {
    const estadoGuardado = leerComprobanteDeStorage(reserva.id);
    if (estadoGuardado) {
      navigate('/detalle-pago', { state: estadoGuardado });
    } else {
      mostrarAlerta('warning', `El comprobante de la reserva #${reserva.id} no está disponible. Solo se guardan comprobantes de pagos realizados desde esta versión de la app.`);
    }
  };

  const pedirConfirmacionCancelar = (reserva) => {
    const esPendiente = reserva.estado === 'Pendiente';
    setModalConfig({
      tipo:    esPendiente ? 'warning' : 'danger',
      titulo:  esPendiente ? 'Eliminar reserva' : 'Cancelar reserva',
      mensaje: esPendiente
        ? `¿Deseas eliminar la reserva #${reserva.id} (Hab. ${reserva.habitacion_numero})? Se quitará de tu carrito definitivamente.`
        : `¿Deseas cancelar la reserva #${reserva.id} (Hab. ${reserva.habitacion_numero})? Esta acción no se puede deshacer.`,
      detalle: esPendiente ? null : 'Si pagaste, contacta recepción para gestionar el reembolso.',
      labelConfirmar: esPendiente ? 'Sí, eliminar' : 'Sí, cancelar',
      labelCancelar:  'No, mantener',
      onConfirmar: () => ejecutarCancelacion(reserva),
    });
  };

  const ejecutarCancelacion = async (reserva) => {
    const esPendiente = reserva.estado === 'Pendiente';
    setProcesando(true);
    try {
      if (esPendiente) {
        const deleteResponse = await authenticatedFetch(
          `${API_BASE_URL}${API_ENDPOINTS.RESERVAS}${reserva.id}/`, { method: 'DELETE' }
        );
        if (deleteResponse.ok) {
          setReservas(prev => prev.filter(r => r.id !== reserva.id));
          mostrarAlerta('success', 'Reserva eliminada exitosamente.');
          return;
        }
      }
      const response = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.RESERVAS}${reserva.id}/`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'Cancelada' }) }
      );
      if (!response.ok) throw new Error();
      setReservas(prev => prev.map(r => r.id === reserva.id ? { ...r, estado: 'Cancelada' } : r));
      mostrarAlerta('success', 'Reserva cancelada correctamente.');
    } catch {
      mostrarAlerta('error', 'No se pudo procesar la solicitud. Intenta nuevamente.');
    } finally {
      setProcesando(false);
    }
  };

  const formatearFecha = (f) => new Date(f).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });

  const reservasFiltradas = filtroEstado === 'Todas'
    ? reservas
    : reservas.filter(r => r.estado === filtroEstado);

  const reservasPagina = reservasFiltradas.slice(
    (paginaActual - 1) * RESERVAS_POR_PAGINA,
    paginaActual * RESERVAS_POR_PAGINA
  );

  const contarEstado = (e) => e === 'Todas'
    ? reservas.length
    : reservas.filter(r => r.estado === e).length;

  const getStatusClasses = (estado) => ({
    'Confirmada': 'text-emerald-600 bg-emerald-50/50 border-emerald-100',
    'Pendiente':  'text-amber-600  bg-amber-50/50  border-amber-100',
    'Cancelada':  'text-slate-400  bg-slate-50     border-slate-100',
    'Check-in':   'text-blue-600   bg-blue-50/50   border-blue-100',
    'Check-out':  'text-purple-600 bg-purple-50/50 border-purple-100',
  }[estado] || 'text-slate-500 bg-slate-100 border-slate-200');

  const puedeVerComprobante = (estado) =>
    ['Confirmada', 'Check-in', 'Check-out'].includes(estado);

  if (cargando) {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-white flex items-center justify-center">
          <div className="animate-pulse flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
            <p className="text-sm font-serif italic text-slate-500">Cargando su historial...</p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header />

      <ConfirmModal
        config={modalConfig}
        onClose={() => setModalConfig(null)}
      />

      <div className="min-h-screen bg-[#FDFDFD] pt-28 pb-20 px-6 lg:px-20">
        <div className="max-w-5xl mx-auto">

          {/* Cabecera */}
          <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-10">
            <div className="space-y-2">
              <h1 className="text-4xl lg:text-5xl text-slate-900 font-serif italic tracking-tight">
                Mis Reservas
              </h1>
              <p className="text-sm tracking-[0.2em] uppercase text-slate-400">
                Gestiona tus estancias en Manta Real
              </p>
            </div>
            <button
              onClick={() => navigate('/habitaciones')}
              className="text-xs tracking-widest uppercase py-4 px-10 border border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white transition-all duration-500 rounded-full"
            >
              Nueva Experiencia
            </button>
          </div>

          {/* Banner reserva destacada */}
          {reservaDestacadaId && (
            <div className="mb-6 px-5 py-4 bg-blue-50 border border-blue-200 rounded-2xl flex items-center gap-3">
              <span className="text-blue-500 text-xl">🔔</span>
              <p className="text-sm text-blue-700">
                Desplazando a tu reserva <span className="font-semibold">#{reservaDestacadaId}</span>
              </p>
            </div>
          )}

          {/* Alerta global */}
          {alerta.mensaje && (
            <Alert
              type={alerta.tipo}
              message={alerta.mensaje}
              dismissible
              onDismiss={() => setAlerta({ tipo: '', mensaje: '' })}
              className="mb-8"
            />
          )}

          {/* Filtros */}
          <div className="flex gap-8 mb-12 border-b border-slate-100 pb-4 overflow-x-auto no-scrollbar">
            {['Todas', 'Pendiente', 'Confirmada', 'Cancelada'].map((estado) => {
              const cnt = contarEstado(estado);
              return (
                <button
                  key={estado}
                  onClick={() => setFiltroEstado(estado)}
                  className={`flex items-center gap-2 text-xs tracking-widest uppercase pb-4 relative transition-colors whitespace-nowrap ${
                    filtroEstado === estado ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {estado === 'Todas' ? 'Todo el historial' : estado}
                  {cnt > 0 && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                      filtroEstado === estado ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'
                    }`}>{cnt}</span>
                  )}
                  {filtroEstado === estado && (
                    <span className="absolute bottom-0 left-0 w-full h-[1.5px] bg-slate-900" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Lista */}
          {reservasFiltradas.length === 0 ? (
            <div className="py-20 text-center border border-dashed border-slate-200 rounded-3xl">
              <p className="font-serif italic text-slate-400">No se encontraron registros en esta categoría.</p>
            </div>
          ) : (
            <>
              <p className="text-[10px] uppercase tracking-widest text-slate-400 mb-6">
                Mostrando {(paginaActual - 1) * RESERVAS_POR_PAGINA + 1}–{Math.min(paginaActual * RESERVAS_POR_PAGINA, reservasFiltradas.length)} de {reservasFiltradas.length} reservas
              </p>

              <div className="grid gap-6">
                {reservasPagina.map(reserva => {
                  const totalHuespedes          = (reserva.num_adultos || 0) + (reserva.num_ninos || 0);
                  const costoTotal              = parseFloat(reserva.costo_total || 0);
                  const esDestacada             = reserva.id === reservaDestacadaId;
                  const tieneDescuento          = montoDescuentoAplicado(reserva) > 0;
                  const esCanjeada              = costoTotal === 0 &&
                    (reserva.estado === 'Confirmada' || reserva.estado === 'Pendiente' || reserva.estado === 'Check-in');
                  const tieneComprobanteGuardado = !!leerComprobanteDeStorage(reserva.id);

                  return (
                    <div
                      key={reserva.id}
                      ref={el => { reservaRefs.current[reserva.id] = el; }}
                      className={`bg-white border rounded-[2rem] p-8 hover:shadow-xl hover:shadow-slate-200/40 transition-all duration-500 group
                        ${esDestacada
                          ? 'border-blue-300 shadow-lg shadow-blue-100/60 ring-2 ring-blue-200 ring-offset-2'
                          : 'border-slate-100'
                        }`}
                    >
                      {esDestacada && (
                        <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 bg-blue-50 border border-blue-200 rounded-full">
                          <span className="text-xs">🔔</span>
                          <span className="text-[10px] tracking-widest uppercase text-blue-600">Desde notificación</span>
                        </div>
                      )}

                      <div className="flex flex-col lg:flex-row gap-8">
                        <div className="flex-1 space-y-4">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className={`text-[10px] tracking-widest uppercase px-3 py-1 rounded-full border ${getStatusClasses(reserva.estado)}`}>
                              {reserva.estado}
                            </span>
                            {esCanjeada && (
                              <span className="text-[10px] tracking-widest uppercase px-3 py-1 rounded-full border border-blue-200 bg-blue-50 text-blue-600">
                                💎 Canjeada con puntos
                              </span>
                            )}
                            <span className="text-xs font-mono text-slate-300">REF: #{reserva.id}</span>
                          </div>

                          <h2 className="text-2xl text-slate-800 font-serif italic">
                            Habitación {reserva.habitacion_numero}
                          </h2>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-2">
                            <DetailItem label="Check-in"  value={formatearFecha(reserva.fecha_entrada)} />
                            <DetailItem label="Check-out" value={formatearFecha(reserva.fecha_salida)} />
                            <DetailItem label="Estancia"  value={`${calcularNoches(reserva.fecha_entrada, reserva.fecha_salida)} Noches`} />
                            <DetailItem label="Huéspedes" value={`${totalHuespedes} persona${totalHuespedes !== 1 ? 's' : ''}`} />
                          </div>

                          {tieneDescuento && <DescuentoBadge reserva={reserva} />}
                          {tieneDescuento && <DesglosePrecio reserva={reserva} />}
                        </div>

                        <div className="lg:w-48 flex flex-col justify-between items-end gap-6">
                          <div className="text-right">
                            <p className="text-[10px] tracking-widest uppercase text-slate-400 mb-1">Total Estancia</p>
                            {tieneDescuento && (
                              <p className="text-sm text-slate-400 line-through">
                                ${parseFloat(reserva.precio_sin_descuento || reserva.costo_total).toFixed(2)}
                              </p>
                            )}
                            {esCanjeada ? (
                              <>
                                <p className="text-3xl text-blue-600 font-light">$0.00</p>
                                <p className="text-[10px] text-blue-400 mt-1 uppercase tracking-widest">💎 Puntos elite</p>
                              </>
                            ) : (
                              <>
                                <p className="text-3xl text-slate-900 font-light">
                                  ${costoTotal.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </p>
                                {tieneDescuento && (
                                  <p className="text-xs text-emerald-500 mt-1">
                                    Ahorraste ${montoDescuentoAplicado(reserva).toFixed(2)}
                                  </p>
                                )}
                              </>
                            )}
                          </div>

                          {/* ── Botones de acción ── */}
                          <div className="flex flex-col gap-2 w-full lg:w-auto">
                            <div className="flex gap-2 w-full lg:w-auto">
                              {reserva.estado === 'Pendiente' && !esCanjeada && (
                                <button
                                  onClick={() => continuarPago(reserva)}
                                  disabled={procesando}
                                  className="flex-1 lg:flex-none text-[10px] tracking-widest uppercase bg-slate-900 text-white px-6 py-3 rounded-full hover:bg-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  Pagar
                                </button>
                              )}

                              {/* ── BOTÓN COMPROBANTE ──
                                  Navega a /detalle-pago con el state exacto que se guardó
                                  al momento del pago. Si no hay nada guardado (reservas
                                  anteriores a esta actualización) lo indica visualmente. */}
                              {puedeVerComprobante(reserva.estado) && (
                                <button
                                  onClick={() => verComprobante(reserva)}
                                  disabled={procesando}
                                  title={
                                    tieneComprobanteGuardado
                                      ? 'Ver comprobante de pago completo'
                                      : 'No disponible para pagos anteriores a esta versión'
                                  }
                                  className={`flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 text-[10px] tracking-widest uppercase px-5 py-3 rounded-full border transition-all
                                    ${tieneComprobanteGuardado
                                      ? 'border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white cursor-pointer'
                                      : 'border-slate-200 text-slate-300 cursor-not-allowed'
                                    }`}
                                >
                                  <Printer size={13} />
                                  Comprobante
                                </button>
                              )}
                            </div>

                            {['Pendiente', 'Confirmada'].includes(reserva.estado) && (
                              <button
                                onClick={() => pedirConfirmacionCancelar(reserva)}
                                disabled={procesando}
                                className="w-full text-[10px] tracking-widest uppercase border border-slate-200 text-slate-400 px-6 py-3 rounded-full hover:border-red-200 hover:text-red-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {reserva.estado === 'Pendiente' ? 'Quitar' : 'Cancelar'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <Paginacion
                pagina={paginaActual}
                total={reservasFiltradas.length}
                porPagina={RESERVAS_POR_PAGINA}
                onChange={(n) => {
                  setPaginaActual(n);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}