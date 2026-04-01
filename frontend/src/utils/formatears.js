export const formatearFecha = (fecha) => {
    if (!fecha) return '-';
    const date = new Date(fecha);
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };
  
  export const formatearFechaCorta = (fecha) => {
    if (!fecha) return '-';
    const date = new Date(fecha);
    return date.toLocaleDateString('es-ES');
  };
  
  export const formatearFechaHora = (fecha) => {
    if (!fecha) return '-';
    const date = new Date(fecha);
    return date.toLocaleString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };
  
  export const obtenerNombreTipo = (tipo) => {
    const tipos = {
      'reservas_diarias': 'Reservas Diarias',
      'reservas_mensuales': 'Reservas Mensuales',
      'reservas_estado': 'Reservas por Estado',
      'reservas_habitacion': 'Reservas por Habitación',
      'ingresos_reservas': 'Ingresos por Reservas',
      'ocupacion_habitaciones': 'Ocupación de Habitaciones',
      'cancelaciones': 'Análisis de Cancelaciones',
      'miembros_activos': 'Miembros Activos',
      'distribucion_puntos': 'Distribución de Puntos',
      'distribucion_niveles': 'Distribución por Niveles',
      'canjes_realizados': 'Canjes Realizados',
      'actividad_miembros': 'Actividad de Miembros',
      'puntos_por_caducar': 'Puntos Próximos a Caducar',
      'rendimiento_programa': 'Rendimiento del Programa',
      'ingresos_totales': 'Ingresos Totales',
      'pagos_pendientes': 'Pagos Pendientes',
      'metodos_pago': 'Análisis de Métodos de Pago'
    };
    return tipos[tipo] || tipo;
  };
  
  export const obtenerIconoFormato = (formato) => {
    const iconos = {
      'pdf': '📄',
      'excel': '📊',
      'json': '💾'
    };
    return iconos[formato] || '📁';
  };
  
  export const obtenerColorEstado = (estado) => {
    const colores = {
      'Generado': 'bg-green-100 text-green-800',
      'En Proceso': 'bg-yellow-100 text-yellow-800',
      'Error': 'bg-red-100 text-red-800'
    };
    return colores[estado] || 'bg-gray-100 text-gray-800';
  };