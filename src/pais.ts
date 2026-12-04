/**
 * Datos que dependen del país activo (QA M8: Chile mostraba "PSE / Débito" y formatos de Colombia).
 */
export type Pais = 'CO' | 'CL';

/** Formas de pago por defecto del selector de movimientos. PSE solo existe en Colombia. */
export const formasDePagoPorDefecto = (pais: Pais): string[] =>
  pais === 'CL'
    ? ['Efectivo', 'Tarjeta de Débito', 'Tarjeta de Crédito', 'Transferencia Bancaria']
    : ['Efectivo', 'Tarjeta de Débito', 'Tarjeta de Crédito', 'PSE / Débito', 'Transferencia Bancaria'];

/** Formas de pago sugeridas para gastos recurrentes (billeteras y pasarelas de cada país). */
export const formasDePagoRecurrentes = (pais: Pais): string[] =>
  pais === 'CL'
    ? ['Efectivo', 'Tarjeta de Crédito', 'Tarjeta de Débito', 'Transferencia Bancaria', 'Webpay', 'Sencillito']
    : ['Efectivo', 'Tarjeta de Crédito', 'Tarjeta de Débito', 'Transferencia Bancaria', 'PSE', 'Nequi', 'Daviplata'];

/** Dinero con signo delante del símbolo: "-$45.990" (antes "$-45.990"). Sin decimales (COP/CLP). */
export const formatearSaldo = (n: number, pais: Pais): string => {
  const v = Math.round(Number(n) || 0);
  const abs = Math.abs(v).toLocaleString(pais === 'CL' ? 'es-CL' : 'es-CO', { maximumFractionDigits: 0 });
  return `${v < 0 ? '-' : ''}$${abs}`;
};

/**
 * Progreso del gasto frente a los ingresos del periodo.
 * Sin ingresos pero con gastos ya no muestra 0%: la barra va llena y el texto lo explica.
 */
export const progresoGasto = (
  ingresos: number,
  gastos: number,
  idioma: 'ES' | 'EN'
): { porcentaje: number; texto: string } => {
  if (ingresos > 0) {
    const p = Math.round((gastos / ingresos) * 100);
    return { porcentaje: Math.min(p, 100), texto: `${p}%` };
  }
  if (gastos > 0) return { porcentaje: 100, texto: idioma === 'ES' ? 'Sin ingresos' : 'No income' };
  return { porcentaje: 0, texto: '0%' };
};

const FILTROS_EN: Record<string, string> = {
  'Día': 'Day', 'Semana': 'Week', 'Mes': 'Month', 'Año': 'Year', 'Histórico': 'All time', 'Personalizado': 'Range',
};

/** Texto del filtro de tiempo en el idioma activo ("Personalizado" se muestra como "Rango"). */
export const etiquetaFiltro = (filtro: string, idioma: 'ES' | 'EN'): string =>
  idioma === 'EN' ? (FILTROS_EN[filtro] ?? filtro) : (filtro === 'Personalizado' ? 'Rango' : filtro);

/** Solo los elementos del país activo; sin paisMoneda se asume COP (datos antiguos). Sin conversión de moneda. */
export const delPais = <T extends { paisMoneda?: string }>(lista: T[], moneda: 'COP' | 'CLP'): T[] =>
  lista.filter(x => (x.paisMoneda || 'COP') === moneda);
