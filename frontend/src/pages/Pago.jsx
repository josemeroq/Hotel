import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  CreditCard, CheckCircle, AlertCircle, ArrowLeft, Gift,
  Loader2, DollarSign, Hotel, TrendingUp, ChevronRight,
  ChevronLeft, User, Users, Moon, Lock, Plus, X, Coins,
  Tag, Award, Info
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authenticatedFetch, getAccessToken } from '../utils/authUtils';
import Header from '../components/Header';
import Alert from '../components/Alert';
import { jwtDecode } from 'jwt-decode'
import PagoStripe from '../components/PagoStripe';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

// ─── Regla: mayor descuento gana ─────────────────────────────────────────────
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
  if (tipo === 'fidelizacion') return parseFloat(reserva.descuento_fidelizacion || 0);
  if (tipo === 'promocion')    return parseFloat(reserva.descuento_promocion    || 0);
  return 0;
}

// ─── Helper: guardar comprobante en localStorage ──────────────────────────────
function guardarComprobanteEnStorage(reservas, detallePayState) {
  try {
    reservas.forEach(r => {
      const key = `comprobante_reserva_${r.id}`;
      localStorage.setItem(key, JSON.stringify(detallePayState));
    });
  } catch (e) {
    console.warn('No se pudo guardar el comprobante en localStorage:', e);
  }
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

const LoadingSpinner = () => (
  <div className="flex items-center justify-center space-x-2 text-white">
    <Loader2 className="w-5 h-5 animate-spin" />
    <span>Procesando...</span>
  </div>
);

const InfoItemSmall = ({ label, value, icon: Icon }) => (
  <div className="flex items-center">
    <Icon size={14} className="mr-1 text-gray-500 flex-shrink-0" />
    <span className="font-light text-gray-600 mr-1">{label}:</span>
    <span className="font-normal text-gray-800 truncate">{value}</span>
  </div>
);

function DescuentoBadge({ tipo }) {
  if (tipo === 'fidelizacion') {
    return (
      <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">
        <Award size={12} /> Descuento de fidelización
      </span>
    );
  }
  if (tipo === 'promocion') {
    return (
      <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-700 text-xs font-semibold px-2 py-0.5 rounded-full">
        <Tag size={12} /> Promoción / Beneficio
      </span>
    );
  }
  return null;
}

function DesgloseDescuentoReserva({ reserva }) {
  const tipo             = resolverTipoDescuento(reserva);
  const descFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
  const descPromocion    = parseFloat(reserva.descuento_promocion    || 0);
  const porcentaje       = parseFloat(reserva.porcentaje_descuento || reserva.porcentaje_descuento_aplicado || 0);
  const ambosPresentan   = descFidelizacion > 0 && descPromocion > 0;

  if (tipo === 'ninguno') return null;

  return (
    <div className="mt-3 pt-3 border-t border-gray-200 bg-gray-50 -mx-4 px-4 pb-3 rounded-b-lg space-y-1.5">

      {descFidelizacion > 0 && (
        <div className={`flex items-center justify-between text-sm ${
          tipo === 'fidelizacion' ? '' : 'opacity-40'
        }`}>
          <span className={`flex items-center gap-1 ${
            tipo === 'fidelizacion' ? 'text-green-700 font-medium' : 'text-gray-500 line-through'
          }`}>
            <Award size={13} />
            Desc. fidelización
            {tipo === 'fidelizacion' && porcentaje > 0 && (
              <span className="ml-1 bg-green-100 text-green-600 text-[10px] px-1.5 py-0.5 rounded-full">
                {porcentaje}%
              </span>
            )}
          </span>
          <span className={tipo === 'fidelizacion' ? 'font-semibold text-green-700' : 'text-gray-400 line-through'}>
            -${descFidelizacion.toFixed(2)}
          </span>
        </div>
      )}

      {descPromocion > 0 && (
        <div className={`flex items-center justify-between text-sm ${
          tipo === 'promocion' ? '' : 'opacity-40'
        }`}>
          <span className={`flex items-center gap-1 ${
            tipo === 'promocion' ? 'text-orange-700 font-medium' : 'text-gray-500 line-through'
          }`}>
            <Tag size={13} /> Desc. promoción / beneficio
          </span>
          <span className={tipo === 'promocion' ? 'font-semibold text-orange-700' : 'text-gray-400 line-through'}>
            -${descPromocion.toFixed(2)}
          </span>
        </div>
      )}

      {ambosPresentan && (
        <div className="flex items-start gap-1.5 pt-0.5 text-[11px] text-gray-400 italic">
          <Info size={11} className="mt-0.5 flex-shrink-0" />
          <span>
            Tenías ambos descuentos disponibles. Se aplicó el mayor automáticamente
            ({tipo === 'fidelizacion'
              ? `fidelización $${descFidelizacion.toFixed(2)}`
              : `promoción $${descPromocion.toFixed(2)}`
            }).
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

function Pago() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isLoggedIn } = useAuth();

  const esContinuacion = location.state?.esContinuacion || false;
  const reservasData   = location.state?.reservas || (location.state?.reserva ? [location.state.reserva] : null);

  const [metodosPago, setMetodosPago]                   = useState([]);
  const [metodosSeleccionados, setMetodosSeleccionados] = useState([]);
  const [loading, setLoading]                           = useState(false);
  const [tieneFidelizacion, setTieneFidelizacion]       = useState(false);
  const [puntosDisponibles, setPuntosDisponibles]       = useState(0);
  const [valorPunto, setValorPunto]                     = useState(0.01);
  const [clienteInfo, setClienteInfo]                   = useState(null);

  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
  const mostrarMensaje = (tipo, texto) => setMensaje({ tipo, texto });
  const limpiarMensaje = ()            => setMensaje({ tipo: '', texto: '' });

  // ── Fidelización ──────────────────────────────────────────────────────────
  useEffect(() => {
    const verificarFidelizacion = async () => {
      const token = getAccessToken();
      if (!token) return;
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.TARJETAS_FIDELIDAD_ME}`);
        if (response.ok) {
          const data = await response.json();
          setTieneFidelizacion(data.estado === 'Activa');
          const puntos = parseFloat(data.saldo_puntos);
          setPuntosDisponibles(isNaN(puntos) ? 0 : Math.round(puntos));

          const configResponse = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.CONFIGURACION_FIDELIDAD}`);
          if (configResponse.ok) {
            const configData = await configResponse.json();
            if (configData?.length > 0) setValorPunto(parseFloat(configData[0].valor_punto || 0.01));
          }
        }
      } catch {
        setTieneFidelizacion(false);
        setPuntosDisponibles(0);
      }
    };
    if (isLoggedIn) verificarFidelizacion();
  }, [isLoggedIn]);

  // ── Métodos de pago ───────────────────────────────────────────────────────
  useEffect(() => {
    const token = getAccessToken();
    fetch(`${API_BASE_URL}${API_ENDPOINTS.METODOS_PAGO}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setMetodosPago(Array.isArray(data) ? data : []))
      .catch(() => setMetodosPago([]));
  }, []);

  // ── Info del cliente ──────────────────────────────────────────────────────
  useEffect(() => {
    const obtenerCliente = async () => {
      const token = getAccessToken();
      if (!token) return;
      try {
        const decoded = jwtDecode(token);
        const clienteId = decoded.cliente_id;
        if (!clienteId) return;

        const response = await authenticatedFetch(
          `${API_BASE_URL}${API_ENDPOINTS.CLIENTES}${clienteId}/`
        );
        if (response.ok) {
          const data = await response.json();
          setClienteInfo(data);
        }
      } catch (e) {
        console.error('Error obteniendo cliente:', e);
      }
    };
    if (isLoggedIn) obtenerCliente();
  }, [isLoggedIn]);

  // ── Cálculo de totales ────────────────────────────────────────────────────
  const calcularTotales = () => {
    if (!reservasData || reservasData.length === 0) {
      return { total: 0, subtotal: 0, totalDescuentoFidelizacion: 0, totalDescuentoPromocion: 0, reservas: [], numeroReservas: 0, noches: 0 };
    }

    let totalGeneral               = 0;
    let totalNoches                = 0;
    let totalDescuentoFidelizacion = 0;
    let totalDescuentoPromocion    = 0;
    let subtotal                   = 0;
    const detalleReservas = [];

    reservasData.forEach(reserva => {
      const costoConDescuento     = parseFloat(reserva.costo_total || 0);
      const costoSinDescuento     = parseFloat(reserva.precio_sin_descuento || reserva.costo_habitacion || costoConDescuento);
      const descuentoFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
      const descuentoPromocion    = parseFloat(reserva.descuento_promocion    || 0);
      const tipoDescuento         = resolverTipoDescuento(reserva);
      const porcentajeDescuento   = parseFloat(reserva.porcentaje_descuento_aplicado || reserva.porcentaje_descuento || 0);

      const noches = Math.ceil((new Date(reserva.fecha_salida) - new Date(reserva.fecha_entrada)) / (1000 * 60 * 60 * 24));

      totalGeneral               += costoConDescuento;
      totalNoches                += noches;
      subtotal                   += costoSinDescuento;

      if (tipoDescuento === 'fidelizacion') {
        totalDescuentoFidelizacion += descuentoFidelizacion;
      } else if (tipoDescuento === 'promocion') {
        totalDescuentoPromocion += descuentoPromocion;
      }

      detalleReservas.push({
        id:                    reserva.id,
        habitacion:            reserva.habitacion_numero || reserva.habitacion?.numero || 'N/A',
        fecha_entrada:         reserva.fecha_entrada,
        fecha_salida:          reserva.fecha_salida,
        noches,
        costo:                 costoConDescuento,
        precio_sin_descuento:  costoSinDescuento,
        descuento_fidelizacion: descuentoFidelizacion,
        descuento_promocion:   descuentoPromocion,
        tipo_descuento:        tipoDescuento,
        tipo_descuento_aplicado:       tipoDescuento,
        porcentaje_descuento:          porcentajeDescuento,
        porcentaje_descuento_aplicado: porcentajeDescuento,
        num_adultos:           reserva.num_adultos   || reserva.cantidad_adultos || 0,
        num_ninos:             reserva.num_ninos     || reserva.cantidad_ninos   || 0,
        cantidad_adultos:      reserva.num_adultos   || reserva.cantidad_adultos || 0,
        cantidad_ninos:        reserva.num_ninos     || reserva.cantidad_ninos   || 0,
        notas_cliente:         reserva.notas_cliente || '',
        promociones_aplicadas: reserva.promociones_aplicadas || [],
      });
    });

    return {
      total: totalGeneral, subtotal,
      totalDescuentoFidelizacion, totalDescuentoPromocion,
      reservas: detalleReservas,
      numeroReservas: reservasData.length,
      noches: totalNoches,
    };
  };

  const {
    total, subtotal,
    totalDescuentoFidelizacion, totalDescuentoPromocion,
    reservas, numeroReservas, noches,
  } = calcularTotales();

  const totalDescuentos = totalDescuentoFidelizacion + totalDescuentoPromocion;

  // ── Gestión de métodos ────────────────────────────────────────────────────
  const agregarMetodoPago  = () => setMetodosSeleccionados(p => [...p, { metodoId: '', monto: 0, esPuntos: false, esTarjetaCredito: false, puntos: 0 }]);
  const eliminarMetodoPago = (i) => setMetodosSeleccionados(p => p.filter((_, idx) => idx !== i));

  const actualizarMetodoPago = (index, campo, valor) => {
    const nuevos  = [...metodosSeleccionados];
    const metodo  = metodosPago.find(m => m.id === parseInt(valor));
    const esPuntos       = metodo?.nombre === 'Puntos de Fidelización' || metodo?.nombre === 'Canjeo con Puntos';
    const esTarjetaCredito = metodo?.nombre === 'Tarjeta de Crédito' || metodo?.nombre === 'Tarjeta de Crédito/Débito';

    if (campo === 'metodoId') {
      nuevos[index] = { ...nuevos[index], metodoId: valor, esPuntos, esTarjetaCredito, monto: 0, puntos: 0 };
    } else if (campo === 'puntos' && nuevos[index].esPuntos) {
      const pts    = parseInt(valor) || 0;
      nuevos[index] = { ...nuevos[index], puntos: pts, monto: pts * valorPunto };
    } else if (campo === 'monto') {
      nuevos[index][campo] = parseFloat(valor) || 0;
    }
    setMetodosSeleccionados(nuevos);
  };

  const calcularMontoAsignado = () => metodosSeleccionados.reduce((s, m) => s + (parseFloat(m.monto) || 0), 0);
  const calcularRestante      = () => total - calcularMontoAsignado();

  // ── Validación ────────────────────────────────────────────────────────────
  const validarMetodosPago = () => {
    if (metodosSeleccionados.length === 0) {
      mostrarMensaje('error', 'Debes agregar al menos un método de pago.');
      return false;
    }
    for (let i = 0; i < metodosSeleccionados.length; i++) {
      const m = metodosSeleccionados[i];
      if (!m.metodoId) { mostrarMensaje('error', `Selecciona un método para el ítem ${i + 1}.`); return false; }
      if (m.esPuntos) {
        if (m.puntos <= 0)              { mostrarMensaje('error', `Ingresa los puntos para el ítem ${i + 1}.`); return false; }
        if (m.puntos > puntosDisponibles) { mostrarMensaje('error', `No tienes suficientes puntos. Disponibles: ${puntosDisponibles}`); return false; }
      } else if (!m.esTarjetaCredito && m.monto <= 0) {
        mostrarMensaje('error', `Ingresa un monto válido para el ítem ${i + 1}.`); return false;
      }
    }
    const asignado = calcularMontoAsignado();
    if (Math.abs(asignado - total) > 0.01) {
      mostrarMensaje('error', `El monto asignado ($${asignado.toFixed(2)}) debe coincidir con el total ($${total.toFixed(2)}).`);
      return false;
    }
    return true;
  };

  // ── Navegar a DetallePago guardando en localStorage ───────────────────────
  const navegarADetallePago = (detalleState) => {
    // Guardar el state completo en localStorage, indexado por cada reserva.id
    guardarComprobanteEnStorage(reservasData, detalleState);
    navigate('/detalle-pago', { state: detalleState });
  };

  // ── Pago con Stripe ───────────────────────────────────────────────────────
  const procesarPagoConStripe = async (paymentData) => {
    const token = getAccessToken();
    try {
      const pagosCreados = [];
      let puntosAcumuladosTotal = 0;
      let informacionPuntos     = null;

      for (const reserva of reservasData) {
        const montoPago = parseFloat(reserva.costo_total || 0);
        const pagoResponse = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.PAGOS}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ reserva_id: reserva.id, monto: montoPago, estado: 'Pagado', referencia_externa: paymentData.paymentIntentId || '' })
        });
        if (!pagoResponse.ok) throw new Error(`Error al crear pago para reserva ${reserva.id}`);
        const pagoData = await pagoResponse.json();

        if (pagoData.puntos_info) {
          puntosAcumuladosTotal += pagoData.puntos_info.puntos_ganados || 0;
          informacionPuntos      = pagoData.puntos_info;
        }

        const metodoCreditCard = metodosPago.find(m => m.nombre === 'Tarjeta de Crédito' || m.nombre === 'Tarjeta de Crédito/Débito');
        if (metodoCreditCard) {
          await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.DETALLES_PAGO}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ pago_id: pagoData.id, metodo_id: metodoCreditCard.id, monto_parcial: montoPago, referencia: paymentData.paymentIntentId || '' })
          });
        }

        await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.RESERVAS}${reserva.id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ estado: 'Confirmada' })
        });

        pagosCreados.push(pagoData);
      }

      let puntosInfo = null;
      if (puntosAcumuladosTotal > 0 && informacionPuntos) {
        puntosInfo = {
          puntos_ganados:      puntosAcumuladosTotal,
          puntos_totales:      puntosAcumuladosTotal,
          valor_obtenido:      puntosAcumuladosTotal,
          saldo_actual:        informacionPuntos.saldo_actual,
          saldo_cli:           informacionPuntos.saldo_actual,
          nivel_actual:        informacionPuntos.nivel_actual || 'Bronce',
          nivel:               informacionPuntos.nivel_actual || 'Bronce',
          porcentaje_aplicado: informacionPuntos.porcentaje_aplicado,
          fecha_expiracion:    informacionPuntos.fecha_expiracion,
        };
      }

      const detalleState = {
        datosPago: {
          fecha: new Date().toISOString(),
          total,
          payment_intent_id: paymentData.paymentIntentId || '',
          metodos: [{ nombre: 'Tarjeta de Crédito (Stripe)' }],
          cliente: clienteInfo,
        },
        puntosGanados: puntosInfo,
        reservas, numeroReservas, noches, esContinuacion,
        tieneFidelizacion: puntosInfo !== null,
      };

      navegarADetallePago(detalleState);
    } catch (error) {
      console.error('Error procesando pago:', error);
      throw error;
    }
  };

  // ── Pago manual ───────────────────────────────────────────────────────────
  const procesarPago = async () => {
    if (!reservasData || reservasData.length === 0) { mostrarMensaje('error', 'No hay reservas para procesar.'); return; }
    if (!validarMetodosPago()) return;

    setLoading(true); limpiarMensaje();
    const token = getAccessToken();

    try {
      const pagosCreados = [];
      let puntosAcumuladosTotal = 0;
      let informacionPuntos     = null;

      for (const reserva of reservasData) {
        const montoPago = parseFloat(reserva.costo_total || 0);
        const pagoResponse = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.PAGOS}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ reserva_id: reserva.id, monto: montoPago, estado: 'Pagado' })
        });
        if (!pagoResponse.ok) {
          const err = await pagoResponse.json();
          throw new Error(err.detail || `Error al crear pago para reserva ${reserva.id}`);
        }
        const pagoData = await pagoResponse.json();

        if (pagoData.puntos_info) {
          puntosAcumuladosTotal += pagoData.puntos_info.puntos_ganados;
          informacionPuntos      = pagoData.puntos_info;
        }

        for (const metodo of metodosSeleccionados) {
          await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.DETALLES_PAGO}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ pago_id: pagoData.id, metodo_id: parseInt(metodo.metodoId), monto_parcial: metodo.monto })
          });
          if (metodo.esPuntos && metodo.puntos > 0) {
            await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.CANJEOS}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({ reserva_id: reserva.id, puntos_usados: metodo.puntos, valor_dinero: metodo.monto, tipo: 'descuento', estado: 'Canjeado' })
            });
          }
        }

        await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.RESERVAS}${reserva.id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ estado: 'Confirmada' })
        });

        pagosCreados.push({
          ...pagoData,
          reserva,
          metodos: metodosSeleccionados.map(m => ({
            ...m,
            nombre: metodosPago.find(mp => mp.id === parseInt(m.metodoId))?.nombre,
          }))
        });
      }

      let puntosInfo = null;
      if (puntosAcumuladosTotal > 0 && informacionPuntos) {
        puntosInfo = {
          puntos_totales:      puntosAcumuladosTotal,
          saldo_actual:        informacionPuntos.saldo_actual,
          nivel_actual:        informacionPuntos.nivel_actual || 'Bronce',
          porcentaje_aplicado: informacionPuntos.porcentaje_aplicado,
          fecha_expiracion:    informacionPuntos.fecha_expiracion,
        };
      }

      const detalleState = {
        datosPago: {
          fecha: new Date().toISOString(),
          pagos: pagosCreados,
          total,
          cliente: { ...clienteInfo, email: clienteInfo?.email || jwtDecode(getAccessToken())?.email || '' },
          metodos: metodosSeleccionados.map(m => ({
            ...m,
            nombre: metodosPago.find(mp => mp.id === parseInt(m.metodoId))?.nombre,
          }))
        },
        puntosGanados: puntosInfo,
        reservas, numeroReservas, noches, esContinuacion,
        tieneFidelizacion: puntosInfo !== null && puntosInfo.puntos_totales > 0,
      };

      navegarADetallePago(detalleState);
    } catch (error) {
      console.error('Error:', error);
      mostrarMensaje('error', error.message || 'Error al procesar el pago.');
    } finally {
      setLoading(false);
    }
  };

  // ── Sin reservas ──────────────────────────────────────────────────────────
  if (!reservasData || reservasData.length === 0) {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4 pt-32">
          <div className="w-full max-w-md bg-white p-8 rounded-xl shadow-2xl text-center border-t-8 border-gray-800">
            <AlertCircle size={64} className="text-gray-600 mx-auto mb-4" />
            <h1 className="text-2xl font-light text-gray-800 mb-2">No hay reservas para procesar</h1>
            <p className="text-gray-500 mb-6">Por favor, selecciona una reserva desde el sistema.</p>
            <button
              onClick={() => navigate('/habitaciones')}
              className="w-full bg-gray-800 hover:bg-gray-700 text-white font-semibold py-3 px-4 rounded-lg transition duration-300 flex items-center justify-center shadow-lg"
            >
              <ChevronRight size={20} className="mr-2" /> Ir a Reservas
            </button>
          </div>
        </div>
      </>
    );
  }

  const montoRestante       = calcularRestante();
  const tieneTarjetaCredito = metodosSeleccionados.some(m => m.esTarjetaCredito);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <Header />
      <div className="min-h-screen bg-gray-100 pt-32 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-8">

          <button
            onClick={() => navigate(-1)}
            className="fixed top-24 left-4 z-50 p-3 bg-gray-800 text-white rounded-full shadow-lg hover:bg-gray-700 transition duration-300 hidden lg:flex items-center justify-center"
            title="Volver"
          >
            <ArrowLeft size={24} />
          </button>

          {/* ── Columna izquierda ── */}
          <div className="lg:w-7/12 space-y-8">
            <div className="bg-white p-6 md:p-8 rounded-2xl shadow-xl">

              <div className="border-b border-gray-300 pb-4 mb-6 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <CreditCard size={48} className="text-gray-800" />
                  <div>
                    <h1 className="text-3xl font-light text-gray-900">Procesar Pago</h1>
                    <p className="text-sm text-gray-500 mt-1">
                      {numeroReservas} {numeroReservas === 1 ? 'Reserva' : 'Reservas'} — {noches} {noches === 1 ? 'Noche' : 'Noches'}
                    </p>
                  </div>
                </div>
                {esContinuacion && (
                  <span className="bg-gray-200 text-gray-800 text-xs font-semibold px-3 py-1 rounded-full flex items-center">
                    <TrendingUp size={14} className="mr-1" /> Completando pago pendiente
                  </span>
                )}
              </div>

              {/* Banner fidelización */}
              {tieneFidelizacion && (
                <div className="p-4 mb-6 bg-yellow-100 border-l-4 border-yellow-700 text-yellow-800 rounded-lg flex items-start space-x-2">
                  <Gift size={20} className="flex-shrink-0 mt-0.5 text-yellow-700" />
                  <div>
                    <p className="font-light">Ganarás puntos con esta compra.</p>
                    <p className="text-sm mt-1">Puntos disponibles: <strong>{puntosDisponibles}</strong> (${(puntosDisponibles * valorPunto).toFixed(2)})</p>
                  </div>
                </div>
              )}

              <Alert
                type={mensaje.tipo === 'error' ? 'error' : 'success'}
                message={mensaje.texto}
                dismissible
                onDismiss={limpiarMensaje}
                className="mb-6"
              />

              {/* Detalle de reservas */}
              <div className="mb-8">
                <h3 className="text-xl font-light text-gray-800 mb-4 border-b border-gray-300 pb-2">
                  <Hotel size={20} className="inline-block mr-2 text-gray-600" /> Detalle de Reservas
                </h3>
                <div className="space-y-4 max-h-96 overflow-y-auto pr-2">
                  {reservas.map(reserva => {
                    const tieneDescuento = reserva.descuento_fidelizacion > 0 || reserva.descuento_promocion > 0;
                    const montoDesc      = montoDescuentoAplicado(reserva);

                    return (
                      <div key={reserva.id} className="p-4 rounded-lg border border-gray-200 transition duration-300 hover:shadow-lg overflow-hidden">
                        <div className="flex justify-between items-start pb-2 border-b border-gray-200">
                          <div className="space-y-1">
                            <span className="text-sm font-light text-gray-600">Reserva #{reserva.id}</span>
                            {tieneDescuento && (
                              <div>
                                <DescuentoBadge tipo={reserva.tipo_descuento} />
                              </div>
                            )}
                          </div>
                          <div className="text-right">
                            {tieneDescuento && (
                              <>
                                <p className="text-sm text-gray-400 line-through">${reserva.precio_sin_descuento.toFixed(2)}</p>
                                {reserva.porcentaje_descuento > 0 && (
                                  <p className="text-xs text-green-600 font-medium">-{reserva.porcentaje_descuento}%</p>
                                )}
                                <p className="text-xs text-green-600 font-medium">-${montoDesc.toFixed(2)}</p>
                              </>
                            )}
                            <span className="text-xl font-medium text-gray-900">${reserva.costo.toFixed(2)}</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-y-2 gap-x-4 mt-3 text-sm text-gray-600">
                          <InfoItemSmall icon={Hotel}        label="Habitación" value={reserva.habitacion} />
                          <InfoItemSmall icon={Moon}         label="Noches"     value={`${reserva.noches}`} />
                          <InfoItemSmall icon={ChevronRight} label="Check-in"   value={new Date(reserva.fecha_entrada).toLocaleDateString('es-ES')} />
                          <InfoItemSmall icon={ChevronLeft}  label="Check-out"  value={new Date(reserva.fecha_salida).toLocaleDateString('es-ES')} />
                          <InfoItemSmall icon={User}         label="Adultos"    value={`${reserva.cantidad_adultos}`} />
                          <InfoItemSmall icon={Users}        label="Niños"      value={`${reserva.cantidad_ninos}`} />
                        </div>

                        {tieneDescuento && <DesgloseDescuentoReserva reserva={reserva} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* ── Columna derecha ── */}
          <div className="lg:w-5/12 space-y-8 sticky top-24 h-fit">
            <div className="bg-white p-6 md:p-8 rounded-2xl shadow-xl border-t-4 border-gray-800">

              {/* Métodos de pago */}
              <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xl font-light text-gray-800 flex items-center">
                    <CreditCard size={20} className="mr-2 text-gray-700" /> Métodos de Pago
                  </h3>
                  <button onClick={agregarMetodoPago} disabled={loading}
                    className="flex items-center px-3 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-700 transition text-sm">
                    <Plus size={16} className="mr-1" /> Agregar
                  </button>
                </div>

                {metodosSeleccionados.length === 0 ? (
                  <div className="p-4 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300 text-center text-gray-500">
                    <p className="text-sm">Haz clic en "Agregar" para seleccionar métodos de pago</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {metodosSeleccionados.map((metodo, index) => (
                      <div key={index} className="p-4 bg-gray-50 rounded-lg border border-gray-300">
                        <div className="flex justify-between items-start mb-3">
                          <span className="text-sm font-medium text-gray-700">Método {index + 1}</span>
                          <button onClick={() => eliminarMetodoPago(index)} className="text-red-600 hover:text-red-800 transition">
                            <X size={18} />
                          </button>
                        </div>
                        <select
                          value={metodo.metodoId}
                          onChange={e => actualizarMetodoPago(index, 'metodoId', e.target.value)}
                          disabled={loading}
                          className="w-full p-2 mb-3 border border-gray-400 rounded-lg text-sm"
                        >
                          <option value="">Seleccione método...</option>
                          {metodosPago.filter(m => m.nombre !== 'PayPal').map(m => (
                            <option key={m.id} value={m.id}>{m.nombre}</option>
                          ))}
                        </select>

                        {metodo.esPuntos ? (
                          <div>
                            <label className="block text-sm text-gray-600 mb-1 flex items-center">
                              <Coins size={14} className="mr-1" /> Puntos a usar
                            </label>
                            <input
                              type="number"
                              value={metodo.puntos || ''}
                              onChange={e => actualizarMetodoPago(index, 'puntos', e.target.value)}
                              placeholder="0" min="0" max={puntosDisponibles}
                              className="w-full p-2 border border-gray-400 rounded-lg text-sm"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Equivalente: ${metodo.monto.toFixed(2)} ({(valorPunto * 100).toFixed(0)}¢ por punto)
                            </p>
                          </div>
                        ) : metodo.esTarjetaCredito ? (
                          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                            <p className="text-sm text-blue-800 flex items-center">
                              <Lock size={16} className="mr-2" /> Se procesará con Stripe (${total.toFixed(2)})
                            </p>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-sm text-gray-600 mb-1 flex items-center">
                              <DollarSign size={14} className="mr-1" /> Monto
                            </label>
                            <input
                              type="number"
                              value={metodo.monto || ''}
                              onChange={e => actualizarMetodoPago(index, 'monto', e.target.value)}
                              placeholder="0.00" step="0.01" min="0" max={total}
                              className="w-full p-2 border border-gray-400 rounded-lg text-sm"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Panel Stripe */}
              {tieneTarjetaCredito && clienteInfo && (
                <div className="mb-6 p-5 bg-white rounded-xl border-2 border-gray-800 shadow-md">
                  <h4 className="text-lg font-light text-gray-800 mb-4 flex items-center">
                    <Lock size={18} className="mr-2 text-gray-700" /> Información de Pago Seguro
                  </h4>
                  <PagoStripe
                    total={total}
                    reservaIds={reservasData.map(r => r.id)}
                    onPagoExitoso={procesarPagoConStripe}
                    onError={error => mostrarMensaje('error', error)}
                  />
                </div>
              )}

              {tieneTarjetaCredito && !clienteInfo && (
                <div className="mb-6 p-5 bg-gray-50 rounded-xl border border-gray-300">
                  <div className="text-sm text-gray-500 flex items-center justify-center">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Cargando información del cliente...
                  </div>
                </div>
              )}

              {/* Resumen de totales */}
              <div className="pt-6 border-t border-gray-300 space-y-2">
                {totalDescuentos > 0 && (
                  <>
                    <div className="flex justify-between items-center text-sm text-gray-600">
                      <span>Subtotal (sin descuento):</span>
                      <span className="font-medium">${subtotal.toFixed(2)}</span>
                    </div>

                    {totalDescuentoFidelizacion > 0 && (
                      <div className="flex justify-between items-center text-sm text-green-700">
                        <span className="flex items-center">
                          <Award size={14} className="mr-1" /> Desc. fidelización aplicado:
                        </span>
                        <span className="font-medium">-${totalDescuentoFidelizacion.toFixed(2)}</span>
                      </div>
                    )}
                    {totalDescuentoPromocion > 0 && (
                      <div className="flex justify-between items-center text-sm text-orange-700">
                        <span className="flex items-center">
                          <Tag size={14} className="mr-1" /> Desc. promoción / beneficio:
                        </span>
                        <span className="font-medium">-${totalDescuentoPromocion.toFixed(2)}</span>
                      </div>
                    )}
                  </>
                )}

                <div className="flex justify-between items-center text-sm text-gray-600">
                  <span>Monto asignado:</span>
                  <span className="font-medium">${calcularMontoAsignado().toFixed(2)}</span>
                </div>
                <div className={`flex justify-between items-center text-lg font-medium ${
                  montoRestante < 0 ? 'text-red-600' : montoRestante > 0 ? 'text-orange-600' : 'text-green-600'
                }`}>
                  <span>Restante:</span>
                  <span>${montoRestante.toFixed(2)}</span>
                </div>
                <div className="pt-3 border-t-2 border-gray-400 flex justify-between items-center">
                  <span className="text-lg font-semibold text-gray-800">TOTAL A PAGAR:</span>
                  <span className="text-2xl font-bold text-gray-900">${total.toFixed(2)}</span>
                </div>
              </div>

              {!tieneTarjetaCredito && (
                <button
                  onClick={procesarPago}
                  disabled={loading || metodosSeleccionados.length === 0 || Math.abs(montoRestante) > 0.01}
                  className={`w-full py-4 mt-4 rounded-xl font-light text-white transition duration-300 shadow-lg flex items-center justify-center ${
                    loading || metodosSeleccionados.length === 0 || Math.abs(montoRestante) > 0.01
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-gray-800 hover:bg-gray-700 hover:scale-[1.01] active:scale-95'
                  }`}
                >
                  {loading ? <LoadingSpinner /> : <><CheckCircle size={20} className="mr-2" /> Confirmar Pago</>}
                </button>
              )}
            </div>

            <div className="text-center text-sm text-gray-500 mt-4">
              <Lock size={16} className="inline-block mr-1" />
              Tu información está protegida con cifrado SSL.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default Pago;