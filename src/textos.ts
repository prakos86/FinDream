/** Textos con cantidad: evita «los 1 movimientos» (QA #18). */
export const conCantidad = (n: number, uno: string, varios: string): string =>
  `${n} ${n === 1 ? uno : varios}`;

/** Frase de confirmación al limpiar movimientos de un país. */
export const textoLimpiarMovimientos = (n: number, pais: string, idioma: 'ES' | 'EN'): string =>
  idioma === 'ES'
    ? `⚠️ Se ${n === 1 ? 'eliminará el único movimiento' : `eliminarán los ${n} movimientos`} de ${pais}. Tus sueños, presupuestos, categorías y los datos de otros países no se tocan. ¿Continuar?`
    : `⚠️ ${n === 1 ? 'The only transaction' : `All ${n} transactions`} for ${pais} will be deleted. Your dreams, budgets, categories and other countries' data are kept. Continue?`;

/** Opción de la lista de formas de pago: el efectivo lleva 💵 (como en el chip del movimiento). */
export const opcionFormaPago = (pm: string): string => (/^efectivo$/i.test(pm) ? `💵 ${pm}` : pm);
