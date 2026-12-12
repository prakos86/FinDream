/**
 * Pestaña de entrada según la visita (Prakash, 12 dic):
 * - La PRIMERA entrada (cuenta nueva, o cuenta sin datos que todavía no vio Mi Ruta) abre Mi Ruta («Inicio»).
 * - Desde la entrada siguiente (otra carga, recarga o inicio de sesión) se abre Movimientos.
 * - Una cuenta que ya tiene datos y todavía no tiene la marca va directo a Movimientos.
 * La marca vive en users/{uid}.miRutaVista (vale en todos los dispositivos) y se copia en localStorage
 * para decidir sin esperar a la nube.
 */
import type { Pestana } from './navegacion';

export const CAMPO_MI_RUTA_VISTA = 'miRutaVista';
export const claveMiRutaVista = (uid: string): string => 'findream_mi_ruta_vista_v1_' + uid;

export type PestanaEntrada = Extract<Pestana, 'ruta' | 'finance'>;

export interface EstadoEntrada {
  /** Marca local o en Firestore de que ya se decidió la entrada de este usuario. */
  yaVista: boolean;
  /** La cuenta ya tiene movimientos, sueños u otros datos (en cualquier país). */
  tieneDatos: boolean;
}

export const decidirPestanaEntrada = (e: EstadoEntrada): PestanaEntrada =>
  !e.yaVista && !e.tieneDatos ? 'ruta' : 'finance';

const lista = (v: unknown): number => (Array.isArray(v) ? v.length : 0);

/** ¿Hay datos guardados en un documento de usuario o de país? */
export const documentoTieneDatos = (d: any): boolean =>
  Boolean(d) && ['transacciones', 'suenos', 'gastosRecurrentes', 'suscripciones', 'productos', 'portafolios', 'presupuestos']
    .some(k => lista(d[k]) > 0);
