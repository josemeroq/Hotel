import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import imageSide from "../assets/login.jpg";
import { API_BASE_URL } from "../config/api";
import Alert from '../components/Alert';

function RestablecerContrasena() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [step, setStep]       = useState("verificando"); // verificando | formulario | expirado | exito
  const [userInfo, setUserInfo] = useState(null);
  const [formData, setFormData] = useState({ new_password: "", confirm_password: "" });
  const [showPass, setShowPass] = useState({ new: false, confirm: false });
  const [cargando, setCargando] = useState(false);
  const [error, setError]       = useState("");

  useEffect(() => {
    if (!token) { setStep("expirado"); return; }
    const verificar = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/verificar-token-recuperacion/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const data = await response.json();
        if (response.ok && data.valid) { setUserInfo(data.user); setStep("formulario"); }
        else { setStep("expirado"); }
      } catch { setStep("expirado"); }
    };
    verificar();
  }, [token]);

  const handleChange = (e) => {
    setFormData((p) => ({ ...p, [e.target.name]: e.target.value }));
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.new_password !== formData.confirm_password) { setError("Las contraseñas no coinciden."); return; }
    if (formData.new_password.length < 4) { setError("La contraseña debe tener al menos 4 caracteres."); return; }
    setCargando(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/restablecer-contrasena/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...formData }),
      });
      const data = await response.json();
      if (response.ok && data.success) { setStep("exito"); }
      else { setError(data.errors?.non_field_errors?.[0] || data.message || "Error al restablecer."); }
    } catch { setError("Error de conexión."); }
    finally { setCargando(false); }
  };

  const EyeIcon = ({ open }) => (
    <svg className="w-5 h-5 text-stone-300 hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
      {open
        ? (<><path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" /><path strokeLinecap="round" strokeLinejoin="round" d="M10.5 10.5a2 2 0 002.83 2.83" /></>)
        : (<><path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></>)
      }
    </svg>
  );

  const strength = formData.new_password.length === 0 ? 0 : formData.new_password.length < 6 ? 1 : formData.new_password.length < 10 ? 2 : 3;
  const strengthColors = ["", "bg-red-500", "bg-yellow-500", "bg-green-500"];
  const strengthLabels = ["", "Débil", "Regular", "Fuerte"];

  return (
    <section className="min-h-screen bg-gradient-to-br from-stone-50 via-neutral-50 to-slate-50 flex items-center justify-center p-4 md:p-8">
      <div className="max-w-6xl w-full bg-white rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.08)] overflow-hidden grid md:grid-cols-2 gap-0">

        <div className="p-8 md:p-12 lg:p-16 flex flex-col justify-center bg-gradient-to-br from-stone-700 via-neutral-800 to-zinc-800">

          {/* ── VERIFICANDO ── */}
          {step === "verificando" && (
            <div className="text-center space-y-6 py-8">
              <div className="flex justify-center">
                <svg className="animate-spin h-12 w-12 text-stone-300" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
              <p className="text-stone-400 font-light">Verificando enlace...</p>
            </div>
          )}

          {/* ── EXPIRADO ── */}
          {step === "expirado" && (
            <div className="text-center space-y-6">
              <div className="flex justify-center">
                <div className="w-20 h-20 rounded-full bg-red-900/30 border border-red-500/40 flex items-center justify-center">
                  <svg className="w-10 h-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                </div>
              </div>
              <h2 className="text-3xl font-light text-stone-100 tracking-wide">Enlace Expirado</h2>
              <p className="text-stone-400 text-sm font-light leading-relaxed max-w-sm mx-auto">
                Este enlace de recuperación ha expirado o ya fue utilizado. Los enlaces tienen validez de 1 hora.
              </p>
              <button
                onClick={() => navigate("/recuperar-contrasena")}
                className="w-full py-3 rounded-lg font-semibold text-stone-900 bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 transform"
              >
                Solicitar Nuevo Enlace
              </button>
              <button
                onClick={() => navigate("/auth")}
                className="text-stone-400 hover:text-stone-200 text-sm underline underline-offset-4 transition-colors duration-300"
              >
                Volver al inicio de sesión
              </button>
            </div>
          )}

          {/* ── FORMULARIO ── */}
          {step === "formulario" && (
            <>
              <button
                onClick={() => navigate("/auth")}
                className="flex items-center gap-2 text-stone-400 hover:text-stone-200 text-sm mb-8 w-fit transition-all duration-300 group"
              >
                <svg className="w-4 h-4 transition-transform duration-300 group-hover:-translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
                Volver
              </button>

              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 rounded-full bg-stone-600/40 border border-stone-500/50 flex items-center justify-center">
                  <svg className="w-8 h-8 text-stone-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                  </svg>
                </div>
              </div>

              <h2 className="text-3xl md:text-4xl font-light text-stone-100 mb-3 text-center tracking-wide">Nueva Contraseña</h2>
              {userInfo && (
                <p className="text-stone-400 text-sm text-center mb-8 font-light">
                  Hola, <span className="text-stone-200 font-medium">{userInfo.nombre}</span>. Elige una nueva contraseña segura.
                </p>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">

                {/* ── Error de validación / API ── */}
                <Alert type="error" dark message={error} />

                {/* Nueva contraseña */}
                <div>
                  <label className="block text-stone-200 text-sm font-semibold mb-2">Nueva Contraseña</label>
                  <div className="relative">
                    <input
                      type={showPass.new ? "text" : "password"}
                      name="new_password"
                      value={formData.new_password}
                      onChange={handleChange}
                      required
                      disabled={cargando}
                      placeholder="••••••••"
                      className="w-full px-4 py-3 pr-12 bg-stone-600/50 border border-stone-500 rounded-lg text-white placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-400 focus:border-transparent transition-all duration-300"
                    />
                    <button type="button" onClick={() => setShowPass(p => ({ ...p, new: !p.new }))} className="absolute right-3 top-1/2 -translate-y-1/2">
                      <EyeIcon open={showPass.new} />
                    </button>
                  </div>
                  {formData.new_password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-1">
                        {[1,2,3].map(l => (
                          <div key={l} className={`h-1 flex-1 rounded-full transition-all duration-300 ${strength >= l ? strengthColors[strength] : "bg-stone-600"}`} />
                        ))}
                      </div>
                      <p className={`text-xs ${strength === 1 ? "text-red-400" : strength === 2 ? "text-yellow-400" : "text-green-400"}`}>
                        {strengthLabels[strength]}
                      </p>
                    </div>
                  )}
                </div>

                {/* Confirmar contraseña */}
                <div>
                  <label className="block text-stone-200 text-sm font-semibold mb-2">Confirmar Contraseña</label>
                  <div className="relative">
                    <input
                      type={showPass.confirm ? "text" : "password"}
                      name="confirm_password"
                      value={formData.confirm_password}
                      onChange={handleChange}
                      required
                      disabled={cargando}
                      placeholder="••••••••"
                      className={`w-full px-4 py-3 pr-12 bg-stone-600/50 border rounded-lg text-white placeholder-stone-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all duration-300 ${
                        formData.confirm_password && formData.new_password !== formData.confirm_password
                          ? "border-red-500 focus:ring-red-400"
                          : formData.confirm_password && formData.new_password === formData.confirm_password
                          ? "border-green-500 focus:ring-green-400"
                          : "border-stone-500 focus:ring-stone-400"
                      }`}
                    />
                    <button type="button" onClick={() => setShowPass(p => ({ ...p, confirm: !p.confirm }))} className="absolute right-3 top-1/2 -translate-y-1/2">
                      <EyeIcon open={showPass.confirm} />
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={cargando}
                  className={`w-full py-3 rounded-lg font-semibold text-stone-900 transition-all duration-300 transform mt-2 ${cargando ? "bg-stone-400 cursor-not-allowed" : "bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5"}`}
                >
                  {cargando ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Guardando...
                    </span>
                  ) : "Restablecer Contraseña"}
                </button>
              </form>
            </>
          )}

          {/* ── ÉXITO ── */}
          {step === "exito" && (
            <div className="text-center space-y-6">
              <div className="flex justify-center">
                <div className="w-20 h-20 rounded-full bg-green-900/30 border border-green-500/40 flex items-center justify-center animate-bounce-once">
                  <svg className="w-10 h-10 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <h2 className="text-3xl font-light text-stone-100 tracking-wide">¡Contraseña Actualizada!</h2>
              <p className="text-stone-400 text-sm font-light leading-relaxed max-w-sm mx-auto">
                Tu contraseña ha sido restablecida. Ya puedes iniciar sesión con tu nueva contraseña.
              </p>
              <button
                onClick={() => navigate("/auth")}
                className="w-full py-3 rounded-lg font-semibold text-stone-900 bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 transform"
              >
                Ir a Iniciar Sesión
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

export default RestablecerContrasena;