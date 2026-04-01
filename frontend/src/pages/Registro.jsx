import React, { useState, useCallback } from 'react';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import Alert from '../components/Alert';

function Registro() {
    const [formData, setFormData] = useState({
        nombre: '', apellido: '', genero: '', nacionalidad: '',
        fecha_nacimiento: '', telefono: '', direccion: '',
        correo: '', contrasena: '', confirmarContrasena: '',
        fidelizacion: false,
    });

    const [loading, setLoading]           = useState(false);
    const [message, setMessage]           = useState('');
    const [messageType, setMessageType]   = useState('');

    const [showPassword, setShowPassword]             = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const handleChange = useCallback((e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
        if (message) setMessage('');
    }, [message]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage('');

        if (formData.contrasena !== formData.confirmarContrasena) {
            setMessage('Las contraseñas no coinciden.');
            setMessageType('error');
            return;
        }
        if (!formData.fecha_nacimiento) {
            setMessage('La fecha de nacimiento es obligatoria.');
            setMessageType('error');
            return;
        }

        setLoading(true);

        const payload = {
            nombre: formData.nombre.trim(),
            apellido: formData.apellido.trim(),
            email: formData.correo.trim(),
            genero: formData.genero,
            nacionalidad: formData.nacionalidad.trim(),
            fecha_nacimiento: formData.fecha_nacimiento,
            telefono: formData.telefono.trim(),
            direccion: formData.direccion.trim(),
            contraseña: formData.contrasena,
            tiene_fidelizacion: formData.fidelizacion,
        };

        try {
            const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.CLIENTES_REGISTRO}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('¡Registro exitoso! Ya puedes iniciar sesión.');
                setMessageType('success');
                setFormData({
                    nombre: '', apellido: '', genero: '', nacionalidad: '',
                    fecha_nacimiento: '', telefono: '', direccion: '',
                    correo: '', contrasena: '', confirmarContrasena: '',
                    fidelizacion: false,
                });
            } else {
                let errorText = 'Error en el registro. Revise los datos.';
                if (data && typeof data === 'object') {
                    errorText = Object.entries(data)
                        .map(([key, value]) => {
                            const label = key.charAt(0).toUpperCase() + key.slice(1).replace('_', ' ');
                            return `${label}: ${Array.isArray(value) ? value.join(', ') : value}`;
                        })
                        .join('\n');
                }
                setMessage(errorText);
                setMessageType('error');
            }
        } catch {
            setMessage('Error de conexión con el servidor. Por favor intente más tarde.');
            setMessageType('error');
        } finally {
            setLoading(false);
        }
    };

    const EyeIcon = ({ open }) => (
        <svg className="w-5 h-5 text-stone-300 hover:text-white transition-colors"
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
            {open ? (
                <>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 10.5a2 2 0 002.83 2.83" />
                </>
            ) : (
                <>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
                    <circle cx="12" cy="12" r="3" />
                </>
            )}
        </svg>
    );

    return (
        <div className="space-y-5 w-full">

            {/* ── Mensaje de error / éxito ── */}
            <Alert type={messageType === 'error' ? 'error' : 'success'} message={message} />

            {/* Grid de 2 columnas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="block text-xs font-light text-stone-200">Nombre</label>
                    <input type="text" name="nombre" value={formData.nombre} onChange={handleChange} required
                        className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                </div>

                <div className="space-y-1.5">
                    <label className="block text-xs font-light text-stone-200">Apellido</label>
                    <input type="text" name="apellido" value={formData.apellido} onChange={handleChange} required
                        className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                </div>

                <div className="space-y-1.5">
                    <label className="block text-xs font-light text-stone-200">Género</label>
                    <select name="genero" value={formData.genero} onChange={handleChange} required
                        className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300">
                        <option value="" className="bg-neutral-800 text-stone-300">Seleccionar</option>
                        <option value="Femenino"         className="bg-neutral-800 text-white">Femenino</option>
                        <option value="Masculino"        className="bg-neutral-800 text-white">Masculino</option>
                        <option value="Otro"             className="bg-neutral-800 text-white">Otro</option>
                        <option value="Prefiero no decir" className="bg-neutral-800 text-white">Prefiero no decir</option>
                    </select>
                </div>

                <div className="space-y-1.5">
                    <label className="block text-xs font-light text-stone-200">Nacionalidad</label>
                    <input type="text" name="nacionalidad" value={formData.nacionalidad} onChange={handleChange} required
                        className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                </div>

                <div className="space-y-1.5">
                    <label className="block text-xs font-light text-stone-200">Fecha de Nacimiento</label>
                    <input type="date" name="fecha_nacimiento" value={formData.fecha_nacimiento}
                        onChange={handleChange} max={new Date().toISOString().split('T')[0]} required
                        className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                </div>

                <div className="space-y-1.5">
                    <label className="block text-xs font-light text-stone-200">Teléfono</label>
                    <input type="tel" name="telefono" value={formData.telefono} onChange={handleChange} required
                        className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                </div>
            </div>

            <div className="space-y-1.5">
                <label className="block text-xs font-light text-stone-200">Dirección</label>
                <input type="text" name="direccion" value={formData.direccion} onChange={handleChange} required
                    className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
            </div>

            <div className="space-y-1.5">
                <label className="block text-xs font-light text-stone-200">Correo electrónico</label>
                <input type="email" name="correo" value={formData.correo} onChange={handleChange} required
                    className="w-full px-3 py-2 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5 relative">
                    <label className="block text-xs font-light text-stone-200">Contraseña</label>
                    <input type={showPassword ? 'text' : 'password'} name="contrasena"
                        value={formData.contrasena} onChange={handleChange} required
                        className="w-full px-3 py-2 pr-10 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-8">
                        <EyeIcon open={showPassword} />
                    </button>
                </div>

                <div className="space-y-1.5 relative">
                    <label className="block text-xs font-light text-stone-200">Confirmar Contraseña</label>
                    <input type={showConfirmPassword ? 'text' : 'password'} name="confirmarContrasena"
                        value={formData.confirmarContrasena} onChange={handleChange} required
                        className="w-full px-3 py-2 pr-10 bg-white/10 backdrop-blur-sm border-b-2 border-stone-500 rounded-t text-white text-sm focus:outline-none focus:border-stone-300 transition-all duration-300" />
                    <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-8">
                        <EyeIcon open={showConfirmPassword} />
                    </button>
                </div>
            </div>

            <div className="flex items-center space-x-3 p-4 bg-gradient-to-r from-stone-600/30 to-neutral-700/30 rounded-lg border border-stone-500/40 mt-6">
                <input type="checkbox" name="fidelizacion" id="fidelizacion"
                    checked={formData.fidelizacion} onChange={handleChange}
                    className="w-5 h-5 rounded bg-white/20 border-2 border-stone-400 cursor-pointer" />
                <label htmlFor="fidelizacion" className="text-sm text-stone-100 font-medium cursor-pointer">
                    ⭐ Unirme al programa de fidelización y obtener beneficios exclusivos
                </label>
            </div>

            <button type="submit" onClick={handleSubmit} disabled={loading}
                className="w-full mt-6 bg-stone-600 hover:bg-stone-500 disabled:bg-stone-700 text-white font-medium py-3 px-6 rounded-lg uppercase tracking-wider transition-all duration-300 shadow-lg hover:shadow-xl disabled:cursor-not-allowed">
                {loading ? 'REGISTRANDO...' : 'REGISTRARSE'}
            </button>
        </div>
    );
}

export default Registro;