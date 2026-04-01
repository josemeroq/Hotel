import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import HotelLogo from "../assets/logohotel.png";
import Ulogo from "../assets/Ulogo.png"; 
import { 
    IoPersonCircleOutline,
    IoPersonCircle,
    IoCartOutline,
    IoWalletOutline,
    IoNotificationsOutline,
    IoMenuOutline,
    IoCloseOutline
} from "react-icons/io5";
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useNotifications } from './Notificaciones/NotificationProvider'; 
import NotificationPanel from './Notificaciones/NotificationPanel'; 

const Header = () => {
    const navigate = useNavigate();
    const location = useLocation(); 
    const { isLoggedIn, user, cerrarSesion } = useAuth();
    const { cantidadItems } = useCart();
    const { noLeidas } = useNotifications(); 
    const [showDropdown, setShowDropdown] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false); 
    const [showMobileMenu, setShowMobileMenu] = useState(false); // 👈 NUEVO
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 20);
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    // Cerrar menú móvil al cambiar de ruta
    useEffect(() => {
        setShowDropdown(false);
        setShowNotifications(false);
        setShowMobileMenu(false);
    }, [location.pathname]);

    // Bloquear scroll cuando menú móvil está abierto
    useEffect(() => {
        document.body.style.overflow = showMobileMenu ? 'hidden' : '';
        return () => { document.body.style.overflow = ''; };
    }, [showMobileMenu]);

    const handleLogout = useCallback(() => {
        cerrarSesion();
        setShowDropdown(false);
        setShowMobileMenu(false);
        navigate('/');
    }, [cerrarSesion, navigate]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (showDropdown && !event.target.closest('.dropdown-container')) {
                setShowDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showDropdown]);

    const navLinks = [
        { label: 'Inicio', path: '/' },
        { label: 'Reservas', path: '/habitaciones' },
        { label: 'Descubre', path: '/descubre' },
        { label: 'Contacto', path: '/contacto' }
    ];

    return (
        <header className={`fixed top-0 left-0 w-full z-[100] transition-all duration-500 ${
            scrolled 
              ? "bg-white/90 backdrop-blur-lg py-3 shadow-md" 
              : "bg-transparent py-6"
        }`}>       
            
            <nav className="max-w-[1400px] mx-auto px-4 lg:px-12 flex items-center justify-between">
                
                {/* LOGOS */}
                <div 
                    className="flex items-center gap-3 flex-shrink-0 cursor-pointer transition-transform hover:scale-105"
                    onClick={() => navigate('/')}
                >
                    {location.pathname === '/' && (
                        <>
                            <img 
                                src={Ulogo} 
                                alt="Logo Institución" 
                                className={`transition-all duration-500 object-contain ${
                                    scrolled ? "h-8 md:h-10" : "h-10 md:h-16"
                                }`} 
                            />
                            <div className={`w-[1px] bg-stone-300 transition-all duration-500 ${
                                scrolled ? "h-6 md:h-8" : "h-8 md:h-12"
                            }`}></div>
                        </>
                    )}
                    <img 
                        src={HotelLogo} 
                        alt="Manta Real Apart Hotel" 
                        className={`transition-all duration-500 object-contain ${
                            scrolled ? "h-9 md:h-12" : "h-12 md:h-20"
                        }`} 
                    />
                </div>

                {/* DERECHA: nav desktop + íconos + hamburguesa */}
                <div className="flex items-center gap-4 lg:gap-10">
                    
                    {/* Nav solo desktop */}
                    <ul className="hidden md:flex items-center gap-6 lg:gap-8">
                        {navLinks.map((item) => {
                            const isActive = location.pathname === item.path;
                            return (
                                <li key={item.path}>
                                    <button
                                        onClick={() => navigate(item.path)}
                                        className={`relative text-[13px] tracking-[0.1em] transition-all duration-300 font-serif italic group ${
                                            isActive 
                                                ? "text-blue-600 font-semibold" 
                                                : scrolled 
                                                    ? "text-stone-800 hover:text-blue-500" 
                                                    : "text-stone-700 hover:text-blue-500"
                                        }`}
                                    >
                                        {item.label}
                                        <span className={`absolute -bottom-1 left-0 h-[2px] bg-blue-400 transition-all duration-300 ${
                                            isActive ? "w-full" : "w-0 group-hover:w-full"
                                        }`}></span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    {/* Íconos de acción */}
                    <div className="flex items-center gap-3 md:gap-4 lg:gap-6 md:pl-6 md:border-l border-stone-300/30">
                        {/* Carrito */}
                        <button
                            onClick={() => navigate("/habitaciones")}
                            className="relative text-stone-700 hover:text-blue-600 transition-all hover:scale-110"
                            aria-label={`Carrito con ${cantidadItems} items`}
                        >
                            <IoCartOutline className="text-2xl" />
                            {cantidadItems > 0 && (
                                <span className="absolute -top-1 -right-2 text-[9px] font-bold bg-blue-600 text-white min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 animate-pulse">
                                    {cantidadItems}
                                </span>
                            )}
                        </button>

                        {/* Notificaciones */}
                        {isLoggedIn && (
                            <button
                                onClick={() => setShowNotifications(!showNotifications)}
                                className="relative text-stone-700 hover:text-blue-600 transition-all hover:scale-110"
                                aria-label={`Notificaciones - ${noLeidas} no leídas`}
                            >
                                <IoNotificationsOutline className="text-2xl" />
                                {noLeidas > 0 && (
                                    <span className="absolute -top-1 -right-2 text-[9px] font-bold bg-red-500 text-white min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 animate-pulse">
                                        {noLeidas > 99 ? '99+' : noLeidas}
                                    </span>
                                )}
                            </button>
                        )}

                        {/* Wallet - oculto en móvil para no saturar */}
                        <button
                            onClick={() => isLoggedIn ? navigate("/fidelizacion") : navigate("/auth")}
                            className="relative hidden sm:block text-stone-700 hover:text-blue-600 transition-all hover:scale-110"
                            aria-label="Programa de fidelización"
                        >
                            <IoWalletOutline className="text-2xl" />
                            {isLoggedIn && user?.tiene_fidelizacion && (
                                <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full border border-white"></span>
                            )}
                        </button>

                        {/* Perfil - solo desktop */}
                        <div className="relative dropdown-container hidden md:block">
                            <button
                                onClick={isLoggedIn ? () => setShowDropdown(!showDropdown) : () => navigate('/auth')}
                                className="flex items-center transition-transform hover:scale-110"
                                aria-label={isLoggedIn ? "Mi cuenta" : "Iniciar sesión"}
                            >
                                {isLoggedIn ? (
                                    <IoPersonCircle className="text-3xl text-blue-600" />
                                ) : (
                                    <IoPersonCircleOutline className="text-3xl text-stone-400" />
                                )}
                            </button>

                            {isLoggedIn && showDropdown && (
                                <div className="absolute top-[130%] right-0 w-56 bg-white rounded-xl shadow-2xl border border-stone-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                    <div className="px-4 py-3 bg-gradient-to-r from-blue-50 to-slate-50 border-b border-stone-100">
                                        <p className="text-xs text-stone-500 font-light">Bienvenido,</p>
                                        <p className="text-sm font-semibold text-stone-800 truncate">
                                            {user?.nombre || 'Usuario'}
                                        </p>
                                        {user?.tiene_fidelizacion && (
                                            <span className="inline-flex items-center gap-1 mt-1 text-[10px] text-emerald-600 font-medium">
                                                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                                                Miembro Fidelizado
                                            </span>
                                        )}
                                    </div>
                                    <div className="p-2">
                                        <button 
                                            onClick={() => { navigate('/perfil'); setShowDropdown(false); }} 
                                            className="w-full text-left px-4 py-2.5 text-sm font-serif italic text-stone-700 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-all flex items-center gap-2"
                                        >
                                            <IoPersonCircle className="text-lg" />
                                            Mi Perfil
                                        </button>
                                        <button 
                                            onClick={() => { navigate('/mis-reservas'); setShowDropdown(false); }} 
                                            className="w-full text-left px-4 py-2.5 text-sm font-serif italic text-stone-700 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-all flex items-center gap-2"
                                        >
                                            <IoCartOutline className="text-lg" />
                                            Mis Reservas
                                        </button>
                                        <div className="h-[1px] bg-stone-200 my-2"></div>
                                        <button 
                                            onClick={handleLogout} 
                                            className="w-full text-left px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                        >
                                            Cerrar Sesión
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* 👇 BOTÓN HAMBURGUESA - solo móvil */}
                        <button
                            onClick={() => setShowMobileMenu(!showMobileMenu)}
                            className="md:hidden text-stone-700 hover:text-blue-600 transition-all"
                            aria-label="Menú"
                        >
                            {showMobileMenu 
                                ? <IoCloseOutline className="text-3xl" />
                                : <IoMenuOutline className="text-3xl" />
                            }
                        </button>
                    </div>
                </div>
            </nav>

            {/* 👇 MENÚ MÓVIL DESPLEGABLE */}
            {showMobileMenu && (
                <div className="md:hidden absolute top-full left-0 w-full bg-white/95 backdrop-blur-lg shadow-xl border-t border-stone-100 animate-in slide-in-from-top duration-200">
                    <div className="px-6 py-6 space-y-1">
                        {/* Links de navegación */}
                        {navLinks.map((item) => {
                            const isActive = location.pathname === item.path;
                            return (
                                <button
                                    key={item.path}
                                    onClick={() => navigate(item.path)}
                                    className={`w-full text-left px-4 py-3 rounded-lg font-serif italic text-base transition-all ${
                                        isActive 
                                            ? "text-blue-600 bg-blue-50 font-semibold" 
                                            : "text-stone-700 hover:bg-stone-50 hover:text-blue-600"
                                    }`}
                                >
                                    {item.label}
                                </button>
                            );
                        })}

                        {/* Divisor */}
                        <div className="h-[1px] bg-stone-200 my-3"></div>

                        {/* Acciones de cuenta */}
                        {isLoggedIn ? (
                            <>
                                <div className="px-4 py-2">
                                    <p className="text-xs text-stone-400 font-light">Conectado como</p>
                                    <p className="text-sm font-semibold text-stone-800">{user?.nombre || 'Usuario'}</p>
                                    {user?.tiene_fidelizacion && (
                                        <span className="inline-flex items-center gap-1 mt-1 text-[10px] text-emerald-600 font-medium">
                                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                                            Miembro Fidelizado
                                        </span>
                                    )}
                                </div>
                                <button 
                                    onClick={() => navigate('/perfil')}
                                    className="w-full text-left px-4 py-3 rounded-lg text-sm text-stone-700 hover:bg-stone-50 flex items-center gap-3"
                                >
                                    <IoPersonCircle className="text-xl text-blue-600" /> Mi Perfil
                                </button>
                                <button 
                                    onClick={() => navigate('/mis-reservas')}
                                    className="w-full text-left px-4 py-3 rounded-lg text-sm text-stone-700 hover:bg-stone-50 flex items-center gap-3"
                                >
                                    <IoCartOutline className="text-xl text-stone-500" /> Mis Reservas
                                </button>
                                <button 
                                    onClick={() => navigate('/fidelizacion')}
                                    className="w-full text-left px-4 py-3 rounded-lg text-sm text-stone-700 hover:bg-stone-50 flex items-center gap-3"
                                >
                                    <IoWalletOutline className="text-xl text-stone-500" /> Fidelización
                                </button>
                                <div className="h-[1px] bg-stone-200 my-2"></div>
                                <button 
                                    onClick={handleLogout}
                                    className="w-full text-left px-4 py-3 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"
                                >
                                    Cerrar Sesión
                                </button>
                            </>
                        ) : (
                            <button 
                                onClick={() => navigate('/auth')}
                                className="w-full px-4 py-3 bg-slate-900 text-white text-sm font-bold rounded-full hover:bg-blue-600 transition-all duration-300 uppercase tracking-widest"
                            >
                                Iniciar Sesión
                            </button>
                        )}
                    </div>
                </div>
            )}

            {showNotifications && (
                <NotificationPanel onClose={() => setShowNotifications(false)} />
            )}
        </header>
    );
};

export default Header;