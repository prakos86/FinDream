import { fechaLocalISO } from './recurrentes';

/** Hoy como YYYY-MM-DD en hora LOCAL. `toISOString()` usa UTC y adelanta el día por la tarde/noche (QA ronda 2: «4 dic» el 3 dic). */
export const hoyLocal = (): string => fechaLocalISO(new Date());

/** Local de fechas según el idioma de la app. */
export const localeFechas = (idioma: string): string => (idioma === 'ES' ? 'es-CO' : 'en-US');

/** Lee YYYY-MM-DD (o ISO con hora) como fecha local a mediodía, sin corrimiento por zona horaria. */
export const leerFechaLocal = (f: string | Date): Date => {
  if (f instanceof Date) return f;
  const m = String(f ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const d = new Date(f);
  return isNaN(d.getTime()) ? new Date() : d;
};

/** «4 dic» / «Dec 4». */
export const fechaCorta = (f: string | Date, idioma: string): string =>
  leerFechaLocal(f).toLocaleDateString(localeFechas(idioma), { day: 'numeric', month: 'short' });

/** «4 dic 2026» / «Dec 4, 2026». Para textos de confirmación (en lugar de 2026-12-04). */
export const fechaLegible = (f: string | Date, idioma: string): string =>
  leerFechaLocal(f).toLocaleDateString(localeFechas(idioma), { day: 'numeric', month: 'short', year: 'numeric' });
