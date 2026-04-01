import React, { useEffect } from 'react';

const VARIANTS = {
  danger: {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
        />
      </svg>
    ),
    iconBg:  'bg-red-50 text-red-500',
    titleCl: 'text-slate-900',
    msgCl:   'text-slate-500',
    btnConfirmar: 'bg-red-600 hover:bg-red-700 text-white',
    btnCancelar:  'border border-slate-200 text-slate-600 hover:bg-slate-50',
  },
  warning: {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
        />
      </svg>
    ),
    iconBg:  'bg-amber-50 text-amber-500',
    titleCl: 'text-slate-900',
    msgCl:   'text-slate-500',
    btnConfirmar: 'bg-amber-500 hover:bg-amber-600 text-white',
    btnCancelar:  'border border-slate-200 text-slate-600 hover:bg-slate-50',
  },
  info: {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
        />
      </svg>
    ),
    iconBg:  'bg-blue-50 text-blue-500',
    titleCl: 'text-slate-900',
    msgCl:   'text-slate-500',
    btnConfirmar: 'bg-slate-900 hover:bg-slate-700 text-white',
    btnCancelar:  'border border-slate-200 text-slate-600 hover:bg-slate-50',
  },
};

export default function ConfirmModal({ config, onClose }) {
  // Cerrar con Escape
  useEffect(() => {
    if (!config) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [config, onClose]);

  // Bloquear scroll del body
  useEffect(() => {
    if (config) document.body.style.overflow = 'hidden';
    else        document.body.style.overflow = '';
    return ()  => { document.body.style.overflow = ''; };
  }, [config]);

  if (!config) return null;

  const v = VARIANTS[config.tipo || 'danger'];

  const handleConfirmar = () => {
    config.onConfirmar?.();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-titulo"
    >
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Caja */}
      <div className="relative z-10 bg-white rounded-3xl shadow-2xl w-full max-w-md p-8 animate-[fadeInUp_0.2s_ease-out]">

        {/* Icono */}
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5 ${v.iconBg}`}>
          {v.icon}
        </div>

        {/* Contenido */}
        <div className="text-center mb-8">
          <h2
            id="modal-titulo"
            className={`text-xl font-serif italic mb-2 ${v.titleCl}`}
          >
            {config.titulo}
          </h2>
          <p className={`text-sm leading-relaxed font-serif italic ${v.msgCl}`}>
            {config.mensaje}
          </p>
          {config.detalle && (
            <p className="mt-2 text-xs text-slate-400">{config.detalle}</p>
          )}
        </div>

        {/* Botones */}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-medium tracking-wide transition-all duration-200 ${v.btnCancelar}`}
          >
            {config.labelCancelar || 'Cancelar'}
          </button>
          <button
            onClick={handleConfirmar}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-medium tracking-wide transition-all duration-200 shadow-sm ${v.btnConfirmar}`}
          >
            {config.labelConfirmar || 'Confirmar'}
          </button>
        </div>

      </div>
    </div>
  );
}