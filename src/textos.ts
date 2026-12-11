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

/** Aviso al cambiar de país (UX 1, M3): que el usuario no crea que perdió sus datos. */
export const textoCambioPais = (pais: 'CO' | 'CL', idioma: 'ES' | 'EN'): { titulo: string; texto: string } => {
  const es = idioma === 'ES';
  const nuevo = pais === 'CL' ? (es ? 'Chile 🇨🇱' : 'Chile 🇨🇱') : (es ? 'Colombia 🇨🇴' : 'Colombia 🇨🇴');
  const otro = pais === 'CL' ? 'Colombia' : 'Chile';
  const moneda = pais === 'CL' ? 'CLP' : 'COP';
  return es
    ? { titulo: `Ahora ves ${nuevo}`, texto: `Montos en ${moneda}. Tus movimientos y sueños de ${otro} siguen guardados.` }
    : { titulo: `Now viewing ${nuevo}`, texto: `Amounts in ${moneda}. Your ${otro} transactions and dreams are still saved.` };
};
