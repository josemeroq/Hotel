import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import imageSide from "../assets/login.jpg";
import { API_BASE_URL } from "../config/api";
import Alert from '../components/Alert';

function RecuperarContrasena() {
  const navigate  = useNavigate();
  const [email, setEmail]       = useState("");
  const [cargando, setCargando] = useState(false);
  const [enviado, setEnviado]   = useState(false);
  const [error, setError]       = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/auth/solicitar-recuperacion/`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }
      );
      const data = await response.json();
      if (response.ok) {
        setEnviado(true);
      } else {
        setError(data.errors?.email?.[0] || data.message || "Ocurrió un error. Intenta de nuevo.");
      }
    } catch {
      setError("Error de conexión. Verifica tu red.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="min-h-screen bg-gradient-to-br from-stone-50 via-neutral-50 to-slate-50 flex items-center justify-center p-4 md:p-8">
      <div className="max-w-6xl w-full bg-white rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.08)] overflow-hidden grid md:grid-cols-2 gap-0">

        {/* COLUMNA 1: FORMULARIO */}
        <div className="p-8 md:p-12 lg:p-16 flex flex-col justify-center bg-gradient-to-br from-stone-700 via-neutral-800 to-zinc-800">

          <button
            onClick={() => navigate("/auth")}
            className="flex items-center gap-2 text-stone-400 hover:text-stone-200 text-sm mb-10 w-fit transition-all duration-300 group"
          >
            <svg className="w-4 h-4 transition-transform duration-300 group-hover:-translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Volver al inicio de sesión
          </button>

          {!enviado ? (
            <>
              <div className="flex justify-center mb-8">
                <div className="w-16 h-16 rounded-full bg-stone-600/40 border border-stone-500/50 flex items-center justify-center">
                  <svg className="w-8 h-8 text-stone-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                  </svg>
                </div>
              </div>

              <h2 className="text-3xl md:text-4xl font-light text-stone-100 mb-3 text-center tracking-wide">
                Recuperar Contraseña
              </h2>
              <p className="text-stone-400 text-sm text-center mb-8 font-light leading-relaxed">
                Ingresa tu correo electrónico y te enviaremos un enlace para restablecer tu contraseña.
              </p>

              <form onSubmit={handleSubmit} className="space-y-6">

                {/* ── Error de envío ── */}
                <Alert type="error" dark message={error} />

                <div>
                  <label className="block text-stone-200 text-sm font-semibold mb-2">
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setError(""); }}
                    required
                    disabled={cargando}
                    placeholder="tu@email.com"
                    className="w-full px-4 py-3 bg-stone-600/50 border border-stone-500 rounded-lg
                             text-white placeholder-stone-400 focus:outline-none focus:ring-2
                             focus:ring-stone-400 focus:border-transparent transition-all duration-300"
                  />
                </div>

                <button
                  type="submit"
                  disabled={cargando}
                  className={`w-full py-3 rounded-lg font-semibold text-stone-900 transition-all duration-300 transform
                    ${cargando ? "bg-stone-400 cursor-not-allowed" : "bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5"}`}
                >
                  {cargando ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Enviando...
                    </span>
                  ) : "Enviar Enlace de Recuperación"}
                </button>
              </form>
            </>
          ) : (
            /* ESTADO: EMAIL ENVIADO */
            <div className="text-center space-y-6">
              <div className="flex justify-center mb-2">
                <div className="w-20 h-20 rounded-full bg-green-900/30 border border-green-500/40 flex items-center justify-center animate-bounce-once">
                  <svg className="w-10 h-10 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                  </svg>
                </div>
              </div>
              <h2 className="text-3xl font-light text-stone-100 tracking-wide">¡Correo Enviado!</h2>
              <p className="text-stone-400 text-sm font-light leading-relaxed max-w-sm mx-auto">
                Hemos enviado un enlace de recuperación a{" "}
                <span className="text-stone-200 font-medium">{email}</span>.
                Revisa también tu carpeta de spam.
              </p>
              <div className="bg-stone-700/40 border border-stone-600/40 rounded-lg p-4 text-left space-y-2">
                <p className="text-stone-300 text-xs font-medium uppercase tracking-wider mb-3">¿Qué hacer ahora?</p>
                {["Revisa tu bandeja de entrada", "Haz clic en el enlace del email", "El enlace expira en 1 hora"].map((step, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="w-5 h-5 rounded-full bg-stone-600 text-stone-300 text-xs flex items-center justify-center flex-shrink-0">{i + 1}</span>
                    <span className="text-stone-400 text-sm">{step}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => { setEnviado(false); setEmail(""); }}
                className="text-stone-400 hover:text-stone-200 text-sm underline underline-offset-4 transition-colors duration-300"
              >
                Usar otro correo electrónico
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

export default RecuperarContrasena;