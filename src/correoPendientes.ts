// Bandeja «Por confirmar» de la carga automática desde el correo (Beta).
//
// Modelo de datos (Firestore):
// - users/{uid}/correoPendientes/{id}: un aviso leído que espera la confirmación del usuario. Lo CREA solo el
//   servidor (el futuro worker de correo, con credenciales de administrador). El dueño puede leerlo, listarlo
//   y borrarlo (confirmar o descartar). Nadie puede crearlo ni cambiarlo desde el cliente (firestore.rules).
// - users/{uid}/correoConfig/ajustes: { activa, actualizadaEn, token?, verificacion?, ultimoCorreoEn? }. Preferencia de
//   activación, apagada si no existe. El dueño la lee y cambia activa/token. El token forma su dirección de reenvío
//   u-<token>@findream.app. La verificación (código y enlace de Gmail) y ultimoCorreoEn los escribe solo el worker.
// - correoTokens/{token}: { uid }. Lo crea el dueño al generar su dirección; el worker lo lee para saber de quién es un
//   correo. Ningún cliente puede leerlo.
// - Los pendientes vencen a los 30 días (expiraEn): la app oculta los vencidos.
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
  /** ISO: momento en que el pendiente vence (recibidoEn + 30 días). */
  expiraEn?: string;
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
  const aIso = (v: unknown): string | undefined => typeof v === 'string' ? v
    : v && typeof (v as any).toDate === 'function' ? (v as any).toDate().toISOString() : undefined;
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
    expiraEn: aIso(d.expiraEn),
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

// ---- Vencimiento a los 30 días -----------------------------------------------------------------

export const DIAS_VENCIMIENTO = 30;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Momento de vencimiento (ms) de un pendiente: expiraEn, o recibidoEn + 30 días si no viene. */
export const vencimientoPendiente = (p: Pick<PendienteCorreo, 'expiraEn' | 'recibidoEn'>): number | null => {
  const e = p.expiraEn ? Date.parse(p.expiraEn) : NaN;
  if (isFinite(e)) return e;
  const r = p.recibidoEn ? Date.parse(p.recibidoEn) : NaN;
  return isFinite(r) ? r + DIAS_VENCIMIENTO * DIA_MS : null;
};

export const pendienteVencido = (p: Pick<PendienteCorreo, 'expiraEn' | 'recibidoEn'>, ahora: number = Date.now()): boolean => {
  const v = vencimientoPendiente(p);
  return v !== null && v <= ahora;
};

/** Quita los pendientes vencidos sin revisar. */
export const filtrarPendientesVigentes = <T extends Pick<PendienteCorreo, 'expiraEn' | 'recibidoEn'>>(lista: T[], ahora: number = Date.now()): T[] =>
  lista.filter(p => !pendienteVencido(p, ahora));

/** Días que faltan para que venza (redondeado hacia arriba); 0 si ya venció. */
export const diasParaVencer = (p: Pick<PendienteCorreo, 'expiraEn' | 'recibidoEn'>, ahora: number = Date.now()): number => {
  const v = vencimientoPendiente(p);
  return v === null ? DIAS_VENCIMIENTO : Math.max(0, Math.ceil((v - ahora) / DIA_MS));
};

// ---- Dirección de reenvío ----------------------------------------------------------------------

export const DOMINIO_CORREO = 'findream.app';
export const COLECCION_TOKENS = 'correoTokens';
/** Token de 20 caracteres en base32 sin letras ambiguas: 100 bits. */
export const PATRON_TOKEN = /^[a-km-z2-7]{20}$/;
const ALFABETO_TOKEN = 'abcdefghijkmnopqrstuvwxyz234567';

export const tokenValido = (t: unknown): t is string => typeof t === 'string' && PATRON_TOKEN.test(t);

export const generarTokenCorreo = (aleatorio: (n: number) => Uint8Array = n => crypto.getRandomValues(new Uint8Array(n))): string => {
  const bytes = aleatorio(20);
  let out = '';
  for (let i = 0; i < 20; i++) out += ALFABETO_TOKEN[bytes[i] % ALFABETO_TOKEN.length];
  return out;
};

export const direccionReenvio = (token: string): string => 'u-' + token + '@' + DOMINIO_CORREO;

/** Token de una dirección u-<token>@findream.app (sin distinguir mayúsculas); null si no tiene ese formato. */
export const tokenDesdeDireccion = (direccion: string): string | null => {
  const correo = (direccion || '').trim().toLowerCase().replace(/^.*<|>.*$/g, '');
  const m = correo.match(/^u-([a-km-z2-7]{20})@findream\.app$/);
  return m ? m[1] : null;
};

/** Verificación de reenvío que guarda el worker (Gmail). */
export interface VerificacionReenvio {
  proveedor: 'gmail';
  codigo?: string;
  enlace?: string;
  recibidoEn?: string;
}

export interface AjustesCorreo {
  activa: boolean;
  token?: string;
  verificacion?: VerificacionReenvio;
  ultimoCorreoEn?: string;
}

const isoDe = (v: unknown): string | undefined => typeof v === 'string' ? v
  : v && typeof (v as any).toDate === 'function' ? (v as any).toDate().toISOString() : undefined;

export const ajustesDesdeDoc = (d: Record<string, unknown> | undefined | null): AjustesCorreo => {
  const a: AjustesCorreo = { activa: cargaCorreoActiva(d) };
  if (!d) return a;
  if (tokenValido(d.token)) a.token = d.token;
  const v = d.verificacion as Record<string, unknown> | undefined;
  if (v && typeof v === 'object') {
    const enlace = typeof v.enlace === 'string' && /^https:\/\/mail\.google\.com\//.test(v.enlace) ? v.enlace : undefined;
    const codigo = typeof v.codigo === 'string' && /^\d{6,12}$/.test(v.codigo) ? v.codigo : undefined;
    if (enlace || codigo) {
      a.verificacion = { proveedor: 'gmail', ...(codigo ? { codigo } : {}), ...(enlace ? { enlace } : {}) };
      const r = isoDe(v.recibidoEn);
      if (r) a.verificacion.recibidoEn = r;
    }
  }
  const u = isoDe(d.ultimoCorreoEn);
  if (u) a.ultimoCorreoEn = u;
  return a;
};
