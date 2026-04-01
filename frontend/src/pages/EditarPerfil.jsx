import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';
import { authenticatedFetch } from '../utils/authUtils';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import Header from '../components/Header';
import Alert from '../components/Alert';
import { 
  IoPersonCircle, 
  IoMail, 
  IoCall, 
  IoLocation, 
  IoGlobe,
  IoCalendar,
  IoCheckmarkCircle,
  IoAlertCircle,
  IoTimeOutline
} from 'react-icons/io5';

function EditarPerfil() {
  const navigate = useNavigate();
  const { actualizarFidelizacion, actualizarUsuario } = useAuth();
  const [clienteId, setClienteId]                       = useState(null);
  const [cargando, setCargando]                         = useState(true);
  const [guardando, setGuardando]                       = useState(false);
  const [mostrarModalCancelar, setMostrarModalCancelar] = useState(false);
  const [procesandoCancelacion, setProcesandoCancelacion] = useState(false);

  // ── Alertas ───────────────────────────────────────────────────────────────
  // alerta principal de la página (errores de red, éxito de guardado, etc.)
  const [alerta, setAlerta] = useState({ tipo: '', mensaje: '' });
  // alerta de validación de formulario (aparece cerca de los botones Guardar)
  const [alertaForm, setAlertaForm] = useState({ tipo: '', mensaje: '' });
  // alerta dentro del modal de cancelación
  const [alertaModal, setAlertaModal] = useState({ tipo: '', mensaje: '' });

  const mostrarAlerta     = useCallback((tipo, mensaje) => {
    setAlerta({ tipo, mensaje });
    if (tipo === 'success') setTimeout(() => setAlerta({ tipo: '', mensaje: '' }), 5000);
  }, []);

  const mostrarAlertaForm = useCallback((tipo, mensaje) => {
    setAlertaForm({ tipo, mensaje });
    if (tipo === 'success') setTimeout(() => setAlertaForm({ tipo: '', mensaje: '' }), 5000);
  }, []);

  const mostrarAlertaModal = useCallback((tipo, mensaje) => {
    setAlertaModal({ tipo, mensaje });
  }, []);

  // ── Estado del formulario ─────────────────────────────────────────────────
  const [formData, setFormData] = useState({
    nombre: '', apellido: '', email: '', genero: 'Masculino',
    nacionalidad: '', fecha_nacimiento: '', telefono: '',
    direccion: '', tiene_fidelizacion: false
  });

  const [datosOriginales, setDatosOriginales]   = useState({});
  const [tarjetaInfo, setTarjetaInfo]           = useState(null);
  const [fechaCancelacion, setFechaCancelacion] = useState(null);
  const [puedeReactivar, setPuedeReactivar]     = useState(false);
  const [diasRestantes, setDiasRestantes]       = useState(0);
  const [edadCalculada, setEdadCalculada]       = useState(null);

  // ── Obtener clienteId del token ───────────────────────────────────────────
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      mostrarAlerta('warning', 'Debes iniciar sesión para acceder a tu perfil.');
      navigate('/auth');
      return;
    }
    try {
      const decoded = jwtDecode(token);
      const id = decoded.cliente_id;
      if (!id) {
        mostrarAlerta('error', 'No se encontró información del cliente.');
        navigate('/auth');
        return;
      }
      setClienteId(id);
    } catch {
      mostrarAlerta('error', 'Sesión inválida. Por favor inicia sesión nuevamente.');
      navigate('/auth');
    }
  }, [navigate, mostrarAlerta]);

  // ── Cargar datos del cliente ──────────────────────────────────────────────
  const cargarDatosCliente = useCallback(async () => {
    if (!clienteId) return;
    setCargando(true);
    setAlerta({ tipo: '', mensaje: '' });

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.CLIENTES}${clienteId}/`
      );

      if (!response.ok) {
        if (response.status === 401) {
          mostrarAlerta('error', 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.');
          localStorage.removeItem('access_token');
          navigate('/auth');
          return;
        }
        throw new Error(`Error ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      let generoNormalizado = data.genero || 'Masculino';
      if (!['Masculino', 'Femenino', 'Otro', 'Prefiero no decir'].includes(generoNormalizado)) {
        generoNormalizado = 'Masculino';
      }

      setFormData({
        nombre: data.nombre || '', apellido: data.apellido || '',
        email: data.email || '', genero: generoNormalizado,
        nacionalidad: data.nacionalidad || '',
        fecha_nacimiento: data.fecha_nacimiento || '',
        telefono: data.telefono || '', direccion: data.direccion || '',
        tiene_fidelizacion: data.tiene_fidelizacion || false
      });

      if (data.fecha_nacimiento) {
        const hoy = new Date();
        const fechaNac = new Date(data.fecha_nacimiento);
        let edad = hoy.getFullYear() - fechaNac.getFullYear();
        const mes = hoy.getMonth() - fechaNac.getMonth();
        if (mes < 0 || (mes === 0 && hoy.getDate() < fechaNac.getDate())) edad--;
        setEdadCalculada(edad);
      }

      setDatosOriginales(data);

      if (data.cancela_fidelizacion) {
        setFechaCancelacion(data.cancela_fidelizacion);
        const fechaReactivacion = new Date(data.cancela_fidelizacion);
        fechaReactivacion.setMonth(fechaReactivacion.getMonth() + 1);
        const diasFaltantes = Math.ceil((fechaReactivacion - new Date()) / (1000 * 60 * 60 * 24));
        setPuedeReactivar(diasFaltantes <= 0);
        setDiasRestantes(Math.max(0, diasFaltantes));
      } else {
        setPuedeReactivar(true);
        setDiasRestantes(0);
      }

      if (data.tiene_fidelizacion) {
        try {
          const tarjetaResponse = await authenticatedFetch(
            `${API_BASE_URL}${API_ENDPOINTS.TARJETAS_FIDELIDAD_ME}`
          );
          if (tarjetaResponse.ok) setTarjetaInfo(await tarjetaResponse.json());
        } catch (e) {
          console.error('Error al cargar tarjeta:', e);
        }
      }

    } catch (error) {
      console.error('Error al cargar datos del cliente:', error);
      mostrarAlerta('error', 'Error al cargar los datos del perfil. Por favor intenta nuevamente.');
    } finally {
      setCargando(false);
    }
  }, [clienteId, navigate, mostrarAlerta]);

  useEffect(() => { if (clienteId) cargarDatosCliente(); }, [clienteId, cargarDatosCliente]);

  // ── Handlers de formulario ────────────────────────────────────────────────
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === 'fecha_nacimiento' && value) {
      const hoy = new Date();
      const fechaNac = new Date(value);
      let edad = hoy.getFullYear() - fechaNac.getFullYear();
      const mes = hoy.getMonth() - fechaNac.getMonth();
      if (mes < 0 || (mes === 0 && hoy.getDate() < fechaNac.getDate())) edad--;
      setEdadCalculada(edad);
    }
  };

  const handleGuardarCambios = async () => {
    // ── Validaciones ──────────────────────────────────────────────────────
    if (!formData.nombre.trim() || !formData.apellido.trim()) {
      mostrarAlertaForm('error', 'El nombre y apellido son obligatorios.');
      return;
    }
    if (!formData.fecha_nacimiento) {
      mostrarAlertaForm('error', 'La fecha de nacimiento es obligatoria.');
      return;
    }
    if (new Date(formData.fecha_nacimiento) > new Date()) {
      mostrarAlertaForm('error', 'La fecha de nacimiento no puede ser futura.');
      return;
    }

    setGuardando(true);
    setAlertaForm({ tipo: '', mensaje: '' });

    try {
      const datosActualizar = {
        nombre:           formData.nombre.trim(),
        apellido:         formData.apellido.trim(),
        genero:           formData.genero,
        nacionalidad:     formData.nacionalidad.trim() || '',
        fecha_nacimiento: formData.fecha_nacimiento,
        telefono:         formData.telefono.trim() || '',
        direccion:        formData.direccion.trim() || ''
      };

      const response = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.CLIENTES}${clienteId}/`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datosActualizar)
        }
      );

      if (!response.ok) {
        let errorMsg = 'Error al actualizar';
        try {
          const errorData = await response.json();
          if (errorData.fecha_nacimiento)  errorMsg = `Error en fecha de nacimiento: ${errorData.fecha_nacimiento}`;
          else if (errorData.detail)       errorMsg = errorData.detail;
          else if (errorData.nacionalidad) errorMsg = `Error en nacionalidad: ${errorData.nacionalidad}`;
          else                             errorMsg = JSON.stringify(errorData);
        } catch { errorMsg = `Error ${response.status}: ${response.statusText}`; }
        throw new Error(errorMsg);
      }

      const datosActualizados = await response.json();

      // ✅ ACTUALIZAR EL CONTEXTO DE AUTENTICACIÓN
      actualizarUsuario({
        nombre: datosActualizados.nombre,
        apellido: datosActualizados.apellido,
        email: datosActualizados.email,
        tiene_fidelizacion: datosActualizados.tiene_fidelizacion
      });

      mostrarAlertaForm('success', 'Perfil actualizado correctamente.');
      await cargarDatosCliente();

    } catch (error) {
      console.error('Error al guardar cambios:', error);
      mostrarAlertaForm('error', `Error al guardar los cambios: ${error.message}`);
    } finally {
      setGuardando(false);
    }
  };

  const handleCancelarFidelizacion = async () => {
    setProcesandoCancelacion(true);
    setAlertaModal({ tipo: '', mensaje: '' });

    try {
      if (tarjetaInfo) {
        const tarjetaResponse = await authenticatedFetch(
          `${API_BASE_URL}${API_ENDPOINTS.TARJETAS_FIDELIDAD}${tarjetaInfo.id}/`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: 'Desactivada', fecha_desactivacion: new Date().toISOString().split('T')[0] })
          }
        );
        if (!tarjetaResponse.ok) throw new Error('Error al desactivar tarjeta.');
      }

      const clienteResponse = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.CLIENTES}${clienteId}/`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tiene_fidelizacion: false,
            cancela_fidelizacion: new Date().toISOString().split('T')[0]
          })
        }
      );
      if (!clienteResponse.ok) throw new Error('Error al actualizar cliente.');

      actualizarFidelizacion(false);
      setMostrarModalCancelar(false);
      mostrarAlerta('warning', 'Tu membresía ha sido cancelada. Podrás reactivarla en 1 mes.');
      await cargarDatosCliente();

    } catch (error) {
      console.error('Error al cancelar fidelización:', error);
      mostrarAlertaModal('error', 'Error al cancelar la membresía. Por favor intenta nuevamente.');
    } finally {
      setProcesandoCancelacion(false);
    }
  };

  const handleReactivarFidelizacion = async () => {
    if (!puedeReactivar) {
      mostrarAlerta('warning', `Debes esperar ${diasRestantes} día${diasRestantes !== 1 ? 's' : ''} más para reactivar tu membresía.`);
      return;
    }
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.CLIENTES_ACTIVAR_FIDELIZACION}`,
        { method: 'POST' }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Error al activar fidelización.');
      }
      const data = await response.json();
      actualizarFidelizacion(true);
      mostrarAlerta('success', `¡Bienvenido de nuevo! Has reactivado tu membresía${data.puntos_bienvenida ? ` con ${data.puntos_bienvenida} puntos de bienvenida` : ''}.`);
      await cargarDatosCliente();
    } catch (error) {
      console.error('Error al reactivar:', error);
      mostrarAlerta('error', `Error al reactivar la membresía: ${error.message}`);
    }
  };

  const handleActivarFidelizacion = async () => {
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${API_ENDPOINTS.CLIENTES_ACTIVAR_FIDELIZACION}`,
        { method: 'POST' }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Error al activar fidelización.');
      }
      const data = await response.json();
      actualizarFidelizacion(true);
      mostrarAlerta('success', `¡Bienvenido al programa! Has recibido ${data.puntos_bienvenida || 0} puntos de bienvenida.`);
      await cargarDatosCliente();
    } catch (error) {
      console.error('Error al activar:', error);
      mostrarAlerta('error', `Error al activar la membresía: ${error.message}`);
    }
  };

  const handleDeshacerCambios = () => {
    let generoNormalizado = datosOriginales.genero || 'Masculino';
    if (!['Masculino', 'Femenino', 'Otro', 'Prefiero no decir'].includes(generoNormalizado)) {
      generoNormalizado = 'Masculino';
    }
    setFormData({
      nombre: datosOriginales.nombre || '', apellido: datosOriginales.apellido || '',
      email: datosOriginales.email || '', genero: generoNormalizado,
      nacionalidad: datosOriginales.nacionalidad || '',
      fecha_nacimiento: datosOriginales.fecha_nacimiento || '',
      telefono: datosOriginales.telefono || '', direccion: datosOriginales.direccion || '',
      tiene_fidelizacion: datosOriginales.tiene_fidelizacion || false
    });
    setAlertaForm({ tipo: '', mensaje: '' });
  };

  // ── Loading ───────────────────────────────────────────────────────────────
  if (cargando) {
    return (
      <>
        <Header />
        <div className="min-h-screen bg-white flex items-center justify-center pt-20">
          <div className="animate-pulse flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
            <p className="text-sm font-serif italic text-slate-500">Cargando tu perfil...</p>
          </div>
        </div>
      </>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <Header />
      <div className="min-h-screen bg-[#FDFDFD] pt-28 pb-20 px-6 lg:px-20">
        <div className="max-w-4xl mx-auto">

          <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-10">
            <div className="space-y-2">
              <h1 className="text-4xl lg:text-5xl text-slate-900 font-serif italic tracking-tight">Mi Perfil</h1>
              <p className="text-sm tracking-[0.2em] uppercase text-slate-400">Gestiona tu información personal</p>
            </div>
            <button
              onClick={() => navigate('/')}
              className="text-xs tracking-widest uppercase py-4 px-10 border border-slate-300 text-slate-600 hover:border-slate-900 hover:text-slate-900 transition-all duration-500 rounded-full"
            >
              Volver al Inicio
            </button>
          </div>

          {/* ── Alerta global de la página ── */}
          {alerta.mensaje && (
            <Alert
              type={alerta.tipo}
              message={alerta.mensaje}
              dismissible
              onDismiss={() => setAlerta({ tipo: '', mensaje: '' })}
              className="mb-8"
            />
          )}

          {/* ── Tarjeta: membresía ACTIVA ── */}
          {formData.tiene_fidelizacion && tarjetaInfo && (
            <div className="bg-gradient-to-br from-slate-900 to-slate-700 rounded-[2rem] p-8 mb-8 text-white">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <IoCheckmarkCircle className="text-3xl text-emerald-400" />
                  <div>
                    <h3 className="font-serif italic text-xl">Miembro Fidelizado</h3>
                    <p className="text-xs text-slate-300 tracking-wider uppercase">Nivel {tarjetaInfo.nivel}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-light">
                    {parseFloat(tarjetaInfo.saldo_puntos).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </p>
                  <p className="text-[10px] tracking-widest uppercase text-slate-400">Puntos</p>
                </div>
              </div>
              <button
                onClick={() => setMostrarModalCancelar(true)}
                className="w-full text-xs tracking-widest uppercase py-3 border border-red-400/30 text-red-300 hover:bg-red-500/10 transition-all rounded-full"
              >
                Cancelar Membresía
              </button>
            </div>
          )}

          {/* ── Tarjeta: membresía CANCELADA ── */}
          {!formData.tiene_fidelizacion && fechaCancelacion && (
            <div className="bg-amber-50 border-2 border-amber-200 rounded-[2rem] p-8 mb-8">
              <div className="flex items-start gap-4 mb-6">
                <IoTimeOutline className="text-3xl text-amber-600 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-serif italic text-xl text-slate-900 mb-2">Membresía Cancelada</h3>
                  <p className="text-sm text-slate-600 mb-4">
                    Cancelaste tu membresía el {new Date(fechaCancelacion).toLocaleDateString('es-ES')}
                  </p>
                  {!puedeReactivar && (
                    <div className="bg-white rounded-xl p-4 mb-4">
                      <p className="text-xs text-slate-500 mb-2">Podrás reactivar tu membresía en:</p>
                      <p className="text-2xl font-light text-amber-600">
                        {diasRestantes} {diasRestantes === 1 ? 'día' : 'días'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <button
                onClick={handleReactivarFidelizacion}
                disabled={!puedeReactivar}
                className="w-full text-xs tracking-widest uppercase py-3 bg-slate-900 text-white rounded-full hover:bg-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {puedeReactivar ? '✨ Reactivar Membresía' : `⏳ Disponible en ${diasRestantes} días`}
              </button>
            </div>
          )}

          {/* ── Tarjeta: SIN membresía ni cancelación ── */}
          {!formData.tiene_fidelizacion && !fechaCancelacion && (
            <div className="bg-gradient-to-br from-blue-50 to-slate-50 border-2 border-blue-200 rounded-[2rem] p-8 mb-8">
              <div className="flex items-start gap-4 mb-6">
                <IoCheckmarkCircle className="text-3xl text-blue-600 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-serif italic text-xl text-slate-900 mb-2">¡Únete al Programa de Fidelización!</h3>
                  <p className="text-sm text-slate-600 mb-4">
                    Acumula puntos en cada reserva y disfruta de beneficios exclusivos.
                  </p>
                  <ul className="text-xs text-slate-600 space-y-2 mb-4">
                    {['Puntos de bienvenida al inscribirte', 'Gana puntos en cada reserva', 'Descuentos automáticos según tu nivel', 'Canjea puntos por noches gratis'].map(item => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="text-blue-600 mt-0.5">✓</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                onClick={handleActivarFidelizacion}
                className="w-full text-xs tracking-widest uppercase py-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 transition-all"
              >
                ✨ Activar Membresía Gratis
              </button>
            </div>
          )}

          {/* ── Formulario ── */}
          <div className="bg-white border border-slate-100 rounded-[2rem] p-8 space-y-8">

            <div className="space-y-6">
              <h2 className="text-xl font-serif italic text-slate-800 pb-4 border-b border-slate-100">Información Personal</h2>

              <div className="grid md:grid-cols-2 gap-6">
                <InputField label="Nombre"   name="nombre"   value={formData.nombre}   onChange={handleInputChange} icon={<IoPersonCircle />} required />
                <InputField label="Apellido" name="apellido" value={formData.apellido} onChange={handleInputChange} icon={<IoPersonCircle />} required />
              </div>

              <InputField
                label="Correo Electrónico" name="email" value={formData.email}
                onChange={handleInputChange} icon={<IoMail />}
                disabled helper="El correo no puede ser modificado"
              />

              <div className="grid md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] tracking-widest uppercase text-slate-400">Género</label>
                  <select name="genero" value={formData.genero} onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:border-slate-400 transition-all">
                    <option value="Masculino">Masculino</option>
                    <option value="Femenino">Femenino</option>
                    <option value="Otro">Otro</option>
                    <option value="Prefiero no decir">Prefiero no decir</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] tracking-widest uppercase text-slate-400">
                    Fecha de Nacimiento <span className="text-red-400">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-lg"><IoCalendar /></div>
                    <input type="date" name="fecha_nacimiento" value={formData.fecha_nacimiento}
                      onChange={handleInputChange}
                      className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:border-slate-400 transition-all" />
                  </div>
                  {edadCalculada !== null && (
                    <p className="text-[10px] text-slate-500 italic">Edad: {edadCalculada} años</p>
                  )}
                </div>

                <InputField label="Nacionalidad" name="nacionalidad" value={formData.nacionalidad} onChange={handleInputChange} icon={<IoGlobe />} />
              </div>
            </div>

            <div className="space-y-6">
              <h2 className="text-xl font-serif italic text-slate-800 pb-4 border-b border-slate-100">Información de Contacto</h2>
              <InputField label="Teléfono"  name="telefono"  value={formData.telefono}  onChange={handleInputChange} icon={<IoCall />} />
              <InputField label="Dirección" name="direccion" value={formData.direccion} onChange={handleInputChange} icon={<IoLocation />} />
            </div>

            {/* ── Alerta de validación / éxito al guardar ── */}
            {alertaForm.mensaje && (
              <Alert
                type={alertaForm.tipo}
                message={alertaForm.mensaje}
                dismissible
                onDismiss={() => setAlertaForm({ tipo: '', mensaje: '' })}
              />
            )}

            <div className="flex gap-4 pt-2">
              <button
                onClick={handleGuardarCambios}
                disabled={guardando}
                className="flex-1 text-xs tracking-widest uppercase bg-slate-900 text-white px-6 py-4 rounded-full hover:bg-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {guardando ? 'Guardando...' : 'Guardar Cambios'}
              </button>
              <button
                onClick={handleDeshacerCambios}
                disabled={guardando}
                className="flex-1 text-xs tracking-widest uppercase border border-slate-200 text-slate-600 px-6 py-4 rounded-full hover:border-slate-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Deshacer Cambios
              </button>
            </div>
          </div>
        </div>

        {/* ── Modal cancelar membresía ── */}
        {mostrarModalCancelar && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="bg-white rounded-[2rem] max-w-md w-full p-8">
              <div className="flex flex-col items-center text-center gap-4">
                <IoAlertCircle className="text-6xl text-amber-500" />
                <h3 className="text-2xl font-serif italic text-slate-900">Cancelar Membresía</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Al cancelar tu membresía de fidelización:
                </p>
                <ul className="text-xs text-slate-500 space-y-2 text-left w-full bg-slate-50 rounded-xl p-4">
                  <li>• Perderás todos tus puntos acumulados</li>
                  <li>• Tu nivel de membresía será eliminado</li>
                  <li>• Podrás seguir haciendo reservas normalmente</li>
                  <li>• No podrás volver a inscribirte hasta dentro de 1 mes</li>
                  <li>• Esta acción registrará la fecha de cancelación</li>
                </ul>
                <p className="text-sm font-medium text-slate-900">¿Estás seguro de que deseas continuar?</p>
              </div>

              {/* ── Alerta dentro del modal ── */}
              {alertaModal.mensaje && (
                <Alert
                  type={alertaModal.tipo}
                  message={alertaModal.mensaje}
                  dismissible
                  onDismiss={() => setAlertaModal({ tipo: '', mensaje: '' })}
                  className="mt-6"
                />
              )}

              <div className="flex gap-3 mt-8">
                <button
                  onClick={() => { setMostrarModalCancelar(false); setAlertaModal({ tipo: '', mensaje: '' }); }}
                  disabled={procesandoCancelacion}
                  className="flex-1 text-xs tracking-widest uppercase border border-slate-200 text-slate-600 px-6 py-3 rounded-full hover:border-slate-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Mantener Membresía
                </button>
                <button
                  onClick={handleCancelarFidelizacion}
                  disabled={procesandoCancelacion}
                  className="flex-1 text-xs tracking-widest uppercase bg-red-500 text-white px-6 py-3 rounded-full hover:bg-red-600 transition-all disabled:opacity-50"
                >
                  {procesandoCancelacion ? 'Procesando...' : 'Sí, Cancelar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// ── Sub-componente InputField ─────────────────────────────────────────────────
const InputField = ({ label, name, value, onChange, icon, type = "text", disabled = false, required = false, helper = null }) => (
  <div className="space-y-2">
    <label className="text-[10px] tracking-widest uppercase text-slate-400">
      {label} {required && <span className="text-red-400">*</span>}
    </label>
    <div className="relative">
      {icon && (
        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-lg">{icon}</div>
      )}
      <input
        type={type} name={name} value={value} onChange={onChange} disabled={disabled}
        className={`w-full ${icon ? 'pl-12' : 'pl-4'} pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:border-slate-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
      />
    </div>
    {helper && <p className="text-[10px] text-slate-400 italic">{helper}</p>}
  </div>
);

export default EditarPerfil;