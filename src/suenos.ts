/**
 * Cálculos compartidos de los sueños (QA M3: la tarjeta, la curva y la IA daban meses distintos).
 * Regla única: los meses para cumplir una meta se redondean HACIA ARRIBA y se calculan con el
 * ahorro mensual del PLAN del sueño (cuota manual o ahorro real, según elija el usuario).
 */
import type { Sueno, Transaccion } from './types';
import { monedaDeTransaccion, type MonedaPais } from './movimientos';

/** Lo que falta para la meta (nunca negativo). */
export const restanteSueno = (s: Pick<Sueno, 'meta' | 'ahorroAcumulado'>): number =>
  Math.max(0, (Number(s.meta) || 0) - (Number(s.ahorroAcumulado) || 0));

/** Ahorro mensual del plan del sueño: el real del periodo (si usa el real) o la cuota manual. */
export const ahorroDelPlan = (s: Pick<Sueno, 'usarReal' | 'ahorroManual'>, realAhorroNeto: number): number =>
  s.usarReal ? Math.max(0, Number(realAhorroNeto) || 0) : Math.max(0, Number(s.ahorroManual) || 0);

/** Meses para cumplir: 0 si ya se cumplió, null si con ese ahorro nunca se llega. */
export const mesesParaMeta = (restante: number, ahorroMensual: number): number | null => {
  if (restante <= 0) return 0;
  if (!(ahorroMensual > 0)) return null;
  return Math.ceil(restante / ahorroMensual);
};

/** "3 meses", "1 año", "2 años y 1 mes" (ES) / "3 months", "1 year and 2 months" (EN). */
export const textoDuracion = (meses: number, idioma: 'ES' | 'EN'): string => {
  const es = idioma === 'ES';
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  const tA = a === 0 ? '' : es ? `${a} ${a === 1 ? 'año' : 'años'}` : `${a} ${a === 1 ? 'year' : 'years'}`;
  const tM = m === 0 ? '' : es ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${m} ${m === 1 ? 'month' : 'months'}`;
  if (tA && tM) return es ? `${tA} y ${tM}` : `${tA} and ${tM}`;
  return tA || tM || (es ? '0 meses' : '0 months');
};

/** Movimientos de la moneda activa (los sueños de Chile no deben mezclarse con los de Colombia). */
export const movimientosDeMoneda = (transacciones: Transaccion[], moneda: MonedaPais): Transaccion[] =>
  transacciones.filter(t => monedaDeTransaccion(t) === moneda);
