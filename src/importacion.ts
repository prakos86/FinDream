// Utilidades puras para la importación de movimientos (duplicados y medio de pago).
// Viven fuera de App.tsx para poder probarlas de forma aislada.

import type { Transaccion } from './types';

// ---------------------------------------------------------------------------
// Detección de duplicados
// ---------------------------------------------------------------------------

/** Palabras que casi no aportan para comparar dos descripciones del mismo comercio. */
const PALABRAS_VACIAS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'en', 'y', 'a', 'por', 'con', 'sa', 'sas', 'ltda', 'spa',
  'compra', 'compras', 'pago', 'pagos', 'cargo', 'cargos', 'pse', 'tarjeta', 'tc', 'td', 'pos',
  'transaccion', 'movimiento', 'gasto', 'cuota', 'cuotas', 'col', 'cl', 'co',
]);

/** Minúsculas, sin tildes, sin signos y con espacios simples. */
export const normalizarTexto = (s: string | null | undefined): string =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Tokens significativos de una descripción (sin palabras vacías, sin números sueltos de 1 dígito). */
const tokens = (s: string): string[] =>
  normalizarTexto(s)
    .split(' ')
    .filter(t => t.length > 0 && !PALABRAS_VACIAS.has(t) && !(t.length === 1 && /\d/.test(t)));

/**
 * Similitud entre dos descripciones, de 0 a 1.
 * - 1 si son iguales una vez normalizadas, o si los tokens de una están contenidos en la otra
 *   (p. ej. "EXITO" vs "Compra Éxito Calle 80").
 * - Si no, índice de Jaccard sobre los tokens (con coincidencia por prefijo de 4+ letras,
 *   para "NETFLIX.COM" vs "Netflix").
 */
export const similitudDescripcion = (a: string, b: string): number => {
  const na = normalizarTexto(a);
  const nb = normalizarTexto(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;

  const coincide = (x: string, y: string) =>
    x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x)));
  const enB = (x: string) => tb.some(y => coincide(x, y));
  const enA = (y: string) => ta.some(x => coincide(x, y));
  const comunes = Math.min(ta.filter(enB).length, tb.filter(enA).length);
  if (comunes === 0) return 0;
  // Todos los tokens de la descripción más corta aparecen en la otra
  if (comunes >= Math.min(ta.length, tb.length)) return 1;
  return comunes / (ta.length + tb.length - comunes);
};

/** Fecha YYYY-MM-DD de un string ISO o fecha; null si no se puede leer. */
const aDiaISO = (f: unknown): string | null => {
  if (typeof f !== 'string') return null;
  const m = f.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(f);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

/** Diferencia en días enteros entre dos fechas (Infinity si alguna es inválida). Sin depender de la zona horaria. */
export const diferenciaDias = (a: unknown, b: unknown): number => {
  const da = aDiaISO(a);
  const db = aDiaISO(b);
  if (!da || !db) return Infinity;
  return Math.abs(Date.parse(`${da}T00:00:00Z`) - Date.parse(`${db}T00:00:00Z`)) / 86400000;
};

/** Máximo de días de diferencia que se tolera (fecha de operación vs. fecha de proceso del banco). */
export const TOLERANCIA_DIAS = 2;
/** Similitud mínima con la misma fecha. */
export const UMBRAL_MISMA_FECHA = 0.5;
/** Similitud mínima cuando la fecha difiere 1-2 días (más estricta). */
export const UMBRAL_FECHA_CERCANA = 0.8;

const monedaDe = (t: Transaccion) => t.paisMoneda || 'COP'; // registros antiguos sin campo = COP

/**
 * Indica si `nueva` parece ser la misma transacción que `existente`:
 * mismo tipo y monto, misma moneda, y
 *  - misma fecha con descripción parecida (>= 0.5), o
 *  - fecha a 1-2 días con descripción muy parecida (>= 0.8).
 */
export const esMovimientoDuplicado = (nueva: Transaccion, existente: Transaccion): boolean => {
  if (nueva.tipo !== existente.tipo) return false;
  if (Math.abs(nueva.monto) !== Math.abs(existente.monto)) return false;
  if (monedaDe(nueva) !== monedaDe(existente)) return false;
  const dias = diferenciaDias(nueva.fecha, existente.fecha);
  if (dias > TOLERANCIA_DIAS) return false;
  const sim = similitudDescripcion(nueva.descripcion, existente.descripcion);
  return dias === 0 ? sim >= UMBRAL_MISMA_FECHA : sim >= UMBRAL_FECHA_CERCANA;
};

/** Quita repetidos dentro de la misma tanda (mismo gasto en varias fotos/videos/archivos). */
export const deduplicarLote = (lista: Transaccion[]): Transaccion[] => {
  const unicos: Transaccion[] = [];
  for (const nt of lista) {
    if (!unicos.some(u => esMovimientoDuplicado(nt, u))) unicos.push(nt);
  }
  return unicos;
};

/** Separa los movimientos importados entre nuevos y posibles duplicados de lo ya guardado. */
export const separarDuplicados = (
  importados: Transaccion[],
  existentes: Transaccion[],
): { nuevos: Transaccion[]; duplicados: Transaccion[] } => {
  const nuevos: Transaccion[] = [];
  const duplicados: Transaccion[] = [];
  for (const nt of importados) {
    (existentes.some(ex => esMovimientoDuplicado(nt, ex)) ? duplicados : nuevos).push(nt);
  }
  return { nuevos, duplicados };
};

// ---------------------------------------------------------------------------
// Medio de pago de lo importado
// ---------------------------------------------------------------------------

export type MedioPagoInferido = 'credito' | 'debito' | 'transferencia' | 'efectivo';
export type TipoOrigen = 'extracto' | 'recibo';

const NOMBRE_MEDIO: Record<MedioPagoInferido, string[]> = {
  credito: ['Tarjeta de Crédito'],
  debito: ['Tarjeta de Débito', 'PSE / Débito'],
  transferencia: ['Transferencia Bancaria'],
  efectivo: ['Efectivo'],
};

/** Convierte el texto libre que devuelve la IA ("tarjeta de crédito", "credit card"...) a un medio conocido. */
export const interpretarMedioPago = (texto: unknown): MedioPagoInferido | null => {
  if (typeof texto !== 'string') return null;
  const t = normalizarTexto(texto);
  if (!t) return null;
  if (/\b(credito|credit|cmr|visa|mastercard|amex|american express)\b/.test(t)) return 'credito';
  if (/\b(debito|debit|pse|cuenta vista|cuenta corriente|cuenta de ahorros?|ahorros)\b/.test(t)) return 'debito';
  if (/\b(transfer\w*|nequi|daviplata|wire|ach)\b/.test(t)) return 'transferencia';
  if (/\b(efectivo|cash)\b/.test(t)) return 'efectivo';
  return null;
};

const tipoDeProducto = (nombreMetodo: string): MedioPagoInferido | null => {
  // "Bancolombia - Tarjeta de Crédito (Alias)" -> parte tras el " - "
  const tipo = nombreMetodo.includes(' - ') ? nombreMetodo.split(' - ').slice(1).join(' - ') : nombreMetodo;
  return interpretarMedioPago(tipo);
};

export interface DatosMedioPago {
  /** Valor que devolvió la IA en `medioPago` (si lo hay). */
  medioPago?: unknown;
  /** Banco / emisor detectado en el documento. */
  banco?: unknown;
  /** 'extracto' = PDF/Excel/CSV; 'recibo' = foto o video. */
  origen: TipoOrigen;
}

/**
 * Elige la forma de pago para un movimiento importado, entre las opciones disponibles del usuario.
 *
 * Orden:
 * 1. Si el banco coincide con un producto del usuario ("Bancolombia - Tarjeta de Crédito") se usa ese;
 *    si hay varios del mismo banco, se prefiere el que coincide con el medio inferido.
 * 2. Si la IA infirió el medio (crédito/débito/transferencia/efectivo), se usa la opción equivalente.
 * 3. Si no se pudo inferir nada: los extractos (PDF/Excel/CSV) son en su mayoría de tarjeta de crédito
 *    → "Tarjeta de Crédito"; fotos y videos de recibos → "Efectivo".
 * Siempre devuelve una opción existente en `metodos` (o la primera si ninguna encaja).
 */
export const inferirFormaPago = (datos: DatosMedioPago, metodos: string[]): string => {
  const medio = interpretarMedioPago(datos.medioPago);
  const banco = typeof datos.banco === 'string' ? normalizarTexto(datos.banco) : '';

  const buscarMedio = (m: MedioPagoInferido): string | undefined =>
    NOMBRE_MEDIO[m]
      .map(n => metodos.find(x => normalizarTexto(x) === normalizarTexto(n)))
      .find(Boolean);

  if (banco.length >= 3) {
    const delBanco = metodos.filter(m => {
      if (!m.includes(' - ')) return false;
      const nombreBanco = normalizarTexto(m.split(' - ')[0]);
      return nombreBanco.length >= 3 && (nombreBanco.includes(banco) || banco.includes(nombreBanco));
    });
    if (delBanco.length > 0) {
      if (medio) {
        const mismo = delBanco.find(m => tipoDeProducto(m) === medio);
        if (mismo) return mismo;
      }
      if (delBanco.length === 1 || !medio) return delBanco[0];
    }
  }

  if (medio) {
    const m = buscarMedio(medio);
    if (m) return m;
  }

  const porDefecto: MedioPagoInferido = datos.origen === 'extracto' ? 'credito' : 'efectivo';
  return buscarMedio(porDefecto) || metodos[0];
};

/** La forma de pago más repetida de una lista (para preseleccionar el selector de la importación). */
export const formaPagoMasFrecuente = (formas: string[], respaldo: string): string => {
  const cuenta = new Map<string, number>();
  for (const f of formas) cuenta.set(f, (cuenta.get(f) || 0) + 1);
  let mejor = respaldo;
  let max = 0;
  for (const [f, n] of cuenta) {
    if (n > max) {
      mejor = f;
      max = n;
    }
  }
  return mejor;
};
