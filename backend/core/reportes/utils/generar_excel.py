from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from django.conf import settings
import os
from datetime import datetime


class GeneradorExcel:
    """Clase para generar reportes en Excel"""

    COLOR_AZUL  = '366092'
    COLOR_VERDE = '2E7D32'
    COLOR_GRIS  = 'F5F5F5'

    def __init__(self):
        self.wb = None
        self.ws = None

    def _fmt_fecha(self, f):
        """Convierte date/datetime/string a string. Seguro contra None."""
        if f is None:
            return 'No especificado'
        if hasattr(f, 'strftime'):
            return f.strftime('%d/%m/%Y')
        return str(f)

    def _safe_float(self, v, d=0.0):
        try:
            return float(v) if v is not None else d
        except (TypeError, ValueError):
            return d

    def _safe_int(self, v, d=0):
        try:
            return int(v) if v is not None else d
        except (TypeError, ValueError):
            return d

    def _header(self, celda, color=None):
        c = color or self.COLOR_AZUL
        celda.font      = Font(bold=True, size=11, color='FFFFFF')
        celda.fill      = PatternFill(start_color=c, end_color=c, fill_type='solid')
        celda.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)

    def _fila_header(self, fila, cols, color=None):
        for col, txt in enumerate(cols, 1):
            self._header(self.ws.cell(row=fila, column=col, value=txt), color)
        return fila + 1

    def _fila_datos(self, fila, vals, shade=False):
        for col, val in enumerate(vals, 1):
            c = self.ws.cell(row=fila, column=col, value=val)
            c.alignment = Alignment(vertical='center')
            if shade:
                c.fill = PatternFill(start_color=self.COLOR_GRIS,
                                     end_color=self.COLOR_GRIS, fill_type='solid')
        return fila + 1

    def _bordes(self, fi, ff, c1, cf):
        thin   = Side(style='thin')
        borde  = Border(left=thin, right=thin, top=thin, bottom=thin)
        for row in self.ws.iter_rows(min_row=fi, max_row=ff, min_col=c1, max_col=cf):
            for cell in row:
                cell.border = borde

    def _ajustar_columnas(self, min_w=12, max_w=45):
        for col in self.ws.columns:
            max_len = 0
            letra   = get_column_letter(col[0].column)
            for cell in col:
                try:
                    v = str(cell.value) if cell.value is not None else ''
                    if len(v) > max_len:
                        max_len = len(v)
                except Exception:
                    pass
            self.ws.column_dimensions[letra].width = max(min_w, min(max_len + 3, max_w))

    def _encabezado(self, titulo, fecha_inicio, fecha_fin):
        """Escribe filas 1-3 y retorna la fila de inicio de datos (5)."""
        self.ws['A1'] = titulo
        self.ws['A1'].font      = Font(bold=True, size=14, color='1A237E')
        self.ws['A1'].alignment = Alignment(horizontal='left')
        self.ws.merge_cells('A1:F1')

        # ── FIX: usa _fmt_fecha en lugar de .strftime() directamente ──
        self.ws['A2'] = f"Período: {self._fmt_fecha(fecha_inicio)} — {self._fmt_fecha(fecha_fin)}"
        self.ws['A3'] = f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M')}"
        for c in [self.ws['A2'], self.ws['A3']]:
            c.font = Font(size=10, color='546E7A')

        return 5

    def _guardar(self, subdir, nombre):
        d = os.path.join(settings.MEDIA_ROOT, 'reportes', subdir)
        os.makedirs(d, exist_ok=True)
        ruta = os.path.join(d, nombre)
        self.wb.save(ruta)
        return os.path.join('reportes', subdir, nombre)

    # ═════════════════════════════════════════════════════════════════════════
    # PÚBLICO — RESERVACIONES
    # ═════════════════════════════════════════════════════════════════════════

    def generar_reporte_reservaciones(self, tipo, data, fecha_inicio, fecha_fin):
        self.wb = Workbook()
        self.ws = self.wb.active
        self.ws.title = "Reporte"

        fila = self._encabezado(
            f"Reservaciones — {tipo.replace('_', ' ').title()}",
            fecha_inicio, fecha_fin
        )

        {
            'reservas_diarias':       self._res_diarias,
            'reservas_mensuales':     self._res_mensuales,
            'reservas_estado':        self._res_estado,
            'reservas_habitacion':    self._res_habitacion,
            'ingresos_reservas':      self._res_ingresos,
            'ocupacion_habitaciones': self._res_ocupacion,
            'cancelaciones':          self._res_cancelaciones,
        }.get(tipo, self._generico)(data, fila)

        self._ajustar_columnas()
        ts = datetime.now().strftime('%Y%m%d_%H%M%S')
        return self._guardar('excel', f'reporte_reservaciones_{tipo}_{ts}.xlsx')

    # ═════════════════════════════════════════════════════════════════════════
    # PÚBLICO — FIDELIZACIÓN
    # ═════════════════════════════════════════════════════════════════════════

    def generar_reporte_fidelizacion(self, tipo, data, fecha_inicio, fecha_fin):
        self.wb = Workbook()
        self.ws = self.wb.active
        self.ws.title = "Reporte"

        fila = self._encabezado(
            f"Fidelización — {tipo.replace('_', ' ').title()}",
            fecha_inicio, fecha_fin
        )

        # ── FIX: cada tipo tiene su propio escritor estructurado ──
        {
            'miembros_activos':     self._fid_miembros,
            'distribucion_puntos':  self._fid_puntos,
            'distribucion_niveles': self._fid_niveles,
            'canjes_realizados':    self._fid_canjes,
            'actividad_miembros':   self._fid_actividad,
            'puntos_por_caducar':   self._fid_puntos_caducar,
            'rendimiento_programa': self._fid_rendimiento,
        }.get(tipo, self._generico)(data, fila)

        self._ajustar_columnas()
        ts = datetime.now().strftime('%Y%m%d_%H%M%S')
        return self._guardar('excel', f'reporte_fidelizacion_{tipo}_{ts}.xlsx')

    # ═════════════════════════════════════════════════════════════════════════
    # ESCRITORES — RESERVACIONES
    # ═════════════════════════════════════════════════════════════════════════

    def _res_diarias(self, data, fila):
        fila = self._fila_header(fila, ['Métrica', 'Valor'])
        fila = self._fila_datos(fila, ['Total Reservas', self._safe_int(data.get('total_reservas'))])
        fila = self._fila_datos(fila, ['Total Ingresos ($)', self._safe_float(data.get('total_ingresos'))], shade=True)
        fila += 1
        por_dia = data.get('reservas_por_dia', [])
        if por_dia:
            ini = fila
            fila = self._fila_header(fila, ['Fecha', 'Reservas', 'Ingresos ($)'])
            for i, d in enumerate(por_dia):
                fila = self._fila_datos(fila, [
                    str(d.get('fecha_entrada', 'N/A')),
                    self._safe_int(d.get('total')),
                    self._safe_float(d.get('ingresos')),
                ], shade=(i % 2 == 0))
            self._bordes(ini, fila - 1, 1, 3)

    def _res_mensuales(self, data, fila):
        fila = self._fila_header(fila, ['Métrica', 'Valor'])
        fila = self._fila_datos(fila, ['Total Reservas', self._safe_int(data.get('total_reservas'))])
        fila = self._fila_datos(fila, ['Ingresos Total ($)', self._safe_float(data.get('ingresos_total'))], shade=True)
        fila += 1
        for i, item in enumerate(data.get('por_estado', [])):
            if i == 0:
                fila = self._fila_header(fila, ['Estado', 'Cantidad'])
            fila = self._fila_datos(fila, [item.get('estado', 'N/A'), self._safe_int(item.get('count'))], shade=(i % 2 == 0))

    def _res_estado(self, data, fila):
        ini = fila
        fila = self._fila_header(fila, ['Estado', 'Cantidad', 'Ingresos ($)'])
        for i, item in enumerate(data.get('por_estado', [])):
            fila = self._fila_datos(fila, [
                item.get('estado', 'N/A'),
                self._safe_int(item.get('total')),
                self._safe_float(item.get('ingresos')),
            ], shade=(i % 2 == 0))
        if fila > ini + 1:
            self._bordes(ini, fila - 1, 1, 3)
        fila += 1
        self.ws.cell(row=fila, column=1, value='TOTAL').font = Font(bold=True)
        self.ws.cell(row=fila, column=2, value=self._safe_int(data.get('total_reservas'))).font = Font(bold=True)

    def _res_habitacion(self, data, fila):
        fila = self._fila_header(fila, ['Habitación', 'Categoría', 'Reservas', 'Ingresos ($)'])
        for i, item in enumerate(data.get('por_habitacion', [])):
            fila = self._fila_datos(fila, [
                str(item.get('habitacion__numero', 'N/A')),
                str(item.get('habitacion__categoria__nombre', 'N/A')),
                self._safe_int(item.get('total_reservas')),
                self._safe_float(item.get('ingresos')),
            ], shade=(i % 2 == 0))

    def _res_ingresos(self, data, fila):
        stats = data.get('estadisticas', {})
        fila = self._fila_header(fila, ['Concepto', 'Valor'])
        for i, (k, v) in enumerate([
            ('Total Ingresos ($)',       self._safe_float(stats.get('total_ingresos'))),
            ('Promedio por Reserva ($)', self._safe_float(stats.get('promedio_reserva'))),
            ('Total Reservas',           self._safe_int(stats.get('total_reservas'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))
        fila += 1
        for i, item in enumerate(data.get('por_mes', [])):
            if i == 0:
                fila = self._fila_header(fila, ['Mes', 'Cantidad', 'Ingresos ($)'])
            fila = self._fila_datos(fila, [
                str(item.get('mes', 'N/A')),
                self._safe_int(item.get('cantidad')),
                self._safe_float(item.get('ingresos')),
            ], shade=(i % 2 == 0))

    def _res_ocupacion(self, data, fila):
        fila = self._fila_header(fila, ['Métrica', 'Valor'])
        for i, (k, v) in enumerate([
            ('Total Habitaciones',     self._safe_int(data.get('total_habitaciones'))),
            ('Reservas en Período',    self._safe_int(data.get('reservas_periodo'))),
            ('Días del Período',       self._safe_int(data.get('dias_periodo'))),
            ('Tasa de Ocupación (%)',  self._safe_float(data.get('tasa_ocupacion'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))

    def _res_cancelaciones(self, data, fila):
        fila = self._fila_header(fila, ['Métrica', 'Valor'])
        for i, (k, v) in enumerate([
            ('Total Canceladas',        self._safe_int(data.get('total_canceladas'))),
            ('Total Reservas',          self._safe_int(data.get('total_reservas'))),
            ('Tasa de Cancelación (%)', self._safe_float(data.get('tasa_cancelacion'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))

    # ═════════════════════════════════════════════════════════════════════════
    # ESCRITORES — FIDELIZACIÓN
    # ═════════════════════════════════════════════════════════════════════════

    def _fid_miembros(self, data, fila):
        C = self.COLOR_VERDE
        fila = self._fila_header(fila, ['Métrica', 'Valor'], color=C)
        fila = self._fila_datos(fila, ['Total Miembros', self._safe_int(data.get('total_miembros'))])
        fila = self._fila_datos(fila, ['Puntos Totales en Circulación', self._safe_float(data.get('puntos_totales'))], shade=True)
        fila += 1
        por_nivel = data.get('por_nivel', [])
        if por_nivel:
            fila = self._fila_header(fila, ['Nivel', 'Cantidad'], color=C)
            for i, item in enumerate(por_nivel):
                fila = self._fila_datos(fila, [item.get('nivel', 'N/A'), self._safe_int(item.get('count'))], shade=(i % 2 == 0))

    def _fid_puntos(self, data, fila):
        C = self.COLOR_VERDE
        stats = data.get('estadisticas', {})
        fila = self._fila_header(fila, ['Métrica', 'Valor'], color=C)
        for i, (k, v) in enumerate([
            ('Total Tarjetas Activas', self._safe_int(data.get('total_tarjetas'))),
            ('Puntos Totales',  self._safe_float(stats.get('total'))),
            ('Promedio',        self._safe_float(stats.get('promedio'))),
            ('Máximo',          self._safe_float(stats.get('maximo'))),
            ('Mínimo',          self._safe_float(stats.get('minimo'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))

    def _fid_niveles(self, data, fila):
        C = self.COLOR_VERDE
        fila = self._fila_header(fila, ['Nivel', 'Cantidad', 'Pts Promedio', 'Pts Total'], color=C)
        for i, item in enumerate(data.get('por_nivel', [])):
            fila = self._fila_datos(fila, [
                item.get('nivel', 'N/A'),
                self._safe_int(item.get('cantidad')),
                round(self._safe_float(item.get('puntos_promedio')), 2),
                round(self._safe_float(item.get('puntos_total')), 2),
            ], shade=(i % 2 == 0))

    def _fid_canjes(self, data, fila):
        C = self.COLOR_VERDE
        fila = self._fila_header(fila, ['Métrica', 'Valor'], color=C)
        for i, (k, v) in enumerate([
            ('Total Canjes',     self._safe_int(data.get('total_canjes'))),
            ('Puntos Canjeados', self._safe_float(data.get('puntos_canjeados'))),
            ('Valor Total ($)',  self._safe_float(data.get('valor_total'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))
        fila += 1
        por_tipo = data.get('por_tipo', [])
        if por_tipo:
            fila = self._fila_header(fila, ['Tipo de Canje', 'Cantidad'], color=C)
            for i, item in enumerate(por_tipo):
                fila = self._fila_datos(fila, [item.get('tipo', 'N/A'), self._safe_int(item.get('count'))], shade=(i % 2 == 0))

    def _fid_actividad(self, data, fila):
        C = self.COLOR_VERDE
        fila = self._fila_header(fila, ['Métrica', 'Valor'], color=C)
        for i, (k, v) in enumerate([
            ('Total Acumulaciones', self._safe_int(data.get('total_acumulaciones'))),
            ('Puntos Generados',    self._safe_float(data.get('puntos_generados'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))

    def _fid_puntos_caducar(self, data, fila):
        C = self.COLOR_VERDE
        fila = self._fila_header(fila, ['Métrica', 'Valor'], color=C)
        for i, (k, v) in enumerate([
            ('Puntos por Caducar (30 días)', self._safe_float(data.get('total_puntos'))),
            ('Total Registros',              self._safe_int(data.get('total_registros'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))

    def _fid_rendimiento(self, data, fila):
        C = self.COLOR_VERDE
        fila = self._fila_header(fila, ['Métrica', 'Valor'], color=C)
        for i, (k, v) in enumerate([
            ('Tarjetas Activas',   self._safe_int(data.get('tarjetas_activas'))),
            ('Puntos Emitidos',    self._safe_float(data.get('puntos_emitidos'))),
            ('Puntos Canjeados',   self._safe_float(data.get('puntos_canjeados'))),
            ('Ratio de Canje (%)', self._safe_float(data.get('ratio_canje'))),
        ]):
            fila = self._fila_datos(fila, [k, v], shade=(i % 2 == 0))

    # ═════════════════════════════════════════════════════════════════════════
    # FALLBACK GENÉRICO
    # ═════════════════════════════════════════════════════════════════════════

    def _generico(self, data, fila):
        fila = self._fila_header(fila, ['Campo', 'Valor'])
        for i, (key, val) in enumerate(data.items()):
            if not isinstance(val, (list, dict)):
                fila = self._fila_datos(fila, [str(key), str(val)], shade=(i % 2 == 0))