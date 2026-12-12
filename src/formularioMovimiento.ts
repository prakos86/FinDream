import type { TipoMovimiento } from './types';

/**
 * Categoría con la que arranca un gasto nuevo. Antes era la primera de la lista
 * (Vivienda), así que un gasto sin tocar quedaba como "Gasto en Vivienda" (QA B5).
 * 'Otros' además activa la categorización automática con IA cuando hay nombre.
 */
export const CATEGORIA_POR_DEFECTO = 'Otros';

/** Descripción cuando el usuario no escribió nombre. */
export const descripcionPorDefecto = (tipo: TipoMovimiento | string, categoria?: string): string => {
  if (tipo !== 'Gasto') return 'Ingreso manual';
  if (!categoria || categoria === CATEGORIA_POR_DEFECTO) return 'Gasto sin nombre';
  return `Gasto en ${categoria}`;
};

/** Etiqueta del campo nombre según el tipo (QA B6: decía "Nombre del Gasto" también en ingresos). */
export const etiquetaNombreMovimiento = (tipo: TipoMovimiento | string, idioma: string): string => {
  const es = idioma !== 'EN';
  if (tipo === 'Ingreso') return es ? 'Nombre del ingreso' : 'Income name';
  return es ? 'Nombre del gasto' : 'Expense name';
};

/**
 * Pulsación larga en «+»: el formulario recibe `startWithVoice` y debe arrancar el dictado una sola vez
 * (no si ya se inició para esta apertura ni si ya está escuchando).
 */
export const debeIniciarDictado = (startWithVoice: boolean, yaIniciado: boolean, escuchando: boolean): boolean =>
  Boolean(startWithVoice) && !yaIniciado && !escuchando;
