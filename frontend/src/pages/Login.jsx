import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../components/Notificaciones/NotificationProvider';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import Alert from '../components/Alert';

function Login({ onEmailNoVerificado }) {
    const navigate = useNavigate();
    const { iniciarSesion } = useAuth();
    const { verificarAhora } = useNotifications();

    const [formData, setFormData] = useState({ email: '', password: '' });
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(false);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setCargando(true);

        try {
            const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.LOGIN}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            const data = await response.json();

            if (response.ok) {
                iniciarSesion(data.access, data.user);
                localStorage.removeItem('notificaciones_vistas');
                setTimeout(() => verificarAhora(), 500);
                navigate('/');
            } else {
                if (data.email_no_verificado) {
                    onEmailNoVerificado?.(formData.email);
                    setError('');
                } else {
                    setError(data.detail || data.non_field_errors?.[0] || 'Credenciales inválidas.');
                }
            }
        } catch {
            setError('Error de conexión. Verifica tu red.');
        } finally {
            setCargando(false);
        }
    };

    return (
        <div className="relative">

            {/* ── Botón volver — esquina superior izquierda, fuera del form ── */}
            <button
                type="button"
                onClick={() => navigate('/')}
                className="absolute -top-12 -left-1 flex items-center gap-2 text-stone-400
                           hover:text-white text-xs font-medium tracking-widest uppercase
                           transition-all duration-300 group"
            >
                <span className="flex items-center justify-center w-7 h-7 rounded-full
                                 border border-stone-500 group-hover:border-stone-300
                                 group-hover:bg-stone-700/50 transition-all duration-300">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform duration-300"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                </span>
                <span className="group-hover:underline underline-offset-4">Inicio</span>
            </button>

            <form onSubmit={handleSubmit} className="space-y-6">

                {/* ── Error de credenciales ── */}
                <Alert type="error" message={error} />

                <div>
                    <label className="block text-stone-200 text-sm font-semibold mb-2">
                        Correo Electrónico
                    </label>
                    <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        disabled={cargando}
                        placeholder="tu@email.com"
                        className="w-full px-4 py-3 bg-stone-600/50 border border-stone-500 rounded-lg
                                 text-white placeholder-stone-400 focus:outline-none focus:ring-2
                                 focus:ring-stone-400 focus:border-transparent transition-all duration-300"
                    />
                </div>

                <div>
                    <label className="block text-stone-200 text-sm font-semibold mb-2">
                        Contraseña
                    </label>
                    <input
                        type="password"
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        required
                        disabled={cargando}
                        placeholder="••••••••"
                        className="w-full px-4 py-3 bg-stone-600/50 border border-stone-500 rounded-lg
                                 text-white placeholder-stone-400 focus:outline-none focus:ring-2
                                 focus:ring-stone-400 focus:border-transparent transition-all duration-300"
                    />
                </div>

                <div className="flex items-center justify-between text-sm">
                    <label className="flex items-center text-stone-300 cursor-pointer group">
                        <input
                            type="checkbox"
                            className="mr-2 w-4 h-4 rounded border-stone-500 bg-stone-600
                                     text-stone-400 focus:ring-2 focus:ring-stone-400 transition-all duration-300"
                        />
                        <span className="group-hover:text-white transition-colors duration-300">
                            Recordarme
                        </span>
                    </label>
                    <button
                        type="button"
                        onClick={() => navigate('/recuperar-contrasena')}
                        className="text-stone-300 hover:text-white font-medium transition-all duration-300
                                 hover:underline underline-offset-4"
                    >
                        ¿Olvidaste tu contraseña?
                    </button>
                </div>

                <button
                    type="submit"
                    disabled={cargando}
                    className={`w-full py-3 rounded-lg font-semibold text-stone-900
                              transition-all duration-300 transform
                              ${cargando
                                ? 'bg-stone-400 cursor-not-allowed'
                                : 'bg-stone-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5'
                              }`}
                >
                    {cargando ? (
                        <span className="flex items-center justify-center gap-2">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10"
                                    stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            Iniciando sesión...
                        </span>
                    ) : 'Iniciar Sesión'}
                </button>
            </form>
        </div>
    );
}

export default Login;