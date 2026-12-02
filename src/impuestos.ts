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
