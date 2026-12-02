import { normalizarMonto } from './documentParsing';

/**
 * Constantes y cálculos fiscales de Colombia (GMF / "4x1000").
 *
 * ACTUALIZAR CADA AÑO: solo hay que cambiar UVT_COP y UVT_ANIO.
 *
 * UVT 2026 = $52.374 (cincuenta y dos mil trescientos setenta y cuatro pesos).
 * Fuente oficial: DIAN, Resolución 000238 del 15 de diciembre de 2025
 * ("Fijar en $52.374 el valor de la UVT que regirá durante el año 2026"),
 * Diario Oficial No. 53.338 del 17 de diciembre de 2025.
 *   https://normograma.dian.gov.co/dian/compilacion/docs/resolucion_dian_0238_2025.htm
 *   https://www.dian.gov.co/Prensa/Paginas/NG-Comunicado-de-Prensa-128-2025.aspx
 */
export const UVT_COP = 52374;
export const UVT_ANIO = 2026;
export const UVT_FUENTE = 'DIAN, Resolución 000238 de 2025';

/** Tarifa del GMF: 4 por mil = 0,4% (Estatuto Tributario, art. 872). */
export const GMF_TASA = 0.004;

/**
 * Retiros exentos de GMF en la cuenta de ahorros marcada como exenta:
 * hasta 350 UVT por mes y por titular, en una sola cuenta (Estatuto Tributario, art. 879 num. 1).
 */
export const GMF_TOPE_EXENTO_UVT = 350;
export const gmfTopeExentoCOP = (uvt: number = UVT_COP): number => GMF_TOPE_EXENTO_UVT * uvt;

/** GMF (0,4%) de un monto, redondeado al peso. Montos inválidos o negativos dan 0. */
export const calcularGMF = (monto: number): number => {
  if (!Number.isFinite(monto) || monto <= 0) return 0;
  return Math.round(monto * GMF_TASA);
};

/**
 * GMF de un mes cuando la cuenta está marcada como exenta:
 * solo se cobra sobre lo que excede el tope mensual (350 UVT).
 */
export const calcularGMFConCuentaExenta = (montoMes: number, uvt: number = UVT_COP): number => {
  if (!Number.isFinite(montoMes) || montoMes <= 0) return 0;
  return calcularGMF(Math.max(0, montoMes - gmfTopeExentoCOP(uvt)));
};

const sinTildes = (t: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * ¿La forma de pago implica un débito desde una cuenta bancaria (y por lo tanto GMF)?
 * Efectivo y tarjeta de crédito no cuentan: no hay débito en cuenta en ese momento.
 */
export const esSalidaGravadaGMF = (formaPago?: string): boolean => {
  const f = sinTildes(formaPago || '');
  if (!f) return false;
  return ['debito', 'transferencia', 'pse', 'nequi', 'daviplata'].some(k => f.includes(k));
};

interface MovimientoMinimo {
  tipo: 'Gasto' | 'Ingreso';
  monto: number;
  formaPago?: string;
}

/** Suma de gastos pagados con débito/transferencia/PSE/billeteras, y el GMF estimado (0,4%). */
export const estimarGMFDeMovimientos = (movs: MovimientoMinimo[]) => {
  const base = movs
    .filter(m => m.tipo === 'Gasto' && esSalidaGravadaGMF(m.formaPago))
    .reduce((s, m) => s + Math.abs(m.monto || 0), 0);
  return { base, gmf: calcularGMF(base) };
};

/** Formato es-CO sin decimales: 1000000 → "1.000.000". */
export const formatearMontoCalculadoraCOP = (monto: number): string => {
  if (!Number.isFinite(monto) || monto <= 0) return '';
  return Math.round(monto).toLocaleString('es-CO', { maximumFractionDigits: 0 });
};

/**
 * Interpreta un monto en pesos colombianos para la calculadora 4x1000.
 * Usa normalizarMonto (COP: el punto es miles, no decimal). Vacío o inválido → 0.
 */
export const parsearMontoCalculadoraCOP = (valor: string): number => {
  if (!valor || !String(valor).trim()) return 0;
  const n = normalizarMonto(valor, 'COP');
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
};

const pareceMontoCompletoCOP = (texto: string): boolean => {
  const t = texto.trim();
  if (!t) return false;
  return /\d/.test(t) && /[$.,\s]/.test(t);
};

/**
 * Actualiza el campo de la calculadora a partir de lo que el usuario escribió o pegó.
 *
 * - Vaciar el campo deja el monto en 0.
 * - "1.000.000", "1000000" y "$ 1.000.000" valen lo mismo, y volver a parsear
 *   el valor ya formateado no lo cambia (estable).
 * - Si el campo ya muestra "1.000.000" y el usuario vuelve a escribir/pegar
 *   un monto con puntos o "$" a continuación, se toma el texto nuevo (no se concatenan).
 * - Al seguir tipeando dígito a dígito sobre un valor formateado ("1.000" + 0 → "1.0000")
 *   se leen todos los dígitos, para no interpretar "1.0000" como 1,00.
 */
export const aplicarEntradaCalculadoraCOP = (
  entradaNueva: string,
  textoActual: string = ''
): { monto: number; texto: string } => {
  if (!entradaNueva || !entradaNueva.trim()) return { monto: 0, texto: '' };

  let fuente = entradaNueva;
  if (textoActual && entradaNueva.startsWith(textoActual)) {
    const sufijo = entradaNueva.slice(textoActual.length);
    if (pareceMontoCompletoCOP(sufijo)) {
      fuente = sufijo;
    } else if (sufijo) {
      const digitos = entradaNueva.replace(/\D/g, '');
      const monto = digitos ? parseInt(digitos, 10) : 0;
      return { monto, texto: formatearMontoCalculadoraCOP(monto) };
    }
  }

  const monto = parsearMontoCalculadoraCOP(fuente);
  return { monto, texto: formatearMontoCalculadoraCOP(monto) };
};
