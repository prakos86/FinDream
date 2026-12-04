/**
 * Campos de monto entero (COP/CLP, sin decimales) que muestran separador de miles
 * mientras se escribe: 1500000 → "1.500.000" (QA B7).
 */
export const formatearMilesEntrada = (monto: number | null | undefined): string => {
  if (monto === null || monto === undefined || !Number.isFinite(monto) || monto <= 0) return '';
  return Math.round(monto).toLocaleString('es-CO', { maximumFractionDigits: 0 });
};

/** Lee lo que el usuario escribió: solo cuentan los dígitos ("$ 1.500.000" → 1500000; vacío → 0). */
export const leerMontoEntero = (texto: string): number => {
  const digitos = String(texto ?? '').replace(/\D/g, '');
  if (!digitos) return 0;
  const n = Number(digitos);
  return Number.isFinite(n) ? n : 0;
};
