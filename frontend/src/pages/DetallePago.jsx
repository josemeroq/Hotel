import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Download, CheckCircle, ArrowLeft, Gift, Award,
  DollarSign, Calendar, Hotel, TrendingUp, Trophy, Sparkles,
  Target, CreditCard, Tag, User, Phone, Mail, MapPin,
  Hash, Moon, Users, Printer, ChevronRight, Shield
} from 'lucide-react';
import Header from '../components/Header';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers para determinar el tipo de descuento de cada reserva
// ─────────────────────────────────────────────────────────────────────────────

function resolverTipoDescuento(reserva) {
  const tipoBackend = reserva.tipo_descuento_aplicado || reserva.tipo_descuento || 'ninguno';
  if (tipoBackend !== 'ninguno') return tipoBackend;

  const descFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
  const descPromocion    = parseFloat(reserva.descuento_promocion    || 0);
  const descGenerico     = parseFloat(reserva.descuento || 0);

  if (descFidelizacion > 0 && descPromocion > 0)
    return descFidelizacion >= descPromocion ? 'fidelizacion' : 'promocion';
  if (descFidelizacion > 0) return 'fidelizacion';
  if (descPromocion    > 0) return 'promocion';
  if (descGenerico     > 0) return 'fidelizacion';
  return 'ninguno';
}

function montoDescuentoAplicado(reserva) {
  const tipo = resolverTipoDescuento(reserva);
  if (tipo === 'fidelizacion') return parseFloat(reserva.descuento_fidelizacion || reserva.descuento || 0);
  if (tipo === 'promocion')    return parseFloat(reserva.descuento_promocion    || reserva.descuento || 0);
  return 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Número de comprobante legible
// ─────────────────────────────────────────────────────────────────────────────
function generarNumeroComprobante(datosPago) {
  if (datosPago?.payment_intent_id) {
    return datosPago.payment_intent_id.slice(-10).toUpperCase();
  }
  return `MR-${Date.now().toString().slice(-8)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente: Badge de nivel
// ─────────────────────────────────────────────────────────────────────────────
const NivelBadge = ({ nivel }) => {
  const configs = {
    platino: { bg: 'bg-cyan-100', text: 'text-cyan-800', border: 'border-cyan-300', emoji: '💎' },
    oro:     { bg: 'bg-yellow-100', text: 'text-yellow-800', border: 'border-yellow-300', emoji: '🥇' },
    plata:   { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', emoji: '🥈' },
    bronce:  { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', emoji: '🥉' },
  };
  const key = nivel?.toLowerCase().trim() || 'bronce';
  const cfg = configs[key] || configs.bronce;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.bg} ${cfg.text} ${cfg.border}`}>
      {cfg.emoji} {nivel}
    </span>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Componente: Fila de info del comprobante
// ─────────────────────────────────────────────────────────────────────────────
const ComprobanteRow = ({ label, value, highlight = false, mono = false }) => (
  <div className={`flex justify-between items-center py-2.5 border-b border-dashed border-gray-200 last:border-0 ${highlight ? 'font-bold text-gray-900' : ''}`}>
    <span className="text-sm text-gray-500">{label}</span>
    <span className={`text-sm ${highlight ? 'text-gray-900 font-bold' : 'text-gray-800 font-medium'} ${mono ? 'font-mono' : ''}`}>
      {value}
    </span>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// Sección del cliente
// ─────────────────────────────────────────────────────────────────────────────
const SeccionCliente = ({ datosPago, nivelActual, tieneFidelizacion }) => {
  const cliente = datosPago?.cliente || {};
  const nombre  = cliente.nombre || datosPago?.cliente_nombre || 'N/A';
  const email   = cliente.email  || cliente.correo_electronico || cliente.usuario?.email || datosPago?.cliente_email || 'N/A';
  const tel     = cliente.telefono || null;
  const dir     = cliente.direccion || null;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
      {/* Cabecera */}
      <div className="bg-gray-900 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
            <User size={20} className="text-white" />
          </div>
          <div>
            <p className="text-xs text-gray-400 uppercase tracking-widest">Huésped</p>
            <p className="text-white font-semibold text-lg leading-tight">{nombre}</p>
          </div>
        </div>
        {tieneFidelizacion && <NivelBadge nivel={nivelActual} />}
      </div>

      {/* Datos */}
      <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
            <Mail size={14} className="text-gray-500" />
          </div>
          <div>
            <p className="text-[10px] text-gray-400 uppercase tracking-wide">Email</p>
            <p className="text-sm font-medium text-gray-800 break-all">{email}</p>
          </div>
        </div>

        {tel && (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
              <Phone size={14} className="text-gray-500" />
            </div>
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Teléfono</p>
              <p className="text-sm font-medium text-gray-800">{tel}</p>
            </div>
          </div>
        )}

        {dir && (
          <div className="flex items-center gap-2.5 sm:col-span-2">
            <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
              <MapPin size={14} className="text-gray-500" />
            </div>
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Dirección</p>
              <p className="text-sm font-medium text-gray-800">{dir}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Desglose de descuento por reserva
// ─────────────────────────────────────────────────────────────────────────────
function DesglosDescuentoReserva({ reserva, nivelActual }) {
  const tipo             = resolverTipoDescuento(reserva);
  const montoDesc        = montoDescuentoAplicado(reserva);
  const porcentaje       = parseFloat(reserva.porcentaje_descuento || reserva.porcentaje_descuento_aplicado || 0);
  const precioBruto      = parseFloat(reserva.precio_sin_descuento || reserva.costo_habitacion || reserva.costo || 0);
  const descFidelizacion = parseFloat(reserva.descuento_fidelizacion || 0);
  const descPromocion    = parseFloat(reserva.descuento_promocion    || 0);
  const ambosPresentan   = descFidelizacion > 0 && descPromocion > 0;

  if (tipo === 'ninguno' || montoDesc <= 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-gray-100 space-y-1.5">
      <div className="flex justify-between text-xs text-gray-400">
        <span>Precio sin descuento</span>
        <span className="line-through">${(precioBruto > 0 ? precioBruto : reserva.costo + montoDesc).toFixed(2)}</span>
      </div>

      {descFidelizacion > 0 && (
        <div className={`flex items-center justify-between text-sm ${tipo !== 'fidelizacion' ? 'opacity-40' : ''}`}>
          <span className={`flex items-center gap-1 ${tipo === 'fidelizacion' ? 'text-green-700 font-semibold' : 'text-gray-400 line-through'}`}>
            <Award size={13} />
            Nivel {nivelActual || 'Bronce'}
            {tipo === 'fidelizacion' && porcentaje > 0 && (
              <span className="ml-1 bg-green-100 text-green-600 text-[10px] px-1.5 py-0.5 rounded-full">{porcentaje}%</span>
            )}
          </span>
          <span className={tipo === 'fidelizacion' ? 'font-bold text-green-700' : 'text-gray-400 line-through'}>
            -${descFidelizacion.toFixed(2)}
          </span>
        </div>
      )}

      {descPromocion > 0 && (
        <div className={`flex items-center justify-between text-sm ${tipo !== 'promocion' ? 'opacity-40' : ''}`}>
          <span className={`flex items-center gap-1 ${tipo === 'promocion' ? 'text-orange-700 font-semibold' : 'text-gray-400 line-through'}`}>
            <Tag size={13} /> Promoción
          </span>
          <span className={tipo === 'promocion' ? 'font-bold text-orange-700' : 'text-gray-400 line-through'}>
            -${descPromocion.toFixed(2)}
          </span>
        </div>
      )}

      {!descFidelizacion && !descPromocion && montoDesc > 0 && (
        <div className="flex items-center justify-between text-sm">
          <span className={`flex items-center gap-1 ${tipo === 'fidelizacion' ? 'text-green-700' : 'text-orange-700'} font-semibold`}>
            {tipo === 'fidelizacion' ? <Award size={13} /> : <Tag size={13} />}
            {tipo === 'fidelizacion' ? `Nivel ${nivelActual || 'Bronce'}` : 'Promoción'}
            {porcentaje > 0 && (
              <span className={`ml-1 text-[10px] px-1.5 py-0.5 rounded-full ${tipo === 'fidelizacion' ? 'bg-green-100 text-green-600' : 'bg-orange-100 text-orange-600'}`}>
                {porcentaje}%
              </span>
            )}
          </span>
          <span className={`font-bold ${tipo === 'fidelizacion' ? 'text-green-700' : 'text-orange-700'}`}>
            -${montoDesc.toFixed(2)}
          </span>
        </div>
      )}

      {ambosPresentan && (
        <p className="text-[10px] text-gray-400 italic">Se aplicó el mayor — el otro quedó sin efecto.</p>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────────────────────────────────────
function DetallePago() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    datosPago,
    puntosGanados,
    reservas,
    numeroReservas,
    noches,
    esContinuacion,
    tieneFidelizacion
  } = location.state || {};
  console.log('datosPago completo:', datosPago);
  console.log('cliente objeto:', datosPago?.cliente);
  const obtenerValor = (obj, ...claves) => {
    if (!obj) return null;
    for (const clave of claves) {
      const valor = obj[clave];
      if (valor !== undefined && valor !== null) {
        const num = Number(valor);
        if (!isNaN(num)) return num;
        return valor;
      }
    }
    return null;
  };

  const puntosGanadosValor      = obtenerValor(puntosGanados, 'puntos_ganados', 'puntos_totales', 'valor_obtenido', 'puntos');
  const saldoActualValor        = obtenerValor(puntosGanados, 'nuevo_saldo', 'saldo_actual', 'saldo_cli', 'saldo');
  const nivelActualValor        = obtenerValor(puntosGanados, 'nivel_actual', 'nivel') || 'Bronce';
  const porcentajeAplicadoValor = obtenerValor(puntosGanados, 'porcentaje_aplicado', 'porcentaje');
  const fechaExpiracionValor    = obtenerValor(puntosGanados, 'fecha_expiracion', 'expiracion');
  const puntosEstatusValor      = obtenerValor(puntosGanados, 'puntos_estatus_acumulados', 'puntos_estatus', 'estatus');
  const dolaresValor            = obtenerValor(puntosGanados, 'equivalente_dolares', 'dolares', 'valor_dolares');

  const tieneFidelizacionReal = tieneFidelizacion || (puntosGanados && Object.keys(puntosGanados).length > 0);
  const mostrarFidelizacion   = tieneFidelizacionReal && puntosGanados && puntosGanadosValor > 0;
  const numComprobante        = datosPago ? generarNumeroComprobante(datosPago) : '';

  // ── Calcular totales de descuento ──
  const totalDescuentos = reservas?.reduce((acc, r) => acc + montoDescuentoAplicado(r), 0) || 0;
  const subtotalBruto   = datosPago ? datosPago.total + totalDescuentos : 0;

  // ─────────────────────────────────────────────────────────────────
  // Generar PDF / Imprimir
  // ─────────────────────────────────────────────────────────────────
  const generarPDF = () => {
    if (!datosPago) return;
    const printWindow = window.open('', '', 'width=900,height=700');
    const cliente     = datosPago?.cliente || {};
    const nombreCliente = cliente.nombre || datosPago?.cliente_nombre || 'N/A';
    const emailCliente  = cliente.email  || datosPago?.cliente_email  || 'N/A';
    const telCliente    = cliente.telefono || '';
    const dirCliente    = cliente.direccion || '';

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Comprobante #${numComprobante} — Hotel Manta Real</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background:#fff;color:#1f2937;padding:48px}
    .page{max-width:780px;margin:0 auto}

    /* Header */
    .hotel-header{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:24px;border-bottom:3px solid #1f2937;margin-bottom:32px}
    .hotel-name{font-size:28px;font-weight:200;letter-spacing:4px;color:#1f2937}
    .hotel-sub{font-size:11px;color:#6b7280;letter-spacing:2px;text-transform:uppercase;margin-top:4px}
    .badge-ok{background:#10b981;color:#fff;padding:8px 18px;border-radius:20px;font-size:13px;font-weight:700;letter-spacing:1px}

    /* Comprobante meta */
    .meta{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:20px;margin-bottom:28px}
    .meta-item label{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;display:block;margin-bottom:4px}
    .meta-item span{font-size:14px;font-weight:700;color:#1f2937;font-family:monospace}

    /* Sección */
    .section{margin-bottom:28px}
    .section-title{font-size:13px;text-transform:uppercase;letter-spacing:2px;color:#6b7280;border-bottom:1px solid #e5e7eb;padding-bottom:8px;margin-bottom:16px;font-weight:600}

    /* Cliente */
    .cliente-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .c-item label{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px;display:block}
    .c-item span{font-size:14px;font-weight:600;color:#1f2937}

    /* Reserva card */
    .reserva-card{border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:12px}
    .res-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
    .res-titulo{font-size:15px;font-weight:700;color:#1f2937}
    .res-total{font-size:16px;font-weight:800;color:#1f2937}
    .res-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:13px}
    .res-cell label{font-size:10px;text-transform:uppercase;color:#9ca3af;display:block;margin-bottom:2px}
    .desc-bar{background:#f0fdf4;border-top:1px solid #bbf7d0;margin:12px -16px -16px;padding:10px 16px;border-radius:0 0 8px 8px;display:flex;justify-content:space-between;font-size:12px;color:#166534;font-weight:600}
    .desc-bar-promo{background:#fff7ed;border-top:1px solid #fed7aa;color:#92400e}
    .original-price{font-size:11px;color:#9ca3af;text-decoration:line-through;text-align:right;margin-top:2px}

    /* Total */
    .totales{border:2px solid #1f2937;border-radius:10px;padding:20px}
    .total-row{display:flex;justify-content:space-between;padding:5px 0;font-size:14px;color:#4b5563}
    .total-row.subtotal{color:#9ca3af;font-size:13px}
    .total-row.descuento{color:#16a34a}
    .total-row.final{border-top:2px solid #1f2937;margin-top:12px;padding-top:14px;font-size:22px;font-weight:800;color:#1f2937}

    /* Puntos */
    .puntos-section{background:linear-gradient(135deg,#78350f,#b45309);color:#fff;border-radius:10px;padding:24px;margin-bottom:28px}
    .puntos-title{font-size:16px;font-weight:700;margin-bottom:16px}
    .puntos-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
    .p-card{background:rgba(255,255,255,.15);border-radius:6px;padding:12px;text-align:center}
    .p-label{font-size:10px;text-transform:uppercase;letter-spacing:1px;opacity:.85;margin-bottom:6px}
    .p-val{font-size:18px;font-weight:800}

    /* Footer */
    .footer{text-align:center;margin-top:40px;padding-top:24px;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:12px}
    .footer strong{color:#4b5563;display:block;font-size:14px;margin-bottom:4px}

    @media print{body{padding:20px}}
  </style>
</head>
<body>
<div class="page">

  <!-- Header -->
  <div class="hotel-header">
    <div>
      <div class="hotel-name">HOTEL MANTA REAL</div>
      <div class="hotel-sub">Comprobante de Pago</div>
    </div>
    <div class="badge-ok">✓ PAGO CONFIRMADO</div>
  </div>

  <!-- Meta del comprobante -->
  <div class="meta">
    <div class="meta-item"><label>N° Comprobante</label><span>${numComprobante}</span></div>
    <div class="meta-item"><label>Fecha de Pago</label><span>${new Date(datosPago.fecha).toLocaleDateString('es-ES', { day:'2-digit', month:'short', year:'numeric' })}</span></div>
    <div class="meta-item"><label>Método de Pago</label><span>${datosPago.metodos?.map(m => m.nombre).join(', ') || 'Tarjeta'}</span></div>
  </div>

  <!-- Datos del cliente -->
  <div class="section">
    <div class="section-title">Datos del Huésped</div>
    <div class="cliente-grid">
      <div class="c-item"><label>Nombre completo</label><span>${nombreCliente}</span></div>
      <div class="c-item"><label>Email</label><span>${emailCliente}</span></div>
      ${telCliente ? `<div class="c-item"><label>Teléfono</label><span>${telCliente}</span></div>` : ''}
      ${dirCliente ? `<div class="c-item"><label>Dirección</label><span>${dirCliente}</span></div>` : ''}
    </div>
  </div>

  <!-- Reservas -->
  <div class="section">
    <div class="section-title">Detalle de Reservas — ${numeroReservas} reserva(s) · ${noches} noche(s)</div>
    ${reservas.map(r => {
      const tipo      = resolverTipoDescuento(r);
      const montoDesc = montoDescuentoAplicado(r);
      const porcentaje = parseFloat(r.porcentaje_descuento || r.porcentaje_descuento_aplicado || 0);
      const precioOriginal = parseFloat(r.precio_sin_descuento || 0) || (r.costo + montoDesc);
      const esPromo  = tipo === 'promocion';
      const labelDesc = esPromo
        ? `🔥 Descuento promoción`
        : `⭐ Nivel ${nivelActualValor}${porcentaje > 0 ? ` (${porcentaje}%)` : ''}`;

      return `
      <div class="reserva-card">
        <div class="res-header">
          <div class="res-titulo">Reserva #${r.id} — Hab. ${r.habitacion}</div>
          <div>
            ${montoDesc > 0 ? `<div class="original-price">$${precioOriginal.toFixed(2)}</div>` : ''}
            <div class="res-total">$${r.costo.toFixed(2)}</div>
          </div>
        </div>
        <div class="res-grid">
          <div class="res-cell"><label>Check-in</label>${new Date(r.fecha_entrada).toLocaleDateString('es-ES')}</div>
          <div class="res-cell"><label>Check-out</label>${new Date(r.fecha_salida).toLocaleDateString('es-ES')}</div>
          <div class="res-cell"><label>Noches</label>${r.noches}</div>
          <div class="res-cell"><label>Huéspedes</label>${r.num_adultos || 1} adulto(s)${r.num_ninos > 0 ? `, ${r.num_ninos} niño(s)` : ''}</div>
        </div>
        ${montoDesc > 0 ? `
        <div class="desc-bar ${esPromo ? 'desc-bar-promo' : ''}">
          <span>${labelDesc} — Precio original: $${precioOriginal.toFixed(2)}</span>
          <span>-$${montoDesc.toFixed(2)}</span>
        </div>` : ''}
      </div>`;
    }).join('')}
  </div>

  <!-- Totales -->
  <div class="totales">
    ${totalDescuentos > 0 ? `
    <div class="total-row subtotal"><span>Subtotal sin descuentos</span><span>$${subtotalBruto.toFixed(2)}</span></div>
    <div class="total-row descuento"><span>✅ Total descuentos</span><span>-$${totalDescuentos.toFixed(2)}</span></div>
    ` : ''}
    <div class="total-row final"><span>TOTAL PAGADO</span><span>$${datosPago.total.toFixed(2)}</span></div>
  </div>

  <!-- Puntos de fidelización -->
  ${mostrarFidelizacion ? `
  <br>
  <div class="puntos-section">
    <div class="puntos-title">🎉 Puntos Ganados en esta Compra</div>
    <div class="puntos-grid">
      <div class="p-card"><div class="p-label">Puntos Ganados</div><div class="p-val">${puntosGanadosValor.toFixed(2)}</div></div>
      <div class="p-card"><div class="p-label">Saldo Total</div><div class="p-val">${saldoActualValor ? saldoActualValor.toFixed(2) : '0'}</div></div>
      <div class="p-card"><div class="p-label">Nivel</div><div class="p-val">${nivelActualValor}</div></div>
      ${porcentajeAplicadoValor ? `<div class="p-card"><div class="p-label">% Ganancia</div><div class="p-val">${porcentajeAplicadoValor}%</div></div>` : ''}
    </div>
    ${fechaExpiracionValor ? `<div style="margin-top:14px;font-size:12px;opacity:.85">📅 Los puntos expiran el ${new Date(fechaExpiracionValor).toLocaleDateString('es-ES')}</div>` : ''}
  </div>` : ''}

  <!-- Footer -->
  <div class="footer">
    <strong>¡Gracias por hospedarse en Hotel Manta Real!</strong>
    Esperamos verlo pronto nuevamente · Documento generado el ${new Date().toLocaleDateString('es-ES')} a las ${new Date().toLocaleTimeString('es-ES')}
  </div>

</div>
</body></html>`;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.onload = () => setTimeout(() => printWindow.print(), 250);
  };

  // ─────────────────────────────────────────────────────────────────
  // Estado vacío
  // ─────────────────────────────────────────────────────────────────
  if (!datosPago) {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white p-8 rounded-xl shadow-2xl text-center">
            <p className="text-gray-600 mb-4">No hay información de pago para mostrar.</p>
            <button onClick={() => navigate('/')} className="bg-gray-800 hover:bg-gray-700 text-white py-2 px-4 rounded-lg">
              Volver al Inicio
            </button>
          </div>
        </div>
      </>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // Render principal
  // ─────────────────────────────────────────────────────────────────
  return (
    <>
      <Header />
      <div className="min-h-screen bg-gradient-to-br from-gray-100 to-gray-200 pt-32 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto">

          {/* Botón volver */}
          <button
            onClick={() => navigate('/')}
            className="fixed top-24 left-4 z-50 p-3 bg-gray-800 text-white rounded-full shadow-lg hover:bg-gray-700 transition duration-300 transform hover:scale-110"
            title="Volver al Inicio"
          >
            <ArrowLeft size={22} />
          </button>

          {/* ── Confirmación hero ── */}
          <div className="bg-gradient-to-r from-emerald-500 to-green-600 rounded-3xl p-8 text-center text-white mb-6 shadow-2xl">
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={48} className="text-white" />
            </div>
            <h1 className="text-3xl font-bold mb-1">¡Pago Exitoso!</h1>
            <p className="text-white/90 text-lg mb-4">Tu reserva ha sido confirmada</p>
            <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full text-sm font-mono">
              <Hash size={14} />
              Comprobante N° {numComprobante}
            </div>
            {esContinuacion && (
              <div className="mt-3 inline-flex items-center gap-2 bg-white/15 px-4 py-2 rounded-full text-sm ml-2">
                ✅ Pago de reserva pendiente completado
              </div>
            )}
          </div>

          {/* ── Puntos ganados (si aplica) ── */}
          {mostrarFidelizacion && (
            <div className={`rounded-2xl p-6 mb-6 shadow-xl text-white relative overflow-hidden ${
              nivelActualValor?.toLowerCase() === 'platino' ? 'bg-gradient-to-br from-cyan-600 to-cyan-900' :
              nivelActualValor?.toLowerCase() === 'oro'     ? 'bg-gradient-to-br from-yellow-500 to-yellow-800' :
              nivelActualValor?.toLowerCase() === 'plata'   ? 'bg-gradient-to-br from-slate-500 to-slate-700' :
                                                              'bg-gradient-to-br from-amber-600 to-amber-900'
            }`}>
              <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full -mr-24 -mt-24 pointer-events-none" />
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-5">
                  <Trophy size={36} className="text-yellow-300" />
                  <div>
                    <p className="text-xl font-bold">¡Ganaste Puntos!</p>
                    <p className="text-white/80 text-sm">Recompensas de fidelización acumuladas</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { icon: Sparkles, label: 'Puntos Ganados', value: `${puntosGanadosValor.toFixed(2)} pts`, hi: true },
                    saldoActualValor !== null && { icon: DollarSign, label: 'Saldo Total', value: `${saldoActualValor.toFixed(2)} pts` },
                    { icon: Award, label: 'Nivel', value: nivelActualValor },
                    porcentajeAplicadoValor !== null && { icon: TrendingUp, label: '% Ganancia', value: `${porcentajeAplicadoValor}%` },
                  ].filter(Boolean).map((item, i) => (
                    <div key={i} className={`bg-white/20 rounded-xl p-3 text-center ${item.hi ? 'ring-2 ring-yellow-300' : ''}`}>
                      <item.icon size={18} className="text-yellow-300 mx-auto mb-1" />
                      <p className="text-[10px] uppercase tracking-wide opacity-80 mb-1">{item.label}</p>
                      <p className="font-bold text-base">{item.value}</p>
                    </div>
                  ))}
                </div>
                {(puntosEstatusValor > 0 || dolaresValor > 0 || fechaExpiracionValor) && (
                  <div className="mt-4 pt-4 border-t border-white/20 flex flex-wrap gap-4 text-sm">
                    {puntosEstatusValor > 0 && (
                      <span className="flex items-center gap-1.5"><Target size={14} className="text-yellow-300" /> Estatus: {puntosEstatusValor.toFixed(2)} pts</span>
                    )}
                    {dolaresValor > 0 && (
                      <span className="flex items-center gap-1.5"><CreditCard size={14} className="text-yellow-300" /> Valor: ${dolaresValor.toFixed(2)} USD</span>
                    )}
                    {fechaExpiracionValor && (
                      <span className="flex items-center gap-1.5"><Calendar size={14} className="text-yellow-300" /> Expiran: {new Date(fechaExpiracionValor).toLocaleDateString('es-ES', { day:'numeric', month:'short', year:'numeric' })}</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Cuerpo principal: comprobante ── */}
          <div className="bg-white rounded-3xl shadow-xl overflow-hidden">

            {/* Encabezado comprobante */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-gray-100">
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Comprobante de Pago</p>
                <p className="text-2xl font-semibold text-gray-900">Hotel Manta Real</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-400 mb-1">Fecha</p>
                <p className="text-sm font-semibold text-gray-700">
                  {new Date(datosPago.fecha).toLocaleDateString('es-ES', { day:'2-digit', month:'short', year:'numeric' })}
                </p>
              </div>
            </div>

            <div className="px-6 py-6 space-y-6">

              {/* ── Datos del cliente ── */}
              <SeccionCliente
                datosPago={datosPago}
                nivelActual={nivelActualValor}
                tieneFidelizacion={tieneFidelizacionReal}
              />

              {/* ── Info del pago ── */}
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-widest mb-3">Información del Pago</p>
                <div className="bg-gray-50 rounded-xl px-5 py-1 divide-y divide-dashed divide-gray-200">
                  <ComprobanteRow label="N° Comprobante" value={numComprobante} mono />
                  <ComprobanteRow label="Método de Pago" value={datosPago.metodos?.map(m => m.nombre).join(', ') || 'Tarjeta de Crédito'} />
                  <ComprobanteRow label="Reservas incluidas" value={`${numeroReservas} reserva(s)`} />
                  <ComprobanteRow label="Total de noches" value={`${noches} noche(s)`} />
                </div>
              </div>

              {/* ── Detalle de reservas ── */}
              <div>
                <p className="text-xs text-gray-400 uppercase tracking-widest mb-3">Detalle de Reservas</p>
                <div className="space-y-3">
                  {reservas.map((reserva, index) => {
                    const tipo      = resolverTipoDescuento(reserva);
                    const montoDesc = montoDescuentoAplicado(reserva);
                    const tieneDesc = montoDesc > 0;
                    const precioOriginal = parseFloat(reserva.precio_sin_descuento || 0) || (reserva.costo + montoDesc);
                    const nAdultos = reserva.num_adultos || 1;
                    const nNinos   = reserva.num_ninos   || 0;

                    return (
                      <div key={index} className="border border-gray-200 rounded-2xl overflow-hidden">
                        {/* Cabecera reserva */}
                        <div className="flex items-center justify-between bg-gray-50 px-5 py-3">
                          <div className="flex items-center gap-2">
                            <Hotel size={16} className="text-gray-500" />
                            <div>
                              <p className="font-semibold text-gray-900 text-sm">
                                Reserva #{reserva.id}
                              </p>
                              <p className="text-xs text-gray-500">{reserva.habitacion}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            {tieneDesc && (
                              <p className="text-xs text-gray-400 line-through">${precioOriginal.toFixed(2)}</p>
                            )}
                            <p className="font-bold text-gray-900">${reserva.costo.toFixed(2)}</p>
                          </div>
                        </div>

                        {/* Cuerpo reserva */}
                        <div className="px-5 py-4">
                          {/* Badge tipo descuento */}
                          {tieneDesc && (
                            <div className="mb-3">
                              {tipo === 'fidelizacion' ? (
                                <span className="inline-flex items-center gap-1 text-xs bg-green-50 text-green-700 font-semibold px-2.5 py-1 rounded-full border border-green-200">
                                  <Award size={11} /> Descuento de fidelización
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs bg-orange-50 text-orange-700 font-semibold px-2.5 py-1 rounded-full border border-orange-200">
                                  <Tag size={11} /> Promoción aplicada
                                </span>
                              )}
                            </div>
                          )}

                          {/* Grid de datos */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                            <div>
                              <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                                <Calendar size={10} /> Check-in
                              </p>
                              <p className="font-semibold text-gray-800">
                                {new Date(reserva.fecha_entrada).toLocaleDateString('es-ES', { day:'2-digit', month:'short' })}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                                <Calendar size={10} /> Check-out
                              </p>
                              <p className="font-semibold text-gray-800">
                                {new Date(reserva.fecha_salida).toLocaleDateString('es-ES', { day:'2-digit', month:'short' })}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                                <Moon size={10} /> Noches
                              </p>
                              <p className="font-semibold text-gray-800">{reserva.noches}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                                <Users size={10} /> Huéspedes
                              </p>
                              <p className="font-semibold text-gray-800">
                                {nAdultos} adulto{nAdultos > 1 ? 's' : ''}
                                {nNinos > 0 ? `, ${nNinos} niño${nNinos > 1 ? 's' : ''}` : ''}
                              </p>
                            </div>
                          </div>

                          {/* Notas del cliente */}
                          {reserva.notas_cliente && (
                            <div className="mt-3 text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
                              💬 <em>{reserva.notas_cliente}</em>
                            </div>
                          )}

                          {/* Desglose descuento */}
                          <DesglosDescuentoReserva reserva={reserva} nivelActual={nivelActualValor} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── Resumen de totales ── */}
              <div className="bg-gray-900 rounded-2xl p-6 text-white">
                {totalDescuentos > 0 && (
                  <>
                    <div className="flex justify-between text-sm text-gray-400 mb-2">
                      <span>Subtotal (sin descuentos)</span>
                      <span>${subtotalBruto.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm text-green-400 mb-3">
                      <span className="flex items-center gap-1"><Tag size={12} /> Total descuentos</span>
                      <span>-${totalDescuentos.toFixed(2)}</span>
                    </div>
                    <div className="border-t border-white/20 my-3" />
                  </>
                )}
                <div className="flex justify-between items-center">
                  <span className="text-lg font-light tracking-wide">TOTAL PAGADO</span>
                  <span className="text-4xl font-bold">${datosPago.total.toFixed(2)}</span>
                </div>
                <div className="mt-3 flex items-center gap-2 text-xs text-gray-400">
                  <Shield size={12} />
                  Pago procesado de forma segura · {datosPago.metodos?.map(m => m.nombre).join(', ') || 'Tarjeta de Crédito'}
                </div>
              </div>

            </div>

            {/* ── Acciones ── */}
            <div className="px-6 pb-8 pt-2 flex flex-wrap gap-3 justify-center">
              <button
                onClick={generarPDF}
                className="flex items-center gap-2 px-5 py-3 bg-gray-900 hover:bg-gray-700 text-white rounded-xl font-semibold transition-all hover:scale-105 shadow-lg text-sm"
              >
                <Download size={17} /> Descargar PDF
              </button>
              <button
                onClick={generarPDF}
                className="flex items-center gap-2 px-5 py-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-semibold transition-all hover:scale-105 text-sm"
              >
                <Printer size={17} /> Imprimir
              </button>
              {tieneFidelizacionReal && (
                <button
                  onClick={() => navigate('/fidelizacion')}
                  className="flex items-center gap-2 px-5 py-3 bg-amber-700 hover:bg-amber-600 text-white rounded-xl font-semibold transition-all hover:scale-105 shadow-lg text-sm"
                >
                  <Award size={17} /> Mis Puntos
                </button>
              )}
              <button
                onClick={() => navigate('/mis-reservas')}
                className="flex items-center gap-2 px-5 py-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-semibold transition-all hover:scale-105 text-sm"
              >
                <Hotel size={17} /> Mis Reservas <ChevronRight size={15} />
              </button>
            </div>

          </div>

        </div>
      </div>
    </>
  );
}

export default DetallePago;