import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Bell } from 'lucide-react';
import { useNotifications } from './NotificationProvider';
import { useNavigate } from 'react-router-dom';

const NotificationPanel = ({ onClose }) => {
    const { notificaciones, marcarLeida, marcarTodasLeidas } = useNotifications();
    const navigate = useNavigate();

    // Bloquear scroll del body cuando el panel está abierto
    useEffect(() => {
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = ''; };
    }, []);

    const handleClick = (notif) => {
        marcarLeida(notif.id);
        if (notif.accion_url) {
            navigate(notif.accion_url);
            onClose();
        }
    };

    const getIcono = (tipo) => {
        const iconos = {
            'promocion': '🔥',
            'beneficio_ganado': '🎁',
            'puntos_por_expirar': '⏰',
            'nivel_upgrade': '⭐',
            'reserva_confirmada': '✅',
            'pago_recibido': '💰',
            'alerta': '⚠️'
        };
        return iconos[tipo] || '🔔';
    };

    const formatTiempo = (fecha) => {
        const ahora = new Date();
        const fechaNotif = new Date(fecha);
        const diff = Math.floor((ahora - fechaNotif) / 1000);

        if (diff < 60) return 'Hace un momento';
        if (diff < 3600) return `Hace ${Math.floor(diff / 60)} min`;
        if (diff < 86400) return `Hace ${Math.floor(diff / 3600)} h`;
        if (diff < 604800) return `Hace ${Math.floor(diff / 86400)} días`;
        return fechaNotif.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    };

    // Portal: renderiza directamente en document.body, escapa del header fixed
    return createPortal(
        <div className="fixed inset-0 z-[9999]">
            {/* Overlay */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Panel — siempre ocupa toda la altura del viewport */}
            <div className="absolute top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl flex flex-col">
                
                {/* Header del panel */}
                <div className="flex-shrink-0 px-6 py-5 border-b border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-xl font-bold text-slate-900">Notificaciones</h2>
                        <button
                            onClick={onClose}
                            className="text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full p-2 transition-all"
                            title="Cerrar"
                        >
                            <X size={24} />
                        </button>
                    </div>

                    {notificaciones.length > 0 && (
                        <button
                            onClick={marcarTodasLeidas}
                            className="flex items-center gap-2 text-xs font-medium text-blue-600 hover:text-blue-700 transition-all"
                        >
                            <Check size={14} />
                            Marcar todas como leídas
                        </button>
                    )}
                </div>

                {/* Lista scrolleable */}
                <div className="flex-1 overflow-y-auto overscroll-contain">
                    {notificaciones.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full px-6 text-center">
                            <Bell size={64} className="text-slate-300 mb-4" />
                            <h3 className="text-lg font-semibold text-slate-700 mb-2">Todo al día</h3>
                            <p className="text-sm text-slate-500">No tienes notificaciones pendientes</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {notificaciones.map((notif) => (
                                <div
                                    key={`panel-${notif.id}`}
                                    onClick={() => handleClick(notif)}
                                    className={`px-6 py-4 hover:bg-slate-50 cursor-pointer transition-all ${
                                        !notif.leida ? 'bg-blue-50/50' : ''
                                    }`}
                                >
                                    <div className="flex items-start gap-4">
                                        <div className="flex-shrink-0 text-2xl mt-0.5">
                                            {notif.icono || getIcono(notif.tipo)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="text-sm font-semibold text-slate-900 mb-1 truncate">
                                                {notif.titulo}
                                            </h4>
                                            <p className="text-sm text-slate-600 line-clamp-2 mb-2">
                                                {notif.mensaje}
                                            </p>
                                            <span className="text-xs text-slate-500">
                                                {formatTiempo(notif.fecha_creacion)}
                                            </span>
                                        </div>
                                        {!notif.leida && (
                                            <div className="flex-shrink-0">
                                                <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-pulse" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default NotificationPanel;