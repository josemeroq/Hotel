import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import imageSide from "../assets/login.jpg";
import { API_BASE_URL } from "../config/api";
import Alert from '../components/Alert';

function VerificarEmail() {
  const navigate      = useNavigate();
  const { token }     = useParams();
  const [estado, setEstado]               = useState("verificando");
  const [userInfo, setUserInfo]           = useState(null);
  const [emailReenvio, setEmailReenvio]   = useState("");
  const [reenvioEstado, setReenvioEstado] = useState(""); // "" | "enviando" | "enviado" | "error"

 
  const yaVerificado = useRef(false);

  useEffect(() => {
    if (!token) { setEstado("error"); return; }
    if (yaVerificado.current) return;  
    yaVerificado.current = true;       

    const verificar = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/verificar-email/${token}/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" }
        });
        const data = await response.json();
        if (response.ok && data.success) { setUserInfo(data.user); setEstado("exito"); }
        else if (data.expired)           { setEstado("expirado"); }
        else                             { setEstado("error"); }
      } catch { setEstado("error"); }
    };
    verificar();
  }, [token]);

  const handleReenviar = async (e) => {
    e.preventDefault();
    setReenvioEstado("enviando");
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/reenviar-verificacion/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailReenvio }),
      });
      const data = await response.json();
      setReenvioEstado(response.ok && data.success ? "enviado" : "error");
    } catch { setReenvioEstado("error"); }
  };

  return (
    <section className="min-h-screen bg-gradient-to-br from-stone-50 via-neutral-50 to-slate-50 flex items-center justify-center p-4 md:p-8">
      <div className="max-w-6xl w-full bg-white rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.08)] overflow-hidden grid md:grid-cols-2 gap-0">

        <div className="p-8 md:p-12 lg:p-16 flex flex-col justify-center bg-gradient-to-br from-stone-700 via-neutral-800 to-zinc-800">

          {/* ── VERIFICANDO ── */}
          {estado === "verificando" && (
            <div className="text-center space-y-6 py-8">
              <div className="flex justify-center">
                <div className="relative">
                  <svg className="animate-spin h-16 w-16 text-stone-500" viewBox="0 0 24 24">
                    <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
                    <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <svg className="w-6 h-6 text-stone-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                    </svg>
                  </div>
                </div>
              </div>
              <h2 className="text-2xl font-light text-stone-100 tracking-wide">Verificando tu correo...</h2>
              <p className="text-stone-400 text-sm font-light">Esto solo tomará un momento.</p>
            </div>
          )}

          {/* ── ÉXITO ── */}
          {estado === "exito" && (
            <div className="text-center space-y-6">
              <div className="flex justify-center">
                <div className="w-24 h-24 rounded-full bg-green-900/30 border-2 border-green-500/40 flex items-center justify-center animate-bounce-once">
                  <svg className="w-12 h-12 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div>
                <h2 className="text-3xl md:text-4xl font-light text-stone-100 tracking-wide mb-2">¡Cuenta Verificada!</h2>
                {userInfo && (
                  <p className="text-stone-300 font-light">Bienvenido, <span className="font-medium text-white">{userInfo.nombre}</span></p>
                )}
              </div>
              <p className="text-stone-400 text-sm font-light leading-relaxed max-w-sm mx-auto">
                Tu correo electrónico ha sido verificado. Ya puedes acceder a todas las funciones de Manta Real.
              </p>
              <div className="bg-stone-700/40 border border-stone-600/40 rounded-lg p-4 text-left space-y-3">
                <p className="text-stone-300 text-xs font-medium uppercase tracking-wider">Lo que tienes disponible</p>
                {[["🏨","Reservar habitaciones"],["⭐","Acceder al programa de fidelización"],["💳","Realizar pagos en línea"]].map(([icon, text], i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-lg">{icon}</span>
                    <span className="text-stone-400 text-sm">{text}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => navigate("/auth")}
                className="w-full py-3 rounded-lg font-semibold text-stone-900 bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 transform"
              >
                Iniciar Sesión
              </button>
            </div>
          )}

          {/* ── EXPIRADO ── */}
          {estado === "expirado" && (
            <div className="space-y-6">
              <div className="text-center">
                <div className="flex justify-center mb-5">
                  <div className="w-20 h-20 rounded-full bg-amber-900/30 border border-amber-500/40 flex items-center justify-center">
                    <svg className="w-10 h-10 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <h2 className="text-3xl font-light text-stone-100 tracking-wide mb-2">Enlace Expirado</h2>
                <p className="text-stone-400 text-sm font-light leading-relaxed max-w-sm mx-auto">
                  El enlace de verificación expiró (válido 24 horas). Solicita uno nuevo con tu correo.
                </p>
              </div>

              {reenvioEstado === "enviado" ? (
                <div className="bg-green-900/30 border border-green-500/40 rounded-lg p-4 text-center">
                  <svg className="w-8 h-8 text-green-400 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-green-300 text-sm font-medium">¡Nuevo enlace enviado!</p>
                  <p className="text-green-400/70 text-xs mt-1">Revisa tu bandeja de entrada y spam.</p>
                </div>
              ) : (
                <form onSubmit={handleReenviar} className="space-y-4">
                  <Alert
                    type="error"
                    dark
                    message={reenvioEstado === "error" ? "Error al enviar. Verifica el correo e intenta de nuevo." : ""}
                  />
                  <div>
                    <label className="block text-stone-200 text-sm font-semibold mb-2">Tu correo electrónico</label>
                    <input
                      type="email"
                      value={emailReenvio}
                      onChange={e => { setEmailReenvio(e.target.value); setReenvioEstado(""); }}
                      required
                      placeholder="tu@email.com"
                      className="w-full px-4 py-3 bg-stone-600/50 border border-stone-500 rounded-lg text-white placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 focus:border-transparent transition-all duration-300"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={reenvioEstado === "enviando"}
                    className={`w-full py-3 rounded-lg font-semibold text-stone-900 transition-all duration-300 transform ${
                      reenvioEstado === "enviando" ? "bg-stone-400 cursor-not-allowed" : "bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5"
                    }`}
                  >
                    {reenvioEstado === "enviando" ? (
                      <span className="flex items-center justify-center gap-2">
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Enviando...
                      </span>
                    ) : "Reenviar Enlace de Verificación"}
                  </button>
                </form>
              )}

              <button
                onClick={() => navigate("/auth")}
                className="w-full text-center text-stone-400 hover:text-stone-200 text-sm underline underline-offset-4 transition-colors duration-300"
              >
                Volver al inicio de sesión
              </button>
            </div>
          )}

          {/* ── ERROR ── */}
          {estado === "error" && (
            <div className="text-center space-y-6">
              <div className="flex justify-center">
                <div className="w-20 h-20 rounded-full bg-red-900/30 border border-red-500/40 flex items-center justify-center">
                  <svg className="w-10 h-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <h2 className="text-3xl font-light text-stone-100 tracking-wide">Enlace Inválido</h2>
              <p className="text-stone-400 text-sm font-light leading-relaxed max-w-sm mx-auto">
                Este enlace de verificación no es válido o ya fue utilizado anteriormente.
              </p>
              <button
                onClick={() => navigate("/auth")}
                className="w-full py-3 rounded-lg font-semibold text-stone-900 bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 transform"
              >
                Volver al Inicio
              </button>
            </div>
          )}

        </div>

        {/* COLUMNA 2: IMAGEN */}
        <div className="hidden md:block h-full min-h-[500px] bg-cover bg-center relative" style={{ backgroundImage: `url(${imageSide})` }}>
          <div className="absolute inset-0 bg-gradient-to-t from-stone-900/50 via-neutral-900/20 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-stone-400 to-transparent" />
        </div>
      </div>

      <style>{`
        @keyframes bounce-once {
          0%, 100% { transform: translateY(0); }
          40% { transform: translateY(-12px); }
          60% { transform: translateY(-6px); }
        }
        .animate-bounce-once { animation: bounce-once 0.6s ease; }
      `}</style>
    </section>
  );
}

export default VerificarEmail;