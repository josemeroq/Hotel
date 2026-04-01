import React, { useState, useEffect } from "react"; 
import HotelLogo from "../assets/logohotel.png"; 
import HeroImagen from "../assets/be.jpg";
import LoyaltyCard from "../assets/tarjetafidelizacion.png";
import ServicioMascotas from "../assets/mascotas.jpg";
import ServicioWifi from "../assets/servicioWifi.jpg";
import ServicioParqueadero from "../assets/servicioparqueo.jpg";
import ServicioComida from "../assets/serviciocomida.jpg";
import Header from "../components/Header";
import { useNavigate } from "react-router-dom";
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { authenticatedFetch } from '../utils/authUtils';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

// Swiper
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";

function Inicio() {
    const navigate = useNavigate();
    const { isLoggedIn, esFidelizado } = useAuth();
    const { cantidadItems } = useCart();
    const [estadoFidelizacion, setEstadoFidelizacion] = useState(null);
    const [cargandoEstado, setCargandoEstado] = useState(false);

    const servicios = [
        {
            imagen: ServicioMascotas,
            titulo: "Cuidado de mascotas",
            descripcion: "Tu amigo peludo también merece descansar. Ofrecemos servicios especializados."
        },
        {
            imagen: ServicioWifi,
            titulo: "Conectividad Total",
            descripcion: "Wi-Fi de alta velocidad en todas las áreas para que nunca pierdas el ritmo."
        },
        {
            imagen: ServicioParqueadero,
            titulo: "Parqueadero Privado",
            descripcion: "Seguridad y comodidad para tu vehículo durante toda tu estancia."
        },
        {
            imagen: ServicioComida,
            titulo: "Gourmet Room Service",
            descripcion: "Platillos exclusivos entregados directamente en la puerta de tu habitación."
        }
    ];

    useEffect(() => {
        const obtenerEstadoFidelizacion = async () => {
            if (!isLoggedIn) {
                setEstadoFidelizacion(null);
                return;
            }

            setCargandoEstado(true);
            try {
                const response = await authenticatedFetch(
                    `${API_BASE_URL}${API_ENDPOINTS.TARJETAS_FIDELIDAD_ME}`
                );

                if (response.ok) {
                    const data = await response.json();
                    setEstadoFidelizacion(data);
                } else if (response.status === 404) {
                    setEstadoFidelizacion(null);
                }
            } catch (error) {
                console.error('Error al obtener estado de fidelización:', error);
                setEstadoFidelizacion(null);
            } finally {
                setCargandoEstado(false);
            }
        };

        obtenerEstadoFidelizacion();
    }, [isLoggedIn, esFidelizado]);

    const renderEstadoFidelizacion = () => {
        // Usuario no autenticado
        if (!isLoggedIn) {
            return (
                <button 
                    onClick={() => navigate("/auth")}
                    className="px-8 py-3 bg-slate-900 text-white text-xs font-bold rounded-full hover:bg-blue-600 transition-all duration-300 uppercase tracking-widest shadow-lg"
                >
                    Registrarme gratis
                </button>
            );
        }

        // Cargando estado
        if (cargandoEstado) {
            return (
                <div className="flex items-center gap-3 text-slate-400 text-sm">
                    <div className="w-4 h-4 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin"></div>
                    <span className="font-light">Verificando membresía...</span>
                </div>
            );
        }

        // Usuario con fidelización activa
        if (estadoFidelizacion && estadoFidelizacion.estado === 'Activa') {
            return (
                <div className="space-y-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></div>
                        <span className="text-emerald-600 text-sm font-medium">
                            Membresía activa - Nivel {estadoFidelizacion.nivel}
                        </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                        <span className="bg-blue-50 px-3 py-1 rounded-full font-medium">
                            {/* CAMPO CORRECTO: saldo_puntos */}
                            {parseFloat(estadoFidelizacion.saldo_puntos).toLocaleString()} puntos
                        </span>
                        <button
                            onClick={() => navigate('/perfil')}
                            className="group flex items-center gap-2 px-6 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-full shadow-sm hover:shadow-md hover:bg-slate-50 hover:border-blue-200 transition-all duration-300"
                        >
                            <span className="text-sm font-semibold tracking-wide">
                                Ver detalles
                            </span>
                            <span className="text-blue-600 group-hover:translate-x-1 transition-transform duration-300">
                                →
                            </span>
                        </button>
                    </div>
                </div>
            );
        }

        // Usuario sin fidelización o con fidelización cancelada
        return (
            <div className="space-y-4">
                <div className="flex items-center gap-3 text-amber-600 text-sm">
                    <span className="flex h-2 w-2 rounded-full bg-amber-500"></span>
                    <span className="font-light">No tienes membresía activa</span>
                </div>
                <div className="flex gap-3">
                    <button 
                        onClick={() => navigate("/perfil")}
                        className="px-6 py-2.5 bg-slate-900 text-white text-xs font-bold rounded-full hover:bg-blue-600 transition-all duration-300 uppercase tracking-widest shadow-lg"
                    >
                        Activar ahora
                    </button>
                    <button 
                        onClick={() => navigate("/perfil")}
                        className="px-6 py-2.5 border-2 border-slate-300 text-slate-700 text-xs font-bold rounded-full hover:border-blue-600 hover:text-blue-600 transition-all duration-300 uppercase tracking-widest"
                    >
                        Más info
                    </button>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-white font-sans text-slate-900 overflow-x-hidden">
            <Header />

            {/* CARRITO FLOTANTE */}
            {cantidadItems > 0 && (
                <div 
                    onClick={() => navigate('/habitaciones')}
                    className="fixed bottom-8 right-8 bg-blue-600 text-white px-5 py-3 rounded-full cursor-pointer shadow-2xl hover:bg-blue-700 z-[1000] flex items-center gap-3 transition-all animate-bounce"
                >
                    <span className="text-sm">🛒</span>
                    <span className="font-bold text-sm">{cantidadItems}</span>
                </div>
            )}

            {/* SECCIÓN 1: HERO - DIFUMINADO NATURAL */}
            <section className="relative h-[100vh] flex items-center px-8 lg:px-24 overflow-hidden">
                <div className="absolute inset-0 z-0">
                    <img 
                        src={HeroImagen} 
                        alt="Manta" 
                        className="w-full h-full object-cover" 
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/50 via-transparent to-transparent"></div>
                    <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-slate-100 to-transparent"></div>
                </div>

                <div className="relative z-10 max-w-2xl">
                    <p className="text-blue-300 font-bold tracking-[0.5em] uppercase text-[9px] mb-4 drop-shadow-md">
                        Manta Real Apart Hotel
                    </p>
                    <h1 className="text-5xl lg:text-7xl font-light tracking-tight leading-[1.1] mb-8 text-white drop-shadow-xl">
                        El arte de <br />
                        <span className="font-serif italic text-blue-50">descansar.</span>
                    </h1>
                    <button
                        onClick={() => navigate("/habitaciones")}
                        className="group flex items-center gap-4 text-sm font-medium text-white border-b border-white/30 pb-2 hover:text-blue-200 hover:border-blue-200 transition-all"
                    >
                        Ver disponibilidad 
                        <span className="group-hover:translate-x-2 transition-transform duration-300">→</span>
                    </button>
                </div>
            </section>

            {/* SECCIÓN 2: FIDELIZACIÓN */}
            <section className="py-20 relative bg-slate-100">
                <div className="max-w-[1400px] mx-auto px-8">
                    <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-24">
                        <div className="lg:w-1/2 space-y-6">
                            <span className="text-blue-600 text-[10px] font-bold tracking-[0.3em] uppercase">Miembro Fidelizado</span>
                            <h2 className="text-4xl lg:text-5xl font-light text-slate-800 leading-tight">
                                Privilegios <br />
                                <span className="font-serif italic text-blue-600">exclusivos.</span>
                            </h2>
                            <p className="text-slate-900 text-base font-normal leading-relaxed max-w-md">
                              Únete a nuestra comunidad y transforma cada visita en una experiencia personalizada con beneficios que solo tú podrás disfrutar.
                            </p>
                            <div className="pt-4">
                                {renderEstadoFidelizacion()}
                            </div>
                        </div>

                        <div className="lg:w-1/2 flex justify-center">
                            <div className="relative animate-float-fast group">
                                <div className="absolute inset-0 bg-blue-400/20 blur-[60px] rounded-full scale-75"></div>
                                <img 
                                    src={LoyaltyCard} 
                                    alt="VIP Card" 
                                    className="w-full max-w-[400px] drop-shadow-[0_25px_50px_rgba(0,0,0,0.15)] rounded-2xl"
                                />
                                <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full animate-shine"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* SECCIÓN 3: NUESTRA PROPUESTA (Cuadros más pequeños y dinámicos) */}
            <section className="py-24 px-8 max-w-[1400px] mx-auto bg-white">
                <div className="mb-16">
                    <p className="text-blue-600 font-bold tracking-[0.3em] text-[9px] uppercase">Curaduría</p>
                    <h2 className="text-3xl font-light text-slate-800 mt-2">Nuestra <span className="font-serif italic text-blue-600">Propuesta</span></h2>
                </div>

                <Swiper
                    modules={[Autoplay, Pagination]}
                    autoplay={{ delay: 3500 }}
                    spaceBetween={30}
                    slidesPerView={1}
                    pagination={{ clickable: true }}
                    breakpoints={{
                        640: { slidesPerView: 2 },
                        1024: { slidesPerView: 4 }
                    }}
                    className="!pb-16"
                >
                    {servicios.map((s, i) => (
                        <SwiperSlide key={i}>
                            <div className="group cursor-pointer">
                                <div className="relative h-[380px] overflow-hidden rounded-[2rem] mb-5 bg-slate-50 transition-all duration-500 group-hover:shadow-2xl group-hover:-translate-y-2">
                                    <img 
                                        src={s.imagen} 
                                        alt={s.titulo} 
                                        className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110 group-hover:rotate-1" 
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/20 to-transparent flex flex-col justify-end p-6">
                                        <h3 className="text-white text-lg font-serif italic mb-2 transform transition-transform duration-500 group-hover:-translate-y-1">{s.titulo}</h3>
                                        <p className="text-white/70 text-[10px] font-light leading-relaxed opacity-0 group-hover:opacity-100 transition-all duration-500 translate-y-4 group-hover:translate-y-0">
                                            {s.descripcion}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </SwiperSlide>
                    ))}
                </Swiper>
            </section>

            {/* FOOTER INFORMATIVO - AZUL MARINO */}
            <footer className="bg-[#0f172a] py-16 px-8 lg:px-24">
                <div className="max-w-[1400px] mx-auto grid grid-cols-1 md:grid-cols-3 gap-12 items-start">
                    
                    {/* Bloque Logo y Eslogan */}
                    <div className="space-y-6 flex flex-col items-center md:items-start text-center md:text-left">
                        <img src={HotelLogo} alt="Manta Real" className="h-20 w-auto brightness-200 contrast-125" />
                        <p className="text-[13px] font-serif italic leading-relaxed max-w-[200px] text-slate-300">
                            Donde el mar ecuatoriano susurra historias y cada amanecer despierta tus sentidos.
                        </p>
                        <div className="flex gap-1 text-amber-400">
                            <span>★</span><span>★</span><span>★</span>
                        </div>
                    </div>

                    {/* Bloque Contacto */}
                    <div className="space-y-4 flex flex-col items-center md:items-start text-center md:text-left">
                        <h4 className="text-2xl font-serif italic text-white mb-2 underline underline-offset-8 decoration-slate-700">Contacto</h4>
                        <div className="space-y-3 text-[14px] font-light text-slate-200">
                            <p className="hover:text-blue-400 transition-colors cursor-pointer flex items-center gap-2">
                                <span className="text-blue-500">✉</span> info@mantareal.com
                            </p>
                            <p className="hover:text-blue-400 transition-colors cursor-pointer flex items-center gap-2">
                                <span className="text-blue-500">✆</span> +593 5 262 1234
                            </p>
                            <p className="hover:text-blue-400 transition-colors cursor-pointer flex items-center gap-2">
                                <span className="text-blue-500">📍</span> Av. Flavio Reyes, Manta
                            </p>
                        </div>
                    </div>

                    {/* Bloque Enlaces rápidos */}
                    <div className="space-y-4 flex flex-col items-center md:items-start text-center md:text-left">
                        <h4 className="text-2xl font-serif italic text-white mb-2 underline underline-offset-8 decoration-slate-700">Enlaces rápidos</h4>
                        <div className="space-y-3 text-[14px] font-light text-slate-200">
                            <p onClick={() => navigate('/descubre')} className="hover:text-blue-400 transition-colors cursor-pointer">Sobre Manta</p>
                            <p onClick={() => navigate('/habitaciones')} className="hover:text-blue-400 transition-colors cursor-pointer">Nuestras Habitaciones</p>
                            <p className="hover:text-blue-400 transition-colors cursor-pointer">Términos y condiciones</p>
                        </div>
                    </div>
                </div>
                
                {/* Copyright final */}
                <div className="mt-16 pt-8 border-t border-slate-800 text-center">
                    <p className="text-slate-500 text-[10px] tracking-[0.4em] uppercase font-bold">
                        &copy; {new Date().getFullYear()} Manta Real Experience
                    </p>
                </div>
            </footer>

            <style>
                {`
                    @keyframes floatFast {
                        0% { transform: translateY(0px) rotate(0deg); }
                        50% { transform: translateY(-15px) rotate(1deg); }
                        100% { transform: translateY(0px) rotate(0deg); }
                    }
                    .animate-float-fast { animation: floatFast 4s ease-in-out infinite; }

                    @keyframes shine {
                        0% { transform: translateX(-100%); }
                        100% { transform: translateX(100%); }
                    }
                    .animate-shine { animation: shine 5s infinite; }

                    .swiper-pagination-bullet { 
                        background: #cbd5e1; 
                        opacity: 1; 
                        height: 2px;
                        width: 20px;
                        border-radius: 0;
                        transition: all 0.3s;
                    }
                    .swiper-pagination-bullet-active { 
                        background: #2563eb; 
                        width: 40px;
                    }
                `}
            </style>
        </div>
    );
}

export default Inicio;