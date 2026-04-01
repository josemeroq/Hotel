import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { authenticatedFetch } from '../utils/authUtils';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import Alert from '../components/Alert';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import { 
  IoTrophyOutline, 
  IoGiftOutline, 
  IoCheckmarkCircle,
  IoTimeOutline,
  IoTrendingUpOutline,
  IoArrowForwardOutline,
  IoChevronBackOutline,
  IoChevronForwardOutline,
  IoFunnelOutline,
  IoSearchOutline
} from 'react-icons/io5';

const NIVEL_COLORS = {
  'Bronce': {
    gradient: 'from-amber-700 via-amber-800 to-amber-900',
    text: 'text-amber-600',
    bar: 'bg-amber-600',
    badge: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  'Plata': {
    gradient: 'from-slate-500 via-slate-600 to-slate-700',
    text: 'text-slate-600',
    bar: 'bg-slate-600',
    badge: 'bg-slate-50 text-slate-700 border-slate-200'
  },
  'Oro': {
    gradient: 'from-yellow-500 via-yellow-600 to-yellow-700',
    text: 'text-yellow-600',
    bar: 'bg-yellow-600',
    badge: 'bg-yellow-50 text-yellow-700 border-yellow-200'
  },
  'Platino': {
    gradient: 'from-cyan-600 via-cyan-700 to-cyan-800',
    text: 'text-cyan-600',
    bar: 'bg-cyan-600',
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200'
  }
};

const ITEMS_POR_PAGINA = 5;

// ─────────────────────────────────────────────────────────────────────────────
const PaginadorElegante = ({ paginaActual, totalPaginas, onCambiarPagina }) => {
  if (totalPaginas <= 1) return null;

  const paginas = [];
  for (let i = 1; i <= totalPaginas; i++) {
    if (i === 1 || i === totalPaginas || (i >= paginaActual - 1 && i <= paginaActual + 1)) {
      paginas.push(i);
    } else if (paginas[paginas.length - 1] !== '...') {
      paginas.push('...');
    }
  }

  return (
    <div className="flex items-center justify-center gap-2 mt-8">
      <button
        onClick={() => onCambiarPagina(paginaActual - 1)}
        disabled={paginaActual === 1}
        className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
      >
        <IoChevronBackOutline className="text-lg text-slate-600" />
      </button>

      {paginas.map((pagina, index) => (
        pagina === '...' ? (
          <span key={`ellipsis-${index}`} className="px-2 text-slate-400">...</span>
        ) : (
          <button
            key={pagina}
            onClick={() => onCambiarPagina(pagina)}
            className={`w-9 h-9 rounded-lg text-sm font-medium transition-all ${
              paginaActual === pagina ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {pagina}
          </button>
        )
      ))}

      <button
        onClick={() => onCambiarPagina(paginaActual + 1)}
        disabled={paginaActual === totalPaginas}
        className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
      >
        <IoChevronForwardOutline className="text-lg text-slate-600" />
      </button>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
const ProgramaFidelizacion = () => {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();

  const [userData, setUserData]                 = useState(null);
  const [historialPuntos, setHistorialPuntos]   = useState([]);
  const [historialCanjeos, setHistorialCanjeos] = useState([]);
  const [isLoading, setIsLoading]               = useState(true);
  const [error, setError]                       = useState(null);
  const [activeTab, setActiveTab]               = useState('resumen');
  const [activandoPrograma, setActivandoPrograma] = useState(false);
  const [beneficiosData, setBeneficiosData]     = useState({
    descuento_reserva: null,
    beneficios_aplicables: [],
    beneficios_informativos: []
  });

  // ── Alerta de acción ──────────────────────────────────────────────────────
  const [alerta, setAlerta] = useState({ tipo: '', mensaje: '' });

  const mostrarAlerta = useCallback((tipo, mensaje) => {
    setAlerta({ tipo, mensaje });
    setTimeout(() => setAlerta({ tipo: '', mensaje: '' }), 5000);
  }, []);

  // Paginación y filtros
  const [paginaPuntos, setPaginaPuntos]       = useState(1);
  const [paginaCanjeos, setPaginaCanjeos]     = useState(1);
  const [filtroPuntos, setFiltroPuntos]       = useState('todos');
  const [busquedaPuntos, setBusquedaPuntos]   = useState('');
  const [busquedaCanjeos, setBusquedaCanjeos] = useState('');

  // ── Fetch beneficios ──────────────────────────────────────────────────────
  const fetchBeneficios = async () => {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.BENEFICIOS_ME}`);
      if (response.ok) setBeneficiosData(await response.json());
    } catch (e) {
      console.error('Error cargando beneficios:', e);
    }
  };

  // ── Fetch principal ───────────────────────────────────────────────────────
  const fetchData = async () => {
    if (!isLoggedIn) { setError('no_auth'); setIsLoading(false); return; }

    setIsLoading(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.TARJETAS_FIDELIDAD_ME}`);

      if (!response.ok) {
        if (response.status === 404) { setError('no_fidelizacion'); return; }
        throw new Error('Error de conexión');
      }

      const tarjetaData  = await response.json();
      const puntosEstatus = parseFloat(tarjetaData.puntos_estatus || 0);
      const nivelActual   = tarjetaData.nivel || 'Bronce';
      const configNiveles = tarjetaData.config_info?.niveles || { plata: 5000, oro: 25000, platino: 30000 };

      let proximoNivel = 'Nivel Máximo', progresoPorcentaje = 100;
      let puntosFaltantes = 0, puntosMin = 0, puntosMax = 0;

      if (nivelActual === 'Bronce') {
        proximoNivel = 'Plata'; puntosMin = 0; puntosMax = configNiveles.plata;
        puntosFaltantes = puntosMax - puntosEstatus;
        progresoPorcentaje = (puntosEstatus / puntosMax) * 100;
      } else if (nivelActual === 'Plata') {
        proximoNivel = 'Oro'; puntosMin = configNiveles.plata; puntosMax = configNiveles.oro;
        puntosFaltantes = puntosMax - puntosEstatus;
        progresoPorcentaje = ((puntosEstatus - puntosMin) / (puntosMax - puntosMin)) * 100;
      } else if (nivelActual === 'Oro') {
        proximoNivel = 'Platino'; puntosMin = configNiveles.oro; puntosMax = configNiveles.platino;
        puntosFaltantes = puntosMax - puntosEstatus;
        progresoPorcentaje = ((puntosEstatus - puntosMin) / (puntosMax - puntosMin)) * 100;
      } else if (nivelActual === 'Platino') {
        puntosMin = configNiveles.platino; puntosMax = configNiveles.platino;
      }

      setUserData({
        nombre: tarjetaData.cliente?.nombre || 'Huésped',
        apellido: tarjetaData.cliente?.apellido || '',
        puntosCanjeables: Math.round(parseFloat(tarjetaData.saldo_puntos || 0)),
        puntosEstatus: Math.round(puntosEstatus),
        nivelActual, proximoNivel,
        progresoPorcentaje: Math.min(Math.max(progresoPorcentaje, 0), 100),
        puntosFaltantes: Math.max(0, Math.round(puntosFaltantes)),
        puntosMin: Math.round(puntosMin),
        puntosMax: Math.round(puntosMax),
        miembroDesde: new Date(tarjetaData.fecha_registro).getFullYear()
      });

      const [puntosRes, canjeosRes] = await Promise.all([
        authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.ACUMULACION_PUNTOS}`),
        authenticatedFetch(`${API_BASE_URL}${API_ENDPOINTS.CANJEOS}`)
      ]);

      if (puntosRes.ok)  setHistorialPuntos(await puntosRes.json());
      if (canjeosRes.ok) setHistorialCanjeos(await canjeosRes.json());

      await fetchBeneficios();
    } catch (e) {
      console.error('Error en fetchData:', e);
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  // ── Activar fidelización ──────────────────────────────────────────────────
  const activarFidelizacion = async () => {
    setActivandoPrograma(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.CLIENTES_ACTIVAR_FIDELIZACION}`,
        { method: 'POST' }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Error al activar el programa.');
      }
      await fetchData();
    } catch (e) {
      mostrarAlerta('error', e.message);
    } finally {
      setActivandoPrograma(false);
    }
  };

  useEffect(() => { fetchData(); }, [isLoggedIn]);

  // ── Filtros y paginación ──────────────────────────────────────────────────
  const puntosFiltrados = useMemo(() => {
    let r = [...historialPuntos];
    if (filtroPuntos === 'activos')   r = r.filter(p => new Date(p.fecha_expiracion) > new Date());
    if (filtroPuntos === 'expirados') r = r.filter(p => new Date(p.fecha_expiracion) <= new Date());
    if (busquedaPuntos) r = r.filter(p => p.descripcion.toLowerCase().includes(busquedaPuntos.toLowerCase()));
    return r;
  }, [historialPuntos, filtroPuntos, busquedaPuntos]);

  const puntosPaginados    = useMemo(() => puntosFiltrados.slice((paginaPuntos - 1) * ITEMS_POR_PAGINA, paginaPuntos * ITEMS_POR_PAGINA), [puntosFiltrados, paginaPuntos]);
  const totalPaginasPuntos = Math.ceil(puntosFiltrados.length / ITEMS_POR_PAGINA);

  const canjeosFiltrados = useMemo(() => {
    let r = [...historialCanjeos];
    if (busquedaCanjeos) r = r.filter(c => (c.tipo || '').toLowerCase().includes(busquedaCanjeos.toLowerCase()));
    return r;
  }, [historialCanjeos, busquedaCanjeos]);

  const canjeosPaginados    = useMemo(() => canjeosFiltrados.slice((paginaCanjeos - 1) * ITEMS_POR_PAGINA, paginaCanjeos * ITEMS_POR_PAGINA), [canjeosFiltrados, paginaCanjeos]);
  const totalPaginasCanjeos = Math.ceil(canjeosFiltrados.length / ITEMS_POR_PAGINA);

  useEffect(() => { setPaginaPuntos(1);  }, [filtroPuntos, busquedaPuntos]);
  useEffect(() => { setPaginaCanjeos(1); }, [busquedaCanjeos]);

  // ── Pantallas de estado completo ──────────────────────────────────────────
  if (isLoading) {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-white flex items-center justify-center pt-28">
          <div className="animate-pulse flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
            <p className="text-sm font-serif italic text-slate-500">Cargando programa de fidelización...</p>
          </div>
        </div>
      </>
    );
  }

  if (error === 'no_auth') {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-[#FDFDFD] flex items-center justify-center p-6 pt-28">
          <div className="max-w-md w-full text-center bg-white border border-slate-100 p-12 rounded-[2rem]">
            <IoTrophyOutline className="w-20 h-20 mx-auto text-slate-400 mb-6" />
            <h2 className="text-3xl font-serif italic text-slate-900 mb-4">Acceso Requerido</h2>
            <p className="text-sm text-slate-500 mb-8 font-serif italic">
              Inicia sesión para ver tu programa de fidelización
            </p>
            <button
              onClick={() => navigate('/auth')}
              className="w-full text-xs tracking-widest uppercase bg-slate-900 text-white px-6 py-4 rounded-full hover:bg-slate-700 transition-all"
            >
              Iniciar Sesión
            </button>
          </div>
        </div>
      </>
    );
  }

  if (error === 'no_fidelizacion') {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-[#FDFDFD] flex items-center justify-center p-6 pt-28">
          <div className="max-w-md w-full text-center bg-white border border-slate-100 p-12 rounded-[2rem]">
            <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-slate-900 to-slate-700 rounded-full flex items-center justify-center">
              <IoGiftOutline className="w-12 h-12 text-white" />
            </div>
            <h2 className="text-3xl font-serif italic text-slate-900 mb-4">¡Únete a Manta Real Rewards!</h2>
            <p className="text-sm text-slate-600 mb-8 leading-relaxed">
              Acumula puntos en cada estancia y canjéalos por noches gratis y beneficios exclusivos.
            </p>

            {/* ── Error al activar fidelización ── */}
            {alerta.mensaje && (
              <Alert
                type={alerta.tipo}
                message={alerta.mensaje}
                dismissible
                onDismiss={() => setAlerta({ tipo: '', mensaje: '' })}
                className="mb-6 text-left"
              />
            )}

            <button
              onClick={activarFidelizacion}
              disabled={activandoPrograma}
              className="w-full text-xs tracking-widest uppercase bg-slate-900 text-white px-6 py-4 rounded-full hover:bg-slate-700 transition-all disabled:opacity-50"
            >
              {activandoPrograma ? 'Activando...' : 'Activar Programa Ahora'}
            </button>
          </div>
        </div>
      </>
    );
  }

  if (!userData) return null;

  const nivelColors = NIVEL_COLORS[userData.nivelActual] || NIVEL_COLORS['Bronce'];

  // ── Render principal ──────────────────────────────────────────────────────
  return (
    <>
      <Header />
      <div className="min-h-screen bg-[#FDFDFD] pt-28 pb-20 px-6 lg:px-20">
        <div className="max-w-6xl mx-auto">

          <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-10">
            <div className="space-y-2">
              <h1 className="text-4xl lg:text-5xl text-slate-900 font-serif italic tracking-tight">
                Programa de Fidelización
              </h1>
              <p className="text-sm tracking-[0.2em] uppercase text-slate-400">Manta Real Rewards</p>
            </div>
          </div>

          {/* ── Alerta global (errores de red inesperados en pantalla principal) ── */}
          {alerta.mensaje && (
            <Alert
              type={alerta.tipo}
              message={alerta.mensaje}
              dismissible
              onDismiss={() => setAlerta({ tipo: '', mensaje: '' })}
              className="mb-8"
            />
          )}

          {/* Tarjeta nivel + barra de progreso */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">

            <div className={`bg-gradient-to-br ${nivelColors.gradient} rounded-[2rem] p-8 text-white relative overflow-hidden`}>
              <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2" />
              <div className="absolute bottom-0 left-0 w-32 h-32 bg-black/10 rounded-full translate-y-1/2 -translate-x-1/2" />
              <div className="relative z-10 space-y-6">
                <div>
                  <p className="text-[10px] tracking-widest uppercase opacity-70 mb-2">Saldo Canjeable</p>
                  <p className="text-5xl font-light">{userData.puntosCanjeables.toLocaleString()}</p>
                  <p className="text-xs tracking-wider uppercase opacity-60 mt-1">Puntos</p>
                </div>
                <div className="pt-6 border-t border-white/20">
                  <div className="inline-block px-4 py-1.5 rounded-full border bg-white/10 border-white/30">
                    <p className="text-[10px] tracking-widest uppercase font-medium">
                      <IoTrophyOutline className="inline mr-1 text-sm" />
                      {userData.nivelActual}
                    </p>
                  </div>
                  <p className="mt-4 font-serif italic text-lg">{userData.nombre} {userData.apellido}</p>
                  <p className="text-xs opacity-60">Miembro desde {userData.miembroDesde}</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-100 rounded-[2rem] p-8">
              <div className="flex justify-between items-start mb-8">
                <div>
                  <p className="text-[10px] tracking-widest uppercase text-slate-400 mb-2">
                    <IoTrendingUpOutline className="inline mr-1 text-sm" />
                    Progreso de Estatus
                  </p>
                  <h3 className={`text-4xl font-serif italic ${nivelColors.text}`}>{userData.nivelActual}</h3>
                </div>
                <div className="text-right">
                  <p className="text-[10px] tracking-widest uppercase text-slate-400">Puntos de Estatus</p>
                  <p className="text-2xl text-slate-900 font-light">{userData.puntosEstatus.toLocaleString()}</p>
                </div>
              </div>

              <div className="mb-6">
                <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${nivelColors.bar} transition-all duration-1000 rounded-full`}
                    style={{ width: `${userData.progresoPorcentaje}%` }}
                  />
                </div>
                <div className="flex justify-between mt-3 text-xs text-slate-500">
                  <span>{userData.puntosMin.toLocaleString()} pts</span>
                  {userData.proximoNivel !== 'Nivel Máximo' && (
                    <span>{userData.puntosMax.toLocaleString()} pts</span>
                  )}
                </div>
              </div>

              {userData.proximoNivel !== 'Nivel Máximo' ? (
                <p className="text-sm text-slate-600 font-serif italic">
                  Faltan <span className="font-medium text-slate-900">{userData.puntosFaltantes.toLocaleString()} puntos</span> para alcanzar el nivel{' '}
                  <span className={`font-medium ${nivelColors.text}`}>{userData.proximoNivel}</span>
                </p>
              ) : (
                <p className="text-sm text-slate-600 font-serif italic">🎉 ¡Felicidades! Has alcanzado el nivel más alto</p>
              )}
            </div>
          </div>

          {/* Banner CTA */}
          <div className="bg-slate-900 rounded-[2rem] p-8 mb-12 flex flex-col md:flex-row items-center justify-between gap-6 text-white">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white/10 rounded-full flex items-center justify-center">
                <IoGiftOutline className="text-2xl" />
              </div>
              <div>
                <h3 className="font-serif italic text-xl">¿Listo para canjear?</h3>
                <p className="text-sm text-slate-400">Usa tus puntos para reservar tu próxima estancia</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/habitaciones')}
              className="text-xs tracking-widest uppercase bg-white text-slate-900 px-8 py-3 rounded-full hover:bg-slate-100 transition-all"
            >
              Empieza a Reservar
              <IoArrowForwardOutline className="inline ml-2 text-base" />
            </button>
          </div>

          {/* Tabs */}
          <div className="bg-white border border-slate-100 rounded-[2rem] overflow-hidden">
            <div className="flex border-b border-slate-100">
              {[{ id: 'resumen', label: 'Beneficios' }, { id: 'historial', label: 'Historial' }].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 py-5 text-xs tracking-widest uppercase transition-all ${
                    activeTab === tab.id ? 'text-slate-900 border-b-2 border-slate-900' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-8 lg:p-12">

              {/* ── TAB: BENEFICIOS ── */}
              {activeTab === 'resumen' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-2xl font-serif italic text-slate-900 mb-2">
                      Tus Beneficios de Nivel {userData.nivelActual}
                    </h3>
                    <p className="text-sm text-slate-500">Ventajas exclusivas que disfrutas como miembro</p>
                  </div>

                  {beneficiosData.descuento_reserva && (
                    <div className={`p-6 bg-gradient-to-br ${nivelColors.gradient} rounded-2xl text-white mb-6`}>
                      <div className="flex items-center gap-3 mb-2">
                        <IoGiftOutline className="text-3xl" />
                        <div>
                          <p className="text-2xl font-bold">{beneficiosData.descuento_reserva.valor}% de descuento</p>
                          <p className="text-sm opacity-80">{beneficiosData.descuento_reserva.descripcion}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {beneficiosData.beneficios_aplicables.length > 0 && (
                    <div className="mb-6">
                      <h4 className="text-sm uppercase tracking-wider text-slate-500 mb-3">Beneficios Automáticos</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {beneficiosData.beneficios_aplicables.map((b) => (
                          <div key={b.id} className="flex items-start gap-3 p-4 bg-emerald-50 rounded-xl border border-emerald-200">
                            <IoCheckmarkCircle className="text-xl text-emerald-600 flex-shrink-0 mt-0.5" />
                            <div>
                              <span className="text-sm text-slate-900 font-medium">{b.nombre}</span>
                              {b.descripcion && <p className="text-xs text-slate-600 mt-1">{b.descripcion}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {beneficiosData.beneficios_informativos.length > 0 && (
                    <div>
                      <h4 className="text-sm uppercase tracking-wider text-slate-500 mb-3">Servicios Incluidos</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {beneficiosData.beneficios_informativos.map((b) => (
                          <div key={b.id} className="flex items-start gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
                            <IoCheckmarkCircle className="text-xl text-slate-400 flex-shrink-0 mt-0.5" />
                            <span className="text-sm text-slate-700">{b.nombre}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB: HISTORIAL ── */}
              {activeTab === 'historial' && (
                <div className="space-y-10">

                  {/* Puntos ganados */}
                  <div>
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                      <h3 className="text-xl font-serif italic text-slate-900">Puntos Ganados</h3>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative">
                          <IoSearchOutline className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
                          <input
                            type="text"
                            placeholder="Buscar..."
                            value={busquedaPuntos}
                            onChange={(e) => setBusquedaPuntos(e.target.value)}
                            className="pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent"
                          />
                        </div>
                        <div className="relative">
                          <IoFunnelOutline className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
                          <select
                            value={filtroPuntos}
                            onChange={(e) => setFiltroPuntos(e.target.value)}
                            className="pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 appearance-none bg-white cursor-pointer"
                          >
                            <option value="todos">Todos</option>
                            <option value="activos">Activos</option>
                            <option value="expirados">Expirados</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {puntosPaginados.length > 0 ? (
                      <>
                        <div className="space-y-3">
                          {puntosPaginados.map((h, i) => {
                            const fechaExp = new Date(h.fecha_expiracion);
                            const expiro   = fechaExp <= new Date();
                            return (
                              <div key={i} className="flex justify-between items-center p-4 bg-slate-50 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors">
                                <div className="flex-1">
                                  <p className="text-sm text-slate-900 font-medium mb-1">{h.descripcion}</p>
                                  <p className="text-xs text-slate-400">
                                    {new Date(h.fecha_asignacion).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })}
                                  </p>
                                </div>
                                <div className="text-right ml-4">
                                  <p className="text-lg font-medium text-emerald-600">+{parseFloat(h.puntos).toFixed(2)}</p>
                                  <p className="text-xs text-slate-400 flex items-center justify-end gap-1">
                                    {expiro ? (
                                      <span className="text-red-500 font-medium">Expirado</span>
                                    ) : (
                                      <><IoTimeOutline className="text-xs" /><span>Exp: {fechaExp.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })}</span></>
                                    )}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                          <p className="text-xs text-slate-500">
                            Mostrando {((paginaPuntos - 1) * ITEMS_POR_PAGINA) + 1}–{Math.min(paginaPuntos * ITEMS_POR_PAGINA, puntosFiltrados.length)} de {puntosFiltrados.length} registros
                          </p>
                          <PaginadorElegante paginaActual={paginaPuntos} totalPaginas={totalPaginasPuntos} onCambiarPagina={setPaginaPuntos} />
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                        <p className="text-sm text-slate-400 font-serif italic">
                          {busquedaPuntos || filtroPuntos !== 'todos' ? 'No se encontraron resultados' : 'No hay movimientos recientes'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Historial de canjeos */}
                  <div>
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
                      <h3 className="text-xl font-serif italic text-slate-900">Historial de Canjeos</h3>
                      <div className="relative">
                        <IoSearchOutline className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
                        <input
                          type="text"
                          placeholder="Buscar canjeo..."
                          value={busquedaCanjeos}
                          onChange={(e) => setBusquedaCanjeos(e.target.value)}
                          className="pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent w-full sm:w-64"
                        />
                      </div>
                    </div>

                    {canjeosPaginados.length > 0 ? (
                      <>
                        <div className="space-y-3">
                          {canjeosPaginados.map((c, i) => (
                            <div key={i} className="flex justify-between items-center p-4 bg-slate-50 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors">
                              <div className="flex-1">
                                <p className="text-sm text-slate-900 font-medium mb-1">{c.tipo || 'Canje Directo'}</p>
                                <p className="text-xs text-slate-400">
                                  {new Date(c.fecha).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })}
                                </p>
                              </div>
                              <div className="text-right ml-4">
                                <p className="text-lg font-medium text-red-600">-{parseFloat(c.puntos_usados).toFixed(2)}</p>
                                <span className="inline-flex items-center px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] rounded-full tracking-wider uppercase font-medium">
                                  <IoCheckmarkCircle className="mr-1 text-xs" />{c.estado}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                          <p className="text-xs text-slate-500">
                            Mostrando {((paginaCanjeos - 1) * ITEMS_POR_PAGINA) + 1}–{Math.min(paginaCanjeos * ITEMS_POR_PAGINA, canjeosFiltrados.length)} de {canjeosFiltrados.length} registros
                          </p>
                          <PaginadorElegante paginaActual={paginaCanjeos} totalPaginas={totalPaginasCanjeos} onCambiarPagina={setPaginaCanjeos} />
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                        <p className="text-sm text-slate-400 font-serif italic">
                          {busquedaCanjeos ? 'No se encontraron resultados' : 'No has realizado canjes todavía'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ProgramaFidelizacion;