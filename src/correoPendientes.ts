// Bandeja «Por confirmar» de la carga automática desde el correo (Beta).
//
// Modelo de datos (Firestore):
// - users/{uid}/correoPendientes/{id}: un aviso leído que espera la confirmación del usuario. Lo CREA solo el
//   servidor (el futuro worker de correo, con credenciales de administrador). El dueño puede leerlo, listarlo
//   y borrarlo (confirmar o descartar). Nadie puede crearlo ni cambiarlo desde el cliente (firestore.rules).
// - users/{uid}/correoConfig/ajustes: { activa: boolean, actualizadaEn }. Preferencia de activación, apagada si no
//   existe. El dueño la lee y la escribe. Se guarda aparte del documento principal para no tocar su sincronización.
// - users/{uid}/correoFormatos/{id}: formatos candidatos anonimizados de avisos «no reconocido», para que Prakash
//   los revise y los convierta en plantillas. Solo los escribe y lee el servidor; ningún cliente los ve.
//
// Al confirmar, el movimiento se agrega al arreglo `transacciones` del país desde el cliente, igual que un
// movimiento manual, y el pendiente se borra.

import type { Transaccion, TipoMovimiento } from './types';
import type { MarcaCorreo, MonedaCorreo, MovimientoCorreo, PaisCorreo, SubtipoCorreo } from './correoBancos';
import { esMovimientoDuplicado } from './importacion';
import { categoriaPorPalabras } from './categoriasPalabras';

export const COLECCION_PENDIENTES = 'correoPendientes';
export const COLECCION_CONFIG = 'correoConfig';
export const DOC_AJUSTES = 'ajustes';
export const COLECCION_FORMATOS = 'correoFormatos';

export interface PendienteCorreo {
  id: string;
  /** true si una plantilla leyó el aviso; false = «no reconocido». */
  reconocido: boolean;
  pais: PaisCorreo;
  /** ISO del momento en que llegó el correo. */
  recibidoEn: string;
  banco?: string;
  plantilla?: string;
  /** Dominio del remitente (sin la parte local), para mostrar en «no reconocido». */
  remitenteDominio?: string;
  tipo?: TipoMovimiento;
  subtipo?: SubtipoCorreo;
  monto?: number;
  moneda?: MonedaCorreo;
  descripcion?: string;
  /** YYYY-MM-DD */
  fecha?: string;
  hora?: string;
  ultimos4?: string;
  marcas: MarcaCorreo[];
}

const MARCAS: MarcaCorreo[] = ['pago_tarjeta', 'posible_cuenta_propia', 'monto_en_otra_moneda', 'posible_duplicado'];
const SUBTIPOS: SubtipoCorreo[] = ['compra', 'transferencia_enviada', 'transferencia_recibida', 'pago_tarjeta', 'pago_servicio', 'retiro'];
const texto = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** Convierte un documento de Firestore en un pendiente; null si no sirve. */
export const pendienteDesdeDoc = (id: string, d: Record<string, unknown> | undefined): PendienteCorreo | null => {
  if (!d) return null;
  const pais = d.pais === 'CL' ? 'CL' : d.pais === 'CO' ? 'CO' : null;
  if (!pais) return null;
  const recibido = typeof d.recibidoEn === 'string' ? d.recibidoEn
    : d.recibidoEn && typeof (d.recibidoEn as any).toDate === 'function' ? (d.recibidoEn as any).toDate().toISOString()
    : '';
  const monto = typeof d.monto === 'number' && isFinite(d.monto) && d.monto > 0 ? d.monto : undefined;
  const moneda = d.moneda === 'COP' || d.moneda === 'CLP' || d.moneda === 'USD' ? d.moneda : undefined;
  const tipo = d.tipo === 'Gasto' || d.tipo === 'Ingreso' ? d.tipo : undefined;
  const p: PendienteCorreo = {
    id,
    reconocido: d.reconocido === true && monto !== undefined && !!tipo,
    pais,
    recibidoEn: recibido,
    banco: texto(d.banco, 60),
    plantilla: texto(d.plantilla, 80),
    remitenteDominio: texto(d.remitenteDominio, 120),
    tipo,
    subtipo: SUBTIPOS.includes(d.subtipo as SubtipoCorreo) ? (d.subtipo as SubtipoCorreo) : undefined,
    monto,
    moneda,
    descripcion: texto(d.descripcion),
    fecha: typeof d.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? d.fecha : undefined,
    hora: typeof d.hora === 'string' && /^\d{2}:\d{2}$/.test(d.hora) ? d.hora : undefined,
    ultimos4: typeof d.ultimos4 === 'string' && /^\d{3,4}$/.test(d.ultimos4) ? d.ultimos4 : undefined,
    marcas: Array.isArray(d.marcas) ? (d.marcas.filter(m => MARCAS.includes(m)) as MarcaCorreo[]) : [],
  };
  for (const k of Object.keys(p) as (keyof PendienteCorreo)[]) if (p[k] === undefined) delete p[k];
  return p;
};

/** Documento de pendiente a partir de lo que leyó el parser (lo usará el worker de correo). */
export const pendienteDesdeMovimiento = (m: MovimientoCorreo, recibidoEn: string, remitenteDominio?: string): Omit<PendienteCorreo, 'id'> => ({
  reconocido: true,
  pais: m.pais,
  recibidoEn,
  banco: m.banco,
  plantilla: m.plantilla,
  ...(remitenteDominio ? { remitenteDominio } : {}),
  tipo: m.tipo,
  subtipo: m.subtipo,
  monto: m.monto,
  moneda: m.moneda,
  descripcion: m.descripcion,
  fecha: m.fecha,
  ...(m.hora ? { hora: m.hora } : {}),
  ...(m.ultimos4 ? { ultimos4: m.ultimos4 } : {}),
  marcas: [...m.marcas],
});

/** Orden de la bandeja: primero los más recientes. */
export const ordenarPendientes = (lista: PendienteCorreo[]): PendienteCorreo[] =>
  [...lista].sort((a, b) => (b.fecha || b.recibidoEn.slice(0, 10)).localeCompare(a.fecha || a.recibidoEn.slice(0, 10))
    || b.recibidoEn.localeCompare(a.recibidoEn));

export const monedaDelPais = (pais: PaisCorreo): MonedaCorreo => (pais === 'CL' ? 'CLP' : 'COP');

/** Datos que el usuario confirma (o corrige) antes de guardar. */
export interface ConfirmacionPendiente {
  tipo: TipoMovimiento;
  monto: number;
  fecha: string;
  descripcion: string;
  categoria?: string;
}

/** Valores iniciales del formulario de confirmación. */
export const confirmacionInicial = (p: PendienteCorreo): ConfirmacionPendiente => {
  const otraMoneda = p.marcas.includes('monto_en_otra_moneda') || (p.moneda !== undefined && p.moneda !== monedaDelPais(p.pais));
  const tipo: TipoMovimiento = p.tipo ?? 'Gasto';
  const descripcion = p.descripcion ?? '';
  return {
    tipo,
    // Si el monto viene en otra moneda, el usuario escribe el monto en la moneda del país.
    monto: otraMoneda ? 0 : p.monto ?? 0,
    fecha: p.fecha || p.recibidoEn.slice(0, 10),
    descripcion,
    categoria: tipo === 'Gasto' ? categoriaPorPalabras(descripcion) : undefined,
  };
};

export const confirmacionValida = (c: ConfirmacionPendiente): boolean =>
  isFinite(c.monto) && c.monto > 0 && /^\d{4}-\d{2}-\d{2}$/.test(c.fecha) && c.descripcion.trim().length > 0;

/** Movimiento nuevo a partir de un pendiente confirmado. */
export const transaccionDesdePendiente = (
  p: PendienteCorreo,
  c: ConfirmacionPendiente,
  id: string = 'correo-' + p.id,
): Transaccion => {
  const t: Transaccion = {
    id,
    tipo: c.tipo,
    monto: c.monto,
    fecha: c.fecha,
    descripcion: c.descripcion.trim(),
    paisMoneda: monedaDelPais(p.pais) as 'CLP' | 'COP',
  };
  if (c.tipo === 'Gasto') t.categoria = c.categoria || categoriaPorPalabras(c.descripcion);
  if (p.subtipo === 'pago_tarjeta') t.formaPago = 'Tarjeta de Crédito';
  return t;
};

/** Marcas a mostrar, agregando «posible_duplicado» si ya existe un movimiento parecido. */
export const marcasConDuplicado = (p: PendienteCorreo, existentes: Transaccion[]): MarcaCorreo[] => {
  const marcas: MarcaCorreo[] = p.marcas.filter(m => m !== 'posible_duplicado');
  if (p.reconocido && p.monto && p.tipo) {
    const otraMoneda = p.marcas.includes('monto_en_otra_moneda');
    if (!otraMoneda) {
      const candidato: Transaccion = {
        id: 'x', tipo: p.tipo, monto: p.monto, fecha: p.fecha || p.recibidoEn.slice(0, 10),
        descripcion: p.descripcion ?? '', paisMoneda: monedaDelPais(p.pais) as 'CLP' | 'COP',
      };
      if (existentes.some(e => esMovimientoDuplicado(candidato, e))) marcas.push('posible_duplicado');
    }
  }
  return marcas;
};

/** Preferencia de activación: apagada si el documento no existe o no dice lo contrario. */
export const cargaCorreoActiva = (ajustes: Record<string, unknown> | undefined | null): boolean =>
  !!ajustes && ajustes.activa === true;

export const rutasCorreoUsuario = (uid: string): { pendientes: string[]; ajustes: string[] } => ({
  pendientes: ['users', uid, COLECCION_PENDIENTES],
  ajustes: ['users', uid, COLECCION_CONFIG, DOC_AJUSTES],
});
