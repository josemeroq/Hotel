import React, { useState } from 'react';

// ── Variantes para fondo CLARO ────────────────────────────────────────────────
const VARIANTS_LIGHT = {
  error: {
    wrapper:  'bg-red-50/80 border-red-200',
    icon:     'text-red-500',
    title:    'text-red-800',
    message:  'text-red-700',
    btn:      'text-red-600 hover:text-red-800 border-red-200 hover:border-red-400',
    dismiss:  'text-red-300 hover:text-red-500',
    svg: (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
        />
      </svg>
    ),
  },
  success: {
    wrapper:  'bg-emerald-50/80 border-emerald-200',
    icon:     'text-emerald-500',
    title:    'text-emerald-800',
    message:  'text-emerald-700',
    btn:      'text-emerald-600 hover:text-emerald-800 border-emerald-200 hover:border-emerald-400',
    dismiss:  'text-emerald-300 hover:text-emerald-500',
    svg: (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  warning: {
    wrapper:  'bg-amber-50/80 border-amber-200',
    icon:     'text-amber-500',
    title:    'text-amber-800',
    message:  'text-amber-700',
    btn:      'text-amber-600 hover:text-amber-800 border-amber-200 hover:border-amber-400',
    dismiss:  'text-amber-300 hover:text-amber-500',
    svg: (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
        />
      </svg>
    ),
  },
};

// ── Variantes para fondo OSCURO (stone-700/800, zinc-800, neutral-800, etc.) ──
const VARIANTS_DARK = {
  error: {
    wrapper:  'bg-red-900/30 border-red-500/50',
    icon:     'text-red-400',
    title:    'text-red-200',
    message:  'text-red-300',
    btn:      'text-red-400 hover:text-red-200 border-red-500/40 hover:border-red-400',
    dismiss:  'text-red-500 hover:text-red-300',
    svg: (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
        />
      </svg>
    ),
  },
  success: {
    wrapper:  'bg-green-900/30 border-green-500/50',
    icon:     'text-green-400',
    title:    'text-green-200',
    message:  'text-green-300',
    btn:      'text-green-400 hover:text-green-200 border-green-500/40 hover:border-green-400',
    dismiss:  'text-green-500 hover:text-green-300',
    svg: (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  warning: {
    wrapper:  'bg-amber-900/30 border-amber-500/50',
    icon:     'text-amber-400',
    title:    'text-amber-200',
    message:  'text-amber-300',
    btn:      'text-amber-400 hover:text-amber-200 border-amber-500/40 hover:border-amber-400',
    dismiss:  'text-amber-500 hover:text-amber-300',
    svg: (
      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
        />
      </svg>
    ),
  },
};

/**
 * @param {'error'|'success'|'warning'} type  - Variante visual
 * @param {boolean} [dark=false]  - Tema oscuro: para fondos stone-700/800, zinc-800, etc.
 * @param {string}  [title]       - Título breve (opcional)
 * @param {string}  message       - Mensaje principal
 * @param {{ label: string, onClick: Function, loading?: boolean }} [action] - Botón opcional
 * @param {boolean} [dismissible=false]  - Muestra X para cerrar
 * @param {boolean} [visible]            - Controlado externamente
 * @param {Function} [onDismiss]         - Callback al cerrar
 * @param {string}  [className]          - Clases extra
 */
export default function Alert({
  type = 'error',
  dark = false,
  title,
  message,
  action,
  dismissible = false,
  visible: controlledVisible,
  onDismiss,
  className = '',
}) {
  const [internalVisible, setInternalVisible] = useState(true);

  // Soporte para controlled / uncontrolled
  const isControlled = controlledVisible !== undefined;
  const visible = isControlled ? controlledVisible : internalVisible;

  const handleDismiss = () => {
    if (!isControlled) setInternalVisible(false);
    onDismiss?.();
  };

  if (!visible || !message) return null;

  const VARIANTS = dark ? VARIANTS_DARK : VARIANTS_LIGHT;
  const v = VARIANTS[type] || VARIANTS.error;

  return (
    <div
      role="alert"
      className={`
        flex items-start gap-3
        border rounded-xl px-4 py-3.5
        transition-all duration-300
        ${v.wrapper}
        ${className}
      `}
    >
      {/* Icono */}
      <span className={`mt-[1px] ${v.icon}`}>{v.svg}</span>

      {/* Contenido */}
      <div className="flex-1 min-w-0">
        {title && (
          <p className={`text-xs font-semibold uppercase tracking-widest mb-1 ${v.title}`}>
            {title}
          </p>
        )}
        <p className={`text-sm font-serif italic leading-relaxed ${v.message}`}>
          {message}
        </p>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            disabled={action.loading}
            className={`
              mt-2 text-xs uppercase tracking-widest
              border-b pb-px transition-all duration-300
              disabled:opacity-50 disabled:cursor-not-allowed
              ${v.btn}
            `}
          >
            {action.loading ? 'Procesando...' : action.label}
          </button>
        )}
      </div>

      {/* Botón cerrar */}
      {(dismissible || onDismiss) && (
        <button
          type="button"
          onClick={handleDismiss}
          className={`flex-shrink-0 transition-colors duration-200 ${v.dismiss}`}
          aria-label="Cerrar aviso"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}