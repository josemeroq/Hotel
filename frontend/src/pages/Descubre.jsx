import React from 'react';
import Header from '../components/Header'; 
import PlayaM from "../assets/murcielago.jpg";
import Manta from "../assets/malecon.jpg";
import Img from "../assets/madrefuente.jpg";
import Gastronomia from "../assets/gastronomia.jpg";
import Parque from "../assets/parque.jpg";


const Descubre = () => {
    return (
        <>
            <Header />
            <main className="min-h-screen bg-[#FDFDFD] pt-32 pb-24 px-6 lg:px-16 overflow-hidden">
                <div className="max-w-7xl mx-auto">
                    
                    {/* Sección de Bienvenida y Título Principal */}
                    <div className="mb-20 pt-8 text-center animate-in fade-in slide-in-from-top-4 duration-700">
                        <h1 className="text-6xl md:text-7xl text-slate-900 font-serif italic mb-6 leading-tight">
                            Explora Manta
                        </h1>
                        <p className="text-[14px] tracking-[0.25em] uppercase text-slate-500 max-w-3xl mx-auto">
                            Descubre los secretos y maravillas de la joya del Pacífico ecuatoriano.
                        </p>
                    </div>

                    {/* Sección Destacada: Playa El Murciélago  */}
                    <section className="mb-24 flex flex-col md:flex-row items-center gap-12 lg:gap-20 animate-in fade-in slide-in-from-left-8 duration-700 delay-100">
                        <div className="md:w-1/2 rounded-3xl overflow-hidden shadow-xl hover:shadow-2xl transition-shadow duration-500 transform hover:-translate-y-1">
                            <img 
                                src={PlayaM} 
                                alt="Playa El Murciélago" 
                                className="w-full h-auto object-cover" 
                            />
                        </div>
                        <div className="md:w-1/2 space-y-6 text-center md:text-left">
                            <h2 className="text-4xl text-slate-800 font-serif italic leading-snug">
                                Playa El Murciélago: El Corazón de Manta
                            </h2>
                            <p className="text-base text-slate-600 font-serif italic leading-relaxed">
                                Un vibrante oasis urbano donde las palmeras se mecen al ritmo de la brisa marina y el sol besa la arena dorada. Ideal para paseos al atardecer, deportes acuáticos y degustar la frescura de los mariscos en su malecón. Un lugar donde la energía de la ciudad se encuentra con la serenidad del Pacífico.
                            </p>
                            <a 
                                href="https://es.wikipedia.org/wiki/Manta_(Ecuador)#Atractivos_tur%C3%ADsticos" 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="inline-block text-[13px] tracking-widest uppercase text-slate-900 hover:text-slate-700 transition-colors group relative pt-2"
                            >
                                Descubre más
                                <span className="absolute bottom-0 left-0 w-full h-[1.5px] bg-slate-900 transition-all duration-300 group-hover:w-1/2" />
                            </a>
                        </div>
                    </section>

                    {/* Sección de Lugares con Estilo de "Mosaico" o "Galería Dinámica" */}
                    <section className="mb-24">
                        <div className="text-center mb-16 animate-in fade-in slide-in-from-top-4 duration-700 delay-200">
                            <span className="text-[12px] tracking-widest uppercase text-slate-400">Más allá de la playa</span>
                            <h2 className="text-4xl text-slate-800 font-serif italic leading-snug mt-3">
                                Experiencias Inolvidables
                            </h2>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                            
                            {/* Malecón Escénico */}
                            <div className="col-span-1 lg:col-span-1 bg-white p-8 rounded-3xl shadow-lg hover:shadow-xl transition-shadow duration-500 animate-in fade-in zoom-in-95 duration-700 delay-300">
                                <div className="h-48 rounded-xl overflow-hidden mb-6">
                                    <img src={Manta} alt="Malecón Escénico" className="w-full h-full object-cover" />
                                </div>
                                <h3 className="text-2xl text-slate-800 font-serif italic mb-3">Malecón Escénico</h3>
                                <p className="text-sm text-slate-600 font-serif italic leading-relaxed mb-4">
                                    Un paseo imperdible que combina arte, gastronomía y la mejor vista al mar. Perfecto para disfrutar de un helado al atardecer o una cena romántica.
                                </p>
                            </div>

                            {/* Mirador de Lomas de Barbasquillo (más alto para romper la cuadrícula) */}
                            <div className="col-span-1 lg:col-span-1 row-span-2 bg-white p-8 rounded-3xl shadow-lg hover:shadow-xl transition-shadow duration-500 animate-in fade-in zoom-in-95 duration-700 delay-400">
                                <div className="h-80 rounded-xl overflow-hidden mb-6"> 
                                    <img src={Img} alt="Mirador de Lomas de Barbasquillo" className="w-full h-full object-cover" />
                                </div>
                                <h3 className="text-2xl text-slate-800 font-serif italic mb-3">Parque de la madre fuente</h3>
                                <p className="text-sm text-slate-600 font-serif italic leading-relaxed mb-4">
                                Un rincón de paz en el centro de la ciudad. Su icónica fuente y jardines rinden homenaje al amor eterno, ofreciendo un refugio de sombra y frescura ideal para un descanso contemplativo a pocos pasos del mar
                                </p>
                            </div>

                            {/* Tarqui y Mercado del Marisco */}
                            <div className="col-span-1 lg:col-span-1 bg-white p-8 rounded-3xl shadow-lg hover:shadow-xl transition-shadow duration-500 animate-in fade-in zoom-in-95 duration-700 delay-500">
                                <div className="h-48 rounded-xl overflow-hidden mb-6">
                                    <img src={Gastronomia} alt="Tarqui y su Mercado del Marisco" className="w-full h-full object-cover" />
                                </div>
                                <h3 className="text-2xl text-slate-800 font-serif italic mb-3">Tarqui y su Mercado del Marisco</h3>
                                <p className="text-sm text-slate-600 font-serif italic leading-relaxed mb-4">
                                    Sumérgete en la auténtica vida local. Un festín para los sentidos con la frescura del océano y los sabores tradicionales manabitas. La esencia culinaria de Manta te espera.
                                </p>
                            </div>

                             {/* Parque Nacional Machalilla (Formato de columna completa al final) */}
                            <div className="col-span-1 md:col-span-2 lg:col-span-3 bg-white p-10 rounded-3xl shadow-lg hover:shadow-xl transition-shadow duration-500 flex flex-col lg:flex-row items-center gap-10 animate-in fade-in zoom-in-95 duration-700 delay-600">
                                <div className="lg:w-1/2 h-64 lg:h-96 rounded-xl overflow-hidden flex-shrink-0">
                                    <img src={Parque} alt="Parque Nacional Machalilla" className="w-full h-full object-cover" />
                                </div>
                                <div className="lg:w-1/2 space-y-6 text-center lg:text-left">
                                    <span className="text-[12px] tracking-widest uppercase text-slate-400">Aventura Cercana</span>
                                    <h3 className="text-3xl text-slate-800 font-serif italic leading-snug">
                                        Parque Nacional Machalilla: Un Tesoro Natural
                                    </h3>
                                    <p className="text-base text-slate-600 font-serif italic leading-relaxed">
                                        Adéntrate en un ecosistema diverso con playas vírgenes como Los Frailes, la enigmática Isla de la Plata y una biodiversidad marina y terrestre asombrosa. Ideal para los amantes de la naturaleza y el ecoturismo. Una excursión que te conectará con la esencia pura de Ecuador.
                                    </p>
                                </div>
                            </div>

                        </div>
                    </section>
                </div>
            </main>
        </>
    );
};

export default Descubre;