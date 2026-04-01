// src/components/Notificaciones/NotificationPopup.jsx
import React, { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from './NotificationProvider';

const NotificationPopup = () => {
    const { popupsActivos, cerrarPopup, marcarLeida } = useNotifications();
    const navigate = useNavigate();
    const [indiceActual, setIndiceActual] = useState(0);
    const [tiempoRestante, setTiempoRestante] = useState(0);

    // Auto-ajustar índice si se eliminan notificaciones
    useEffect(() => {
        if (indiceActual >= popupsActivos.length && popupsActivos.length > 0) {
            setIndiceActual(popupsActivos.length - 1);
        }
    }, [popupsActivos.length, indiceActual]);

    // Calcular tiempo restante
    useEffect(() => {
        if (popupsActivos.length === 0) return;

        const interval = setInterval(() => {
            const notifActual = popupsActivos[indiceActual];
            if (!notifActual) return;

            const transcurrido = Date.now() - notifActual.mostrarDesde;
            const restante = Math.max(0, notifActual.duracion - transcurrido);
            setTiempoRestante(Math.ceil(restante / 1000));
        }, 1000);

        return () => clearInterval(interval);
    }, [popupsActivos, indiceActual]);

    if (popupsActivos.length === 0) return null;

    const notificacion = popupsActivos[indiceActual];
    if (!notificacion) return null;

    const handleSiguiente = () => {
        if (indiceActual < popupsActivos.length - 1) {
            setIndiceActual(prev => prev + 1);
        }
    };

    const handleAnterior = () => {
        if (indiceActual > 0) {
            setIndiceActual(prev => prev - 1);
        }
    };

    const handleCerrar = () => {
        cerrarPopup(notificacion.id);
        if (indiceActual >= popupsActivos.length - 1 && indiceActual > 0) {
            setIndiceActual(prev => prev - 1);
        }
    };

    const handleMarcarLeida = () => {
        marcarLeida(notificacion.id);
    };

    const handleAccion = () => {
        marcarLeida(notificacion.id);
        if (notificacion.accion_url) {
            navigate(notificacion.accion_url);
            cerrarPopup(notificacion.id);
        }
    };

    const getPrioridadColor = () => {
        const colores = {
            'Alta': 'bg-red-500',
            'Normal': 'bg-blue-500',
            'Baja': 'bg-gray-500'
        };
        return colores[notificacion.prioridad] || 'bg-blue-500';
    };

    const formatTiempo = (segundos) => {
        const mins = Math.floor(segundos / 60);
        const secs = segundos % 60;
        return mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `${secs}s`;
    };

    return (
        <div className="fixed bottom-6 right-6 z-[9999] animate-[slide-up_0.3s_ease-out]">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[380px] overflow-hidden">
                
                {/* Barra superior con color de prioridad */}
                <div className={`h-1 ${getPrioridadColor()}`} />

                {/* Header */}
                <div className="px-5 py-4 border-b border-slate-100">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                            <span className="text-2xl flex-shrink-0 mt-0.5">
                                {notificacion.icono || '🔔'}
                            </span>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-sm font-semibold text-slate-900 mb-0.5 truncate">
                                    {notificacion.titulo}
                                </h3>
                                <span className="text-xs text-slate-500 font-medium">
                                    {notificacion.tipo_display || notificacion.tipo}
                                </span>
                            </div>
                        </div>
                        <button
                            onClick={handleCerrar}
                            className="flex-shrink-0 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full p-1.5 transition-all"
                            title="Cerrar"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Contenido */}
                <div className="px-5 py-4">
                    <p className="text-sm text-slate-700 leading-relaxed">
                        {notificacion.mensaje}
                    </p>

                    {/* Botón de acción si existe */}
                    {notificacion.accion_texto && notificacion.accion_url && (
                        <button
                            onClick={handleAccion}
                            className="mt-4 w-full bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium py-2.5 px-4 rounded-lg transition-all"
                        >
                            {notificacion.accion_texto}
                        </button>
                    )}
                </div>

                {/* Footer con navegación */}
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                        
                        {/* Marcar como leída */}
                        <button
                            onClick={handleMarcarLeida}
                            disabled={notificacion.leida}
                            className={`flex items-center gap-1.5 text-xs font-medium transition-all ${
                                notificacion.leida
                                    ? 'text-emerald-600 cursor-default'
                                    : 'text-slate-600 hover:text-blue-600'
                            }`}
                            title={notificacion.leida ? 'Ya leída' : 'Marcar como leída'}
                        >
                            <Check size={14} />
                            {notificacion.leida ? 'Leída' : 'Marcar leída'}
                        </button>

                        {/* Navegación si hay múltiples */}
                        {popupsActivos.length > 1 && (
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleAnterior}
                                    disabled={indiceActual === 0}
                                    className="text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all p-1 hover:bg-slate-200 rounded"
                                    title="Anterior"
                                >
                                    <ChevronLeft size={18} />
                                </button>
                                
                                <span className="text-xs font-medium text-slate-600 min-w-[40px] text-center">
                                    {indiceActual + 1} / {popupsActivos.length}
                                </span>
                                
                                <button
                                    onClick={handleSiguiente}
                                    disabled={indiceActual === popupsActivos.length - 1}
                                    className="text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all p-1 hover:bg-slate-200 rounded"
                                    title="Siguiente"
                                >
                                    <ChevronRight size={18} />
                                </button>
                            </div>
                        )}

                        {/* Tiempo restante */}
                        <span className="text-xs text-slate-500 font-mono">
                            {formatTiempo(tiempoRestante)}
                        </span>
                    </div>
                </div>

                {/* Barra de progreso */}
                <div className="h-1 bg-slate-200">
                    <div
                        className={`h-full transition-all duration-1000 ${getPrioridadColor()}`}
                        style={{
                            width: `${(tiempoRestante / (notificacion.duracion / 1000)) * 100}%`
                        }}
                    />
                </div>
            </div>
        </div>
    );
};

export default NotificationPopup;