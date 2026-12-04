/**
 * Formato único de montos en pesos (COP y CLP): sin decimales y con punto de miles,
 * igual en español y en inglés (QA M13: se mezclaban "$500.000/mes" y "$500,000/mo";
 * QA "CLP sin miles": es-ES no agrupa números de 4 cifras, "$5000").
 */
export const LOCALE_MONTOS = 'es-CO';

/** 1310600 → "1.310.600"; 5000 → "5.000". */
export const formatearNumero = (n: number): string =>
  Math.round(Number(n) || 0).toLocaleString(LOCALE_MONTOS, { maximumFractionDigits: 0 });

/** Monto con símbolo y el signo delante: -45990 → "-$45.990". */
export const formatearDinero = (n: number): string => {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? '-' : ''}$${formatearNumero(Math.abs(v))}`;
};
