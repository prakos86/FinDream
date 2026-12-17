/**
 * Escritorio (JAR-29, fase 1): la barra lateral reemplaza el «+» flotante de Recurrentes. Su entrada
 * «Agregar gasto o ingreso fijo» pide abrir el formulario de Gasto fijo / Ingreso fijo aunque la sección
 * Recurrentes todavía no esté montada: el pedido queda pendiente hasta que GastosRecurrentes lo toma.
 */
import type { TipoMovimiento } from './types';

export const EVENTO_NUEVO_RECURRENTE = 'findream:nuevo-recurrente';

let pendiente: TipoMovimiento | null = null;

/** Deja el pedido pendiente y avisa a la sección si ya está montada. */
export function pedirNuevoRecurrente(tipo: TipoMovimiento): void {
  pendiente = tipo;
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENTO_NUEVO_RECURRENTE));
  }
}

/** Devuelve el pedido pendiente (si hay) y lo borra: cada pedido abre el formulario una sola vez. */
export function tomarPedidoRecurrente(): TipoMovimiento | null {
  const tipo = pendiente;
  pendiente = null;
  return tipo;
}
