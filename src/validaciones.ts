/**
 * Validaciones de formularios con mensaje visible (QA M2: antes no guardaba y no decía nada).
 * Devuelven null si el valor es válido, o el texto del error en el idioma pedido.
 */
import { normalizarMonto } from './documentParsing';

type Idioma = 'ES' | 'EN';

/** Monto de un movimiento (input numérico: "1500", "1500.5"). */
export const errorMontoMovimiento = (texto: string, idioma: Idioma): string | null => {
  const es = idioma === 'ES';
  const v = (texto ?? '').toString().trim();
  if (!v) return es ? 'Escribe el monto del movimiento.' : 'Enter the amount.';
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return es ? 'El monto no es un número válido.' : 'The amount is not a valid number.';
  if (n <= 0) return es ? 'El monto debe ser mayor que 0.' : 'The amount must be greater than 0.';
  return null;
};

/** Activo del portafolio: nombre, valor (> 0) y plataforma. */
export const errorActivoPortafolio = (
  a: { nombre: string; valor: string; plataforma: string },
  idioma: Idioma,
  moneda: 'COP' | 'CLP' = 'COP'
): string | null => {
  const es = idioma === 'ES';
  const faltan: string[] = [];
  if (!a.nombre.trim()) faltan.push(es ? 'nombre' : 'name');
  if (!a.valor.trim()) faltan.push(es ? 'valor' : 'value');
  if (!a.plataforma.trim()) faltan.push(es ? 'plataforma' : 'platform');
  if (faltan.length > 0) {
    return es ? `Completa: ${faltan.join(', ')}.` : `Please fill in: ${faltan.join(', ')}.`;
  }
  const n = normalizarMonto(a.valor, moneda);
  if (!Number.isFinite(n) || n <= 0) return es ? 'El valor debe ser un número mayor que 0.' : 'The value must be a number greater than 0.';
  return null;
};
