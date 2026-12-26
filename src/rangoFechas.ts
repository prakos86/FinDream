import { fechaCorta, fechaLegible, leerFechaLocal, localeFechas } from './fechas';
import { fechaLocalISO } from './recurrentes';

export type IdiomaApp = 'ES' | 'EN';

/** Estado interno del selector: el primer clic fija el inicio; el segundo, el fin. */
export type EstadoSeleccionRango = {
  inicio: string;
  fin: string;
  esperandoFin: boolean;
};

const ISO_DIA = /^\d{4}-\d{2}-\d{2}$/;

export const esFechaISO = (f: string): boolean => ISO_DIA.test(f);

/** Compara YYYY-MM-DD (orden lexicográfico = orden cronológico). */
export const compararFechasISO = (a: string, b: string): number => a.localeCompare(b);

/** Deja el rango en orden: si el segundo clic es anterior, se invierten. */
export const normalizarRango = (a: string, b: string): { inicio: string; fin: string } =>
  compararFechasISO(a, b) <= 0 ? { inicio: a, fin: b } : { inicio: b, fin: a };

/**
 * Clic en un día del calendario.
 * - Sin rango en curso: ese día pasa a ser el inicio y se espera el fin.
 * - Con inicio pendiente: ese día cierra el rango (se invierte si es anterior; el mismo día = un solo día).
 */
export const alElegirDia = (estado: EstadoSeleccionRango, dia: string): EstadoSeleccionRango => {
  if (!esFechaISO(dia)) return estado;
  if (!estado.esperandoFin || !estado.inicio) {
    return { inicio: dia, fin: '', esperandoFin: true };
  }
  const n = normalizarRango(estado.inicio, dia);
  return { inicio: n.inicio, fin: n.fin, esperandoFin: false };
};

/** El día cae dentro del rango visible (incluye extremos). Con solo inicio, solo ese día. */
export const fechaEnRango = (dia: string, inicio: string, fin: string): boolean => {
  if (!inicio || !esFechaISO(dia)) return false;
  if (!fin) return dia === inicio;
  const n = normalizarRango(inicio, fin);
  return compararFechasISO(dia, n.inicio) >= 0 && compararFechasISO(dia, n.fin) <= 0;
};

export const esExtremoRango = (dia: string, inicio: string, fin: string): boolean =>
  !!inicio && (dia === inicio || (!!fin && dia === fin));

/**
 * Filtro de movimientos por rango personalizado.
 * Sin inicio o sin fin todavía: no recorta (igual que antes: se muestra todo).
 * El día final entra completo.
 */
export const enRangoPersonalizado = (fechaTx: string, inicio: string, fin: string): boolean => {
  if (!inicio || !fin) return true;
  const t = leerFechaLocal(fechaTx).getTime();
  const ini = leerFechaLocal(inicio).getTime();
  const finMs = leerFechaLocal(fin).getTime() + (24 * 3600 * 1000 - 1);
  return t >= ini && t <= finMs;
};

/** Lunes primero en español; domingo primero en inglés. */
export const primerDiaSemana = (idioma: IdiomaApp): 0 | 1 => (idioma === 'ES' ? 1 : 0);

export const nombresDiasSemana = (idioma: IdiomaApp): string[] => {
  const locale = localeFechas(idioma);
  const base = idioma === 'ES' ? new Date(2026, 0, 5) : new Date(2026, 0, 4); // lun 5 / dom 4 ene 2026
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return d.toLocaleDateString(locale, { weekday: 'short' }).replace('.', '');
  });
};

export const nombreMesAnio = (anio: number, mes: number, idioma: IdiomaApp): string =>
  new Date(anio, mes, 1).toLocaleDateString(localeFechas(idioma), { month: 'long', year: 'numeric' });

export const nombresMeses = (idioma: IdiomaApp): string[] =>
  Array.from({ length: 12 }, (_, mes) =>
    new Date(2026, mes, 1).toLocaleDateString(localeFechas(idioma), { month: 'long' }),
  );

/** Celdas del mes: null = hueco; si no, YYYY-MM-DD. Siempre múltiplo de 7. */
export const celdasCalendario = (anio: number, mes: number, primerDia: 0 | 1): Array<string | null> => {
  const primero = new Date(anio, mes, 1);
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  let offset = primero.getDay();
  if (primerDia === 1) offset = (offset + 6) % 7;
  const celdas: Array<string | null> = Array(offset).fill(null);
  for (let d = 1; d <= ultimo; d++) {
    celdas.push(fechaLocalISO(new Date(anio, mes, d, 12, 0, 0)));
  }
  while (celdas.length % 7 !== 0) celdas.push(null);
  return celdas;
};

export const mesDeFecha = (iso: string): { anio: number; mes: number } => {
  const d = leerFechaLocal(iso);
  return { anio: d.getFullYear(), mes: d.getMonth() };
};

export const moverMes = (anio: number, mes: number, delta: number): { anio: number; mes: number } => {
  const d = new Date(anio, mes + delta, 1);
  return { anio: d.getFullYear(), mes: d.getMonth() };
};

export const sumarDiasISO = (iso: string, dias: number): string => {
  const d = leerFechaLocal(iso);
  d.setDate(d.getDate() + dias);
  return fechaLocalISO(d);
};

/** Día preferido dentro de un mes (p. ej. 31 → 28/29 en febrero). */
export const diaEnMes = (anio: number, mes: number, diaPreferido: number): string => {
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  const d = Math.min(Math.max(1, diaPreferido || 1), ultimo);
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** Parte las celdas del mes en filas de 7 para role="row". */
export const filasCalendario = (celdas: Array<string | null>): Array<Array<string | null>> => {
  const filas: Array<Array<string | null>> = [];
  for (let i = 0; i < celdas.length; i += 7) filas.push(celdas.slice(i, i + 7));
  return filas;
};

/**
 * Texto del único cuadro: vacío, un día, o el rango completo.
 * Con solo inicio, el cuadro cerrado muestra esa fecha; el aviso de «elige la fecha de fin»
 * solo aparece mientras el calendario está abierto (`pendienteFin`).
 */
export const formatearRangoVisible = (
  inicio: string,
  fin: string,
  idioma: IdiomaApp,
  pendienteFin = false,
): string => {
  const es = idioma === 'ES';
  if (!inicio && !fin) return es ? 'Elige un rango de fechas' : 'Pick a date range';
  if (inicio && !fin) {
    if (!pendienteFin) return fechaLegible(inicio, idioma);
    return es
      ? `${fechaLegible(inicio, idioma)} – elige la fecha de fin`
      : `${fechaLegible(inicio, idioma)} – choose the end date`;
  }
  if (!inicio && fin) return fechaLegible(fin, idioma);
  if (inicio === fin) return fechaLegible(inicio, idioma);
  const a = leerFechaLocal(inicio);
  const b = leerFechaLocal(fin);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return es
      ? `${a.getDate()} – ${fechaLegible(fin, idioma)}`
      : `${fechaCorta(inicio, idioma)} – ${fechaLegible(fin, idioma)}`;
  }
  if (a.getFullYear() === b.getFullYear()) {
    return `${fechaCorta(inicio, idioma)} – ${fechaLegible(fin, idioma)}`;
  }
  return `${fechaLegible(inicio, idioma)} – ${fechaLegible(fin, idioma)}`;
};

export const textosSelectorRango = (idioma: IdiomaApp) => {
  const es = idioma === 'ES';
  return {
    etiqueta: es ? 'Rango de fechas' : 'Date range',
    abrir: es ? 'Elegir rango de fechas' : 'Choose date range',
    dialogo: es ? 'Calendario para elegir el rango' : 'Calendar to choose the date range',
    mesAnterior: es ? 'Mes anterior' : 'Previous month',
    mesSiguiente: es ? 'Mes siguiente' : 'Next month',
    mes: es ? 'Mes' : 'Month',
    anio: es ? 'Año' : 'Year',
    ayudaInicio: es ? 'Elige la fecha de inicio' : 'Choose the start date',
    ayudaFin: es ? 'Ahora elige la fecha de fin' : 'Now choose the end date',
    cerrar: es ? 'Cerrar calendario' : 'Close calendar',
    limpiar: es ? 'Limpiar' : 'Clear',
    dia: (iso: string) => fechaLegible(iso, idioma),
  };
};

export const aniosSelector = (
  hoy: string,
  extraInicio?: string,
  extraFin?: string,
  anioVisible?: number,
): number[] => {
  const actual = leerFechaLocal(hoy).getFullYear();
  let min = actual - 15;
  let max = actual + 1;
  for (const f of [extraInicio, extraFin]) {
    if (f && esFechaISO(f)) {
      const y = leerFechaLocal(f).getFullYear();
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  if (typeof anioVisible === 'number' && Number.isFinite(anioVisible)) {
    if (anioVisible < min) min = anioVisible;
    if (anioVisible > max) max = anioVisible;
  }
  const anios: number[] = [];
  for (let y = min; y <= max; y++) anios.push(y);
  return anios;
};
