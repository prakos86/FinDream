// Utilidades puras para la importación de movimientos (duplicados y medio de pago).
// Viven fuera de App.tsx para poder probarlas de forma aislada.

import type { Transaccion, TipoMovimiento } from './types';
import { normalizarMonto } from './documentParsing';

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
  /** El extracto trae ingresos (nómina, abonos): es de una cuenta, no de tarjeta de crédito. */
  esCuenta?: boolean;
}

/**
 * Elige la forma de pago para un movimiento importado, entre las opciones disponibles del usuario.
 *
 * Orden:
 * 1. Si el banco coincide con un producto del usuario ("Bancolombia - Tarjeta de Crédito") se usa ese;
 *    si hay varios del mismo banco, se prefiere el que coincide con el medio inferido.
 * 2. Si la IA infirió el medio (crédito/débito/transferencia/efectivo), se usa la opción equivalente.
 * 3. Si no se pudo inferir nada: los extractos (PDF/Excel/CSV) son en su mayoría de tarjeta de crédito
 *    → "Tarjeta de Crédito", salvo que traigan ingresos (extracto de cuenta) → débito;
 *    fotos y videos de recibos → "Efectivo".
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

  // Sin pista del medio ya no se asume tarjeta de crédito (ronda UX 1, #27): extracto → cuenta (débito); recibo → efectivo
  const porDefecto: MedioPagoInferido = datos.origen === 'extracto' ? 'debito' : 'efectivo';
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

// ---------------------------------------------------------------------------
// Ingresos y gastos de lo importado (QA A3: el CSV descartaba los ingresos)
// ---------------------------------------------------------------------------


/**
 * Tipo de un movimiento que devolvió la IA. Usa el campo `tipo` si viene ("Ingreso"/"income"...);
 * si no, un monto escrito con "+" delante se toma como ingreso. Todo lo demás es gasto (como antes).
 */
export const interpretarTipo = (tipo: unknown, montoCrudo?: unknown): TipoMovimiento => {
  const t = typeof tipo === 'string' ? normalizarTexto(tipo) : '';
  if (/^(ingreso|income|abono|credito|deposito|entrada)/.test(t)) return 'Ingreso';
  if (/^(gasto|expense|cargo|debito|egreso|salida|compra)/.test(t)) return 'Gasto';
  if (typeof montoCrudo === 'string' && /^\s*\+/.test(montoCrudo)) return 'Ingreso';
  return 'Gasto';
};

export interface FilaImportada {
  fecha: string; // YYYY-MM-DD o '' si no se pudo leer
  descripcion: string;
  monto: number; // siempre positivo
  tipo: TipoMovimiento;
}

/** Separa una línea CSV respetando comillas. */
const partirLineaCsv = (linea: string, sep: string): string[] => {
  const out: string[] = [];
  let actual = '';
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      if (comillas && linea[i + 1] === '"') { actual += '"'; i++; }
      else comillas = !comillas;
    } else if (c === sep && !comillas) {
      out.push(actual.trim());
      actual = '';
    } else {
      actual += c;
    }
  }
  out.push(actual.trim());
  return out;
};

/** Fecha de un extracto (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YY...) a YYYY-MM-DD; '' si no se puede. */
export const leerFechaExtracto = (s: string): string => {
  const v = (s || '').trim();
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) {
    const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
    const dia = Number(m[1]);
    const mes = Number(m[2]);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return '';
    return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  }
  return '';
};

const COL_FECHA = /^(fecha|date)/;
const COL_DESCRIPCION = /(descripcion|concepto|detalle|glosa|nombre|description|comercio|movimiento|referencia)/;
const COL_MONTO = /^(valor|monto|importe|amount|total)/;
const COL_CARGO = /(cargo|debito|retiro|egreso|salida|debit)/;
const COL_ABONO = /(abono|credito|deposito|ingreso|entrada|credit)/;

/**
 * Lectura directa de un CSV de movimientos con encabezados reconocibles (fecha, descripción y
 * valor, o columnas separadas de cargos/abonos). Devuelve null si no lo reconoce (entonces solo se usa la IA).
 *
 * Con una sola columna de valor: si hay montos negativos, negativo = gasto y positivo = ingreso
 * (extracto de cuenta); si todos son positivos, son gastos (extracto de tarjeta), salvo los que traen "+".
 */
export const leerCsvMovimientos = (texto: string, moneda: 'COP' | 'CLP' = 'COP'): FilaImportada[] | null => {
  const lineas = (texto || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lineas.length < 2) return null;

  for (let h = 0; h < Math.min(lineas.length - 1, 15); h++) {
    const linea = lineas[h];
    const sep = [';', '\t', ','].map(s => ({ s, n: partirLineaCsv(linea, s).length }))
      .sort((a, b) => b.n - a.n)[0].s;
    const cab = partirLineaCsv(linea, sep).map(normalizarTexto);
    const iFecha = cab.findIndex(c => COL_FECHA.test(c));
    const iDesc = cab.findIndex(c => COL_DESCRIPCION.test(c));
    const iMonto = cab.findIndex(c => COL_MONTO.test(c));
    const iCargo = cab.findIndex((c, i) => i !== iDesc && COL_CARGO.test(c));
    const iAbono = cab.findIndex((c, i) => i !== iDesc && COL_ABONO.test(c));
    const separadas = iCargo >= 0 && iAbono >= 0;
    if (iFecha < 0 || iDesc < 0 || (iMonto < 0 && !separadas)) continue;

    const crudas = lineas.slice(h + 1).map(l => partirLineaCsv(l, sep));
    const filas: FilaImportada[] = [];
    if (separadas) {
      for (const c of crudas) {
        const desc = c[iDesc] || '';
        if (/^(saldo|total)/.test(normalizarTexto(desc))) continue;
        const cargo = Math.abs(normalizarMonto(c[iCargo] || '', moneda) || 0);
        const abono = Math.abs(normalizarMonto(c[iAbono] || '', moneda) || 0);
        if (abono > 0) filas.push({ fecha: leerFechaExtracto(c[iFecha] || ''), descripcion: desc, monto: abono, tipo: 'Ingreso' });
        else if (cargo > 0) filas.push({ fecha: leerFechaExtracto(c[iFecha] || ''), descripcion: desc, monto: cargo, tipo: 'Gasto' });
      }
    } else {
      const conMonto = crudas
        .map(c => ({ c, crudo: c[iMonto] || '', n: normalizarMonto(c[iMonto] || '', moneda) }))
        .filter(x => isFinite(x.n) && x.n !== 0 && !/^(saldo|total)/.test(normalizarTexto(x.c[iDesc] || '')));
      const hayNegativos = conMonto.some(x => x.n < 0);
      for (const { c, crudo, n } of conMonto) {
        const tipo: TipoMovimiento = hayNegativos ? (n > 0 ? 'Ingreso' : 'Gasto') : (/^\s*\+/.test(crudo) ? 'Ingreso' : 'Gasto');
        filas.push({ fecha: leerFechaExtracto(c[iFecha] || ''), descripcion: c[iDesc] || '', monto: Math.abs(n), tipo });
      }
    }
    return filas.length > 0 ? filas : null;
  }
  return null;
};

/**
 * Toma la categoría que propuso la IA para cada fila leída del CSV (mismo monto; la descripción
 * más parecida). Las filas sin pareja quedan en "Otros"; los ingresos no llevan categoría.
 */
export const categoriasDesdeIA = (
  filas: FilaImportada[],
  ia: Array<{ monto?: unknown; nombre?: unknown; categoria?: unknown }>,
  moneda: 'COP' | 'CLP' = 'COP',
): Array<FilaImportada & { categoria?: string }> => {
  const usados = new Set<number>();
  return filas.map(f => {
    if (f.tipo === 'Ingreso') return { ...f };
    let mejor = -1;
    let mejorSim = -1;
    ia.forEach((x, i) => {
      if (usados.has(i)) return;
      if (Math.abs(normalizarMonto(x?.monto, moneda) || 0) !== f.monto) return;
      const sim = similitudDescripcion(String(x?.nombre ?? ''), f.descripcion);
      if (sim > mejorSim) { mejor = i; mejorSim = sim; }
    });
    if (mejor >= 0) {
      usados.add(mejor);
      const cat = ia[mejor]?.categoria;
      return { ...f, categoria: typeof cat === 'string' && cat.trim() ? cat : 'Otros' };
    }
    return { ...f, categoria: 'Otros' };
  });
};

/** Formato de dinero de la importación: "$1.500.000" (COP/CLP sin decimales, es-CO / es-CL). */
export const formatearMontoImport = (n: number, moneda: 'COP' | 'CLP' = 'COP'): string =>
  `$${Math.round(Math.abs(n)).toLocaleString(moneda === 'CLP' ? 'es-CL' : 'es-CO', { maximumFractionDigits: 0 })}`;

export interface ResumenLote {
  ingresos: { cantidad: number; total: number };
  gastos: { cantidad: number; total: number };
}

export const resumirLote = (lista: Pick<Transaccion, 'tipo' | 'monto'>[]): ResumenLote => {
  const r: ResumenLote = { ingresos: { cantidad: 0, total: 0 }, gastos: { cantidad: 0, total: 0 } };
  for (const t of lista) {
    const g = t.tipo === 'Ingreso' ? r.ingresos : r.gastos;
    g.cantidad++;
    g.total += Math.abs(Number(t.monto) || 0);
  }
  return r;
};

/** Texto del diálogo de confirmación: separa ingresos y gastos con formato de moneda local. */
export const textoResumenLote = (lista: Pick<Transaccion, 'tipo' | 'monto'>[], moneda: 'COP' | 'CLP', idioma: 'ES' | 'EN'): string => {
  const r = resumirLote(lista);
  const n = lista.length;
  const partes: string[] = [];
  const es = idioma === 'ES';
  if (r.ingresos.cantidad > 0) {
    partes.push(es
      ? `${r.ingresos.cantidad} ${r.ingresos.cantidad === 1 ? 'ingreso' : 'ingresos'} por ${formatearMontoImport(r.ingresos.total, moneda)}`
      : `${r.ingresos.cantidad} income${r.ingresos.cantidad === 1 ? '' : 's'} totaling ${formatearMontoImport(r.ingresos.total, moneda)}`);
  }
  if (r.gastos.cantidad > 0) {
    partes.push(es
      ? `${r.gastos.cantidad} ${r.gastos.cantidad === 1 ? 'gasto' : 'gastos'} por ${formatearMontoImport(r.gastos.total, moneda)}`
      : `${r.gastos.cantidad} expense${r.gastos.cantidad === 1 ? '' : 's'} totaling ${formatearMontoImport(r.gastos.total, moneda)}`);
  }
  return es
    ? `Se encontraron ${n} ${n === 1 ? 'movimiento' : 'movimientos'}: ${partes.join(' y ')}.`
    : `Found ${n} transaction${n === 1 ? '' : 's'}: ${partes.join(' and ')}.`;
};
