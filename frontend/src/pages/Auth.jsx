import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Login from "./Login";
import Registro from "./Registro";
import imageSide from "../assets/login.jpg";
import { API_BASE_URL } from "../config/api";

// ─── Mensajes según motivo de cierre ─────────────────────────────────────────
const MENSAJES_SESION = {
  inactividad: {
    icono: '⏱️',
    titulo: 'Sesión cerrada por inactividad',
    texto: 'Estuviste inactivo por 30 minutos. Inicia sesión nuevamente para continuar.',
    color: {
      fondo:   'bg-amber-900/30',
      borde:   'border-amber-500/40',
      titulo:  'text-amber-300',
      texto:   'text-amber-400/80',
    },
  },
  token_expirado: {
    icono: '🔒',
    titulo: 'Sesión expirada',
    texto: 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.',
    color: {
      fondo:   'bg-blue-900/30',
      borde:   'border-blue-500/40',
      titulo:  'text-blue-300',
      texto:   'text-blue-400/80',
    },
  },
};

function Auth() {
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);

  // Banner sesión cerrada
  const [motivoCierre, setMotivoCierre] = useState(null);

  // Banner email no verificado
  const [emailNoVerificado, setEmailNoVerificado] = useState(false);
  const [emailParaReenviar, setEmailParaReenviar] = useState('');
  const [reenvioEstado, setReenvioEstado] = useState(''); // '' | 'enviando' | 'enviado'

  // Leer motivo de cierre al montar
  useEffect(() => {
    const motivo = sessionStorage.getItem('sesion_cerrada_motivo');
    if (motivo && MENSAJES_SESION[motivo]) {
      setMotivoCierre(motivo);
      sessionStorage.removeItem('sesion_cerrada_motivo'); // mostrar solo una vez
    }
  }, []);

  const onEmailNoVerificado = (email) => {
    setEmailNoVerificado(true);
    setEmailParaReenviar(email);
  };

  const handleReenviar = async () => {
    setReenvioEstado('enviando');
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/reenviar-verificacion/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailParaReenviar }),
      });
      const data = await response.json();
      setReenvioEstado(response.ok && data.success ? 'enviado' : '');
    } catch {
      setReenvioEstado('');
    }
  };

  const msgCierre = motivoCierre ? MENSAJES_SESION[motivoCierre] : null;

  return (
    <section className="min-h-screen bg-gradient-to-br from-stone-50 via-neutral-50 to-slate-50 flex items-center justify-center p-4 md:p-8">

      <div className="max-w-6xl w-full bg-white rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.08)] overflow-hidden grid md:grid-cols-2 gap-0">

        {/* COLUMNA 1: FORMULARIO */}
        <div className="p-8 md:p-12 lg:p-16 flex flex-col justify-center bg-gradient-to-br from-stone-700 via-neutral-800 to-zinc-800">
          <h2 className="text-3xl md:text-4xl font-light text-stone-100 mb-10 text-center tracking-wide">
            {isLogin ? 'Iniciar Sesión' : 'Crear Cuenta'}
          </h2>

          {/* ── Banner: sesión cerrada por inactividad / token expirado ── */}
          {msgCierre && isLogin && (
            <div className={`mb-6 ${msgCierre.color.fondo} border ${msgCierre.color.borde} rounded-lg p-4`}>
              <div className="flex items-start gap-3">
                <span className="text-lg flex-shrink-0 mt-0.5">{msgCierre.icono}</span>
                <div>
                  <p className={`${msgCierre.color.titulo} text-sm font-medium mb-1`}>
                    {msgCierre.titulo}
                  </p>
                  <p className={`${msgCierre.color.texto} text-xs font-light`}>
                    {msgCierre.texto}
                  </p>
                </div>
                <button
                  onClick={() => setMotivoCierre(null)}
                  className="ml-auto text-stone-400 hover:text-stone-200 text-lg leading-none flex-shrink-0"
                  title="Cerrar"
                >×</button>
              </div>
            </div>
          )}

          {/* ── Banner: email no verificado ── */}
          {emailNoVerificado && isLogin && (
            <div className="mb-6 bg-amber-900/30 border border-amber-500/40 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                <div className="flex-1">
                  <p className="text-amber-300 text-sm font-medium mb-1">Correo no verificado</p>
                  <p className="text-amber-400/80 text-xs font-light mb-3">
                    Debes verificar tu cuenta antes de iniciar sesión. Revisa tu bandeja de entrada.
                  </p>
                  {reenvioEstado === 'enviado' ? (
                    <p className="text-green-400 text-xs font-medium">✓ Nuevo enlace enviado a {emailParaReenviar}</p>
                  ) : (
                    <button
                      onClick={handleReenviar}
                      disabled={reenvioEstado === 'enviando'}
                      className="text-amber-300 hover:text-white text-xs underline underline-offset-2 transition-colors duration-300 disabled:opacity-50"
                    >
                      {reenvioEstado === 'enviando' ? 'Enviando...' : 'Reenviar enlace de verificación'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {isLogin ? (
            <Login onEmailNoVerificado={onEmailNoVerificado} />
          ) : (
            <Registro />
          )}

          {/* Enlace ¿Olvidaste tu contraseña? */}
          {isLogin && (
            <div className="mt-4 text-center">
              <button
                onClick={() => navigate('/recuperar-contrasena')}
                className="text-stone-400 hover:text-stone-200 text-sm transition-all duration-300 hover:underline underline-offset-4"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          )}

          <p className="text-center text-stone-300 mt-6 text-sm font-light">
            {isLogin ? (
              <>
                ¿No tienes una cuenta?{' '}
                <button
                  onClick={() => { setIsLogin(false); setEmailNoVerificado(false); setMotivoCierre(null); }}
                  className="text-stone-200 font-medium hover:text-white hover:underline transition-all duration-300"
                >
                  Regístrate aquí
                </button>
              </>
            ) : (
              <>
                ¿Ya tienes una cuenta?{' '}
                <button
                  onClick={() => setIsLogin(true)}
                  className="text-stone-200 font-medium hover:text-white hover:underline transition-all duration-300"
                >
                  Inicia Sesión
                </button>
              </>
            )}
          </p>
        </div>

        {/* COLUMNA 2: IMAGEN */}
        <div
          className="hidden md:block h-full min-h-[500px] bg-cover bg-center relative"
          style={{ backgroundImage: `url(${imageSide})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-stone-900/50 via-neutral-900/20 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-stone-400 to-transparent" />
        </div>

      </div>
    </section>
  );
}

export default Auth;