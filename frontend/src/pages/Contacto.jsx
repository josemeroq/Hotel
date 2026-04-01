import React, { useState, useEffect, useRef } from 'react';
import Header from '../components/Header';
import emailjs from '@emailjs/browser';

// ── Coordenadas del Hotel ─────────────────────────────────────────────────────
const HOTEL_LAT  = -0.9505196161230923;
const HOTEL_LNG  = -80.75201063483156;
const HOTEL_ZOOM = 16;

// ─────────────────────────────────────────────────────────────────────────────
// MapaLeaflet: cargado dinámicamente para evitar SSR issues
// ─────────────────────────────────────────────────────────────────────────────
function MapaLeaflet() {
  const mapRef    = useRef(null);
  const mapInstRef = useRef(null);

  useEffect(() => {
    if (mapInstRef.current) return; // ya inicializado

    // Inyectar CSS de Leaflet si no está
    if (!document.getElementById('leaflet-css')) {
      const link  = document.createElement('link');
      link.id     = 'leaflet-css';
      link.rel    = 'stylesheet';
      link.href   = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    // Cargar Leaflet dinámicamente
    import('leaflet').then((L) => {
      const leaflet = L.default || L;

      // Fix para el ícono del marker en builds con bundlers
      delete leaflet.Icon.Default.prototype._getIconUrl;
      leaflet.Icon.Default.mergeOptions({
        iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const map = leaflet.map(mapRef.current, {
        center: [HOTEL_LAT, HOTEL_LNG],
        zoom:   HOTEL_ZOOM,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      // Tiles elegantes (CartoDB Positron — gratis, sin API key)
      leaflet.tileLayer(
        'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
        {
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/">CARTO</a>',
          maxZoom: 19,
        }
      ).addTo(map);

      // Marker personalizado con popup
      const marker = leaflet.marker([HOTEL_LAT, HOTEL_LNG]).addTo(map);
      marker.bindPopup(
        `<div style="font-family:'Georgia',serif;text-align:center;padding:4px 8px;">
           <strong style="font-size:13px;">Hotel Manta Real</strong><br/>
           <span style="font-size:11px;color:#666;">Altos de Barbasquillo casa 1 lote 1, Manta 130802</span>
         </div>`,
        { maxWidth: 200 }
      ).openPopup();

      mapInstRef.current = map;
    });

    return () => {
      if (mapInstRef.current) {
        mapInstRef.current.remove();
        mapInstRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={mapRef}
      style={{ width: '100%', height: '100%', borderRadius: 'inherit' }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente principal
// ─────────────────────────────────────────────────────────────────────────────
export default function Contacto() {
  const formRef = useRef(null);

  const [formData, setFormData] = useState({ nombre: '', email: '', mensaje: '' });
  const [estado, setEstado]     = useState('idle'); // idle | enviando | ok | error
  const [errorMsg, setErrorMsg] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (estado === 'error') setEstado('idle');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.nombre.trim() || !formData.email.trim() || !formData.mensaje.trim()) {
      setEstado('error');
      setErrorMsg('Por favor completa todos los campos.');
      return;
    }

    setEstado('enviando');

    try {
      // ── Reemplaza estos tres valores con los de tu cuenta EmailJS ──────────
      await emailjs.sendForm(
        'TU_SERVICE_ID',    // ← tu Service ID de EmailJS
        'TU_TEMPLATE_ID',   // ← tu Template ID de EmailJS
        formRef.current,
        'TU_PUBLIC_KEY'     // ← tu Public Key de EmailJS
      );
      // ───────────────────────────────────────────────────────────────────────

      setEstado('ok');
      setFormData({ nombre: '', email: '', mensaje: '' });
    } catch (err) {
      console.error('EmailJS error:', err);
      setEstado('error');
      setErrorMsg('No se pudo enviar el mensaje. Inténtalo de nuevo.');
    }
  };

  return (
    <>
      <Header />
      <div className="min-h-screen bg-[#FDFDFD] pt-32 pb-20 px-6 lg:px-16">
        <div className="max-w-6xl mx-auto">

          {/* Título */}
          <div className="mb-16 border-b border-slate-200/60 pb-10">
            <h1 className="text-5xl md:text-6xl text-slate-900 font-serif italic mb-4">
              Contacto
            </h1>
            <p className="text-[13px] tracking-[0.2em] uppercase text-slate-500">
              Estamos aquí para hacer su estancia inolvidable
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-20">

            {/* ── Columna 1: Info + Mapa ── */}
            <div className="space-y-12">
              <div>
                <h2 className="text-2xl text-slate-800 font-serif italic mb-6">Canales Directos</h2>
                <div className="space-y-4">
                  <p className="text-slate-600 font-serif italic">
                    <span className="text-slate-400 uppercase text-[10px] tracking-widest block">Ubicación</span>
                    Altos de Barbasquillo casa 1 lote 1, Manta 130802
                  </p>
                  <p className="text-slate-600 font-serif italic">
                    <span className="text-slate-400 uppercase text-[10px] tracking-widest block">WhatsApp</span>
                    +593 98 765 4321
                  </p>
                  <p className="text-slate-600 font-serif italic">
                    <span className="text-slate-400 uppercase text-[10px] tracking-widest block">Email</span>
                    reservas@mantareal.com
                  </p>
                </div>
              </div>

              {/* Mapa Leaflet */}
              <div className="h-64 rounded-3xl overflow-hidden shadow-inner border border-slate-100">
                <MapaLeaflet />
              </div>

              {/* Link abrir en Google Maps */}
              <a
                href={`https://www.google.com/maps?q=${HOTEL_LAT},${HOTEL_LNG}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[11px] uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                </svg>
                Abrir en Google Maps
              </a>
            </div>

            {/* ── Columna 2: Formulario ── */}
            <div className="bg-white p-8 md:p-12 rounded-[2.5rem] border border-slate-100 shadow-sm">
              <h2 className="text-2xl text-slate-800 font-serif italic mb-8">Envíenos un mensaje</h2>

              {/* Estado: éxito */}
              {estado === 'ok' ? (
                <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  </div>
                  <p className="font-serif italic text-slate-700 text-lg">¡Mensaje enviado!</p>
                  <p className="text-[12px] text-slate-400 tracking-wide">Nos pondremos en contacto contigo pronto.</p>
                  <button
                    onClick={() => setEstado('idle')}
                    className="mt-4 text-[11px] uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-colors underline underline-offset-4"
                  >
                    Enviar otro mensaje
                  </button>
                </div>
              ) : (
                <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">

                  {/* Error general */}
                  {estado === 'error' && (
                    <p className="text-[12px] text-red-400 font-serif italic">{errorMsg}</p>
                  )}

                  {/* Los name deben coincidir con las variables del template de EmailJS */}
                  <div className="space-y-1">
                    <input
                      type="text"
                      name="from_name"
                      value={formData.nombre}
                      onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                      placeholder="Nombre completo"
                      disabled={estado === 'enviando'}
                      className="w-full border-b border-slate-200 py-3 focus:outline-none focus:border-slate-900 transition-colors bg-transparent font-serif italic placeholder:text-slate-300 disabled:opacity-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <input
                      type="email"
                      name="from_email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="Correo electrónico"
                      disabled={estado === 'enviando'}
                      className="w-full border-b border-slate-200 py-3 focus:outline-none focus:border-slate-900 transition-colors bg-transparent font-serif italic placeholder:text-slate-300 disabled:opacity-50"
                    />
                  </div>

                  <div className="space-y-1">
                    <textarea
                      name="message"
                      value={formData.mensaje}
                      onChange={(e) => setFormData({ ...formData, mensaje: e.target.value })}
                      placeholder="¿En qué podemos ayudarle?"
                      rows="4"
                      disabled={estado === 'enviando'}
                      className="w-full border-b border-slate-200 py-3 focus:outline-none focus:border-slate-900 transition-colors bg-transparent font-serif italic resize-none placeholder:text-slate-300 disabled:opacity-50"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={estado === 'enviando'}
                    className="w-full py-4 bg-slate-900 text-white text-[11px] tracking-[0.2em] uppercase rounded-full hover:bg-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {estado === 'enviando' ? (
                      <>
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Enviando...
                      </>
                    ) : 'Enviar Mensaje'}
                  </button>
                </form>
              )}
            </div>

          </div>
        </div>
      </div>
    </>
  );
}