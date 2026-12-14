// «Reportar un problema»: validación, límite diario, guardado y reenvío a un webhook (sin dependencias de Vercel).
// El endpoint (api/soporte/reportar.ts) solo conecta esto con la guardia de sesión y Firestore.
import { randomInt } from 'node:crypto';
import {
  LIMITE_DIARIO_REPORTES,
  MAX_DESCRIPCION,
  TIPOS_REPORTE,
  type IdiomaReporte,
  type PaisReporte,
  type TipoReporte,
} from '../../../src/soporte.js';
import { fechaBogota } from '../cupoDiario.js';

export const COLECCION_SOPORTE = 'soporte';
/** Contador por usuario y día: soporteLimites/{uid}_{AAAA-MM-DD Bogotá}. Solo lo toca el servidor. */
export const COLECCION_LIMITES_SOPORTE = 'soporteLimites';
export const TIMEOUT_WEBHOOK_MS = 5000;
export const MAX_AGENTE = 300;

export const MENSAJES = {
  descripcionVacia: { ES: 'Escribe qué pasó.', EN: 'Tell us what happened.' },
  descripcionLarga: {
    ES: `El mensaje es muy largo (máximo ${MAX_DESCRIPCION} caracteres).`,
    EN: `The message is too long (up to ${MAX_DESCRIPCION} characters).`,
  },
  tipoInvalido: { ES: 'Elige el tipo de reporte.', EN: 'Choose the report type.' },
  cuerpoInvalido: { ES: 'Solicitud no válida.', EN: 'Invalid request.' },
  limiteDiario: {
    ES: 'Ya enviaste varios reportes hoy. Podrás enviar otro mañana.',
    EN: "You've already sent several reports today. You can send another tomorrow.",
  },
  noDisponible: {
    ES: 'No pudimos recibir tu reporte por ahora. Inténtalo de nuevo en unos minutos.',
    EN: "We couldn't receive your report right now. Try again in a few minutes.",
  },
} as const;

// ---- Limpieza de texto ----
// Quita etiquetas HTML, caracteres de control (menos salto de línea y tabulación) y espacios de más.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

export const limpiarTexto = (valor: unknown, max: number): string => {
  if (typeof valor !== 'string') return '';
  let s = valor.normalize('NFC').replace(/\r\n?/g, '\n').replace(CONTROL, '');
  s = s.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<\/?[a-zA-Z!][^<>]*>/g, '');
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return Array.from(s).slice(0, max).join('');
};

const textoUnaLinea = (valor: unknown, max: number): string => limpiarTexto(valor, max).replace(/\s+/g, ' ').trim();

// ---- Validación ----
export interface DatosReporte {
  tipo: TipoReporte;
  descripcion: string;
  contactoPorCorreo: boolean;
  pantalla: string;
  idioma: IdiomaReporte;
  version: string;
  pais: PaisReporte;
}

export type ErrorValidacion = 'cuerpo_invalido' | 'tipo_invalido' | 'descripcion_vacia' | 'descripcion_larga';
export type ResultadoValidacion = { ok: true; datos: DatosReporte } | { ok: false; code: ErrorValidacion; mensaje: { ES: string; EN: string } };

const PANTALLA_OK = /^[A-Za-z0-9_\-./]{1,40}$/;
const VERSION_OK = /^[A-Za-z0-9_.\-+]{1,40}$/;

/**
 * Valida y limpia el cuerpo. Tipo y descripción son obligatorios (400 si faltan o no sirven); el contexto técnico
 * (pantalla, idioma, versión, país) nunca hace fallar el reporte: lo que no sea válido se reemplaza por un valor neutro.
 */
export const validarSolicitud = (cuerpo: unknown): ResultadoValidacion => {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return { ok: false, code: 'cuerpo_invalido', mensaje: MENSAJES.cuerpoInvalido };
  }
  const c = cuerpo as Record<string, unknown>;
  if (typeof c.tipo !== 'string' || !(TIPOS_REPORTE as readonly string[]).includes(c.tipo)) {
    return { ok: false, code: 'tipo_invalido', mensaje: MENSAJES.tipoInvalido };
  }
  if (typeof c.descripcion !== 'string') {
    return { ok: false, code: 'descripcion_vacia', mensaje: MENSAJES.descripcionVacia };
  }
  // Se mide antes de limpiar: un mensaje demasiado largo se rechaza, no se corta en silencio.
  if (Array.from(c.descripcion.trim()).length > MAX_DESCRIPCION) {
    return { ok: false, code: 'descripcion_larga', mensaje: MENSAJES.descripcionLarga };
  }
  const descripcion = limpiarTexto(c.descripcion, MAX_DESCRIPCION);
  if (!descripcion) return { ok: false, code: 'descripcion_vacia', mensaje: MENSAJES.descripcionVacia };

  const pantalla = typeof c.pantalla === 'string' && PANTALLA_OK.test(c.pantalla.trim()) ? c.pantalla.trim() : 'desconocida';
  const version = typeof c.version === 'string' && VERSION_OK.test(c.version.trim()) ? c.version.trim() : 'desconocida';
  return {
    ok: true,
    datos: {
      tipo: c.tipo as TipoReporte,
      descripcion,
      contactoPorCorreo: c.contactoPorCorreo === true,
      pantalla,
      idioma: c.idioma === 'EN' ? 'EN' : 'ES',
      version,
      pais: c.pais === 'CL' ? 'CL' : 'CO',
    },
  };
};

// ---- Documento ----
export interface DocReporte {
  id: string;
  uid: string;
  tipo: TipoReporte;
  descripcion: string;
  pantalla: string;
  idioma: IdiomaReporte;
  version: string;
  pais: PaisReporte;
  moneda: 'COP' | 'CLP';
  agente: string;
  /** Hora de Bogotá, ISO con -05:00. */
  fecha: string;
  /** Instante en UTC (ISO). */
  creadoEn: string;
  /** Correo de la sesión, solo si el usuario marcó la casilla; si no, null. */
  contacto: string | null;
  estado: 'nuevo';
}

const ALFABETO_ID = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const generarIdReporte = (): string => {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALFABETO_ID[randomInt(ALFABETO_ID.length)];
  return `SOP-${s}`;
};

/** 2026-12-14T09:46:00-05:00 */
export const fechaBogotaIso = (d: Date): string => new Date(d.getTime() - 5 * 3600_000).toISOString().slice(0, 19) + '-05:00';

export const construirDocumento = (
  datos: DatosReporte,
  usuario: { uid: string; email?: string },
  contexto: { id: string; ahora: Date; agente: unknown }
): DocReporte => ({
  id: contexto.id,
  uid: usuario.uid,
  tipo: datos.tipo,
  descripcion: datos.descripcion,
  pantalla: datos.pantalla,
  idioma: datos.idioma,
  version: datos.version,
  pais: datos.pais,
  moneda: datos.pais === 'CL' ? 'CLP' : 'COP',
  agente: textoUnaLinea(contexto.agente, MAX_AGENTE),
  fecha: fechaBogotaIso(contexto.ahora),
  creadoEn: contexto.ahora.toISOString(),
  // El correo sale del ID token verificado, nunca del cuerpo de la petición.
  contacto: datos.contactoPorCorreo && usuario.email ? usuario.email : null,
  estado: 'nuevo',
});

// ---- Almacén ----
export type ResultadoGuardado = { ok: true; usado: number } | { ok: false; usado: number };
export type EstadoReenvio = 'omitido' | 'ok' | 'fallo';

export interface AlmacenSoporte {
  /** Transacción: si el usuario ya llegó al límite del día no guarda; si no, crea soporte/{id} y suma al contador. */
  guardar(doc: DocReporte, fechaDia: string, limite: number): Promise<ResultadoGuardado>;
  /** Anota cómo fue el reenvío al webhook (best-effort). */
  marcarReenvio(id: string, estado: EstadoReenvio, en: Date): Promise<void>;
}

// Respaldo en memoria (previews y desarrollo sin credenciales de Google): por instancia, no persiste el reporte.
const contadores = new Map<string, number>();
export const _vaciarMemoriaSoporte = () => contadores.clear();

export const almacenEnMemoria = (): AlmacenSoporte => ({
  guardar: async (doc, fechaDia, limite) => {
    if (contadores.size > 5000) {
      for (const k of contadores.keys()) if (!k.startsWith(fechaDia)) contadores.delete(k);
    }
    const k = `${fechaDia}|${doc.uid}`;
    const usado = contadores.get(k) ?? 0;
    if (usado >= limite) return { ok: false, usado };
    contadores.set(k, usado + 1);
    return { ok: true, usado: usado + 1 };
  },
  marcarReenvio: async () => {},
});

// ---- Webhook ----
export interface PayloadWebhook {
  id: string;
  tipo: TipoReporte;
  descripcion: string;
  pantalla: string;
  idioma: IdiomaReporte;
  version: string;
  pais: PaisReporte;
  fecha: string;
  contacto: string | null;
  uid: string;
  /** Extras (no personales): moneda del país y user agent. */
  moneda: 'COP' | 'CLP';
  agente: string;
}

export const payloadWebhook = (d: DocReporte): PayloadWebhook => ({
  id: d.id,
  tipo: d.tipo,
  descripcion: d.descripcion,
  pantalla: d.pantalla,
  idioma: d.idioma,
  version: d.version,
  pais: d.pais,
  fecha: d.fecha,
  contacto: d.contacto,
  uid: d.uid,
  moneda: d.moneda,
  agente: d.agente,
});

type FetchLike = (url: string, init: any) => Promise<{ status: number }>;

const urlWebhookValida = (valor: string): URL | null => {
  try {
    const u = new URL(valor);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u;
  } catch { /* URL mal escrita */ }
  return null;
};

/**
 * Reenvía el reporte si existen SOPORTE_WEBHOOK_URL y SOPORTE_WEBHOOK_SECRET. Sin ellas se omite en silencio (solo un
 * log). Nunca lanza: un fallo del webhook no puede hacer fallar la petición del usuario. El secreto y la URL (que
 * podría llevar un token) no se escriben en los logs.
 */
export const reenviarAWebhook = async (
  doc: DocReporte,
  env: Record<string, string | undefined>,
  fetchFn: FetchLike,
  timeoutMs = TIMEOUT_WEBHOOK_MS
): Promise<EstadoReenvio> => {
  const urlTexto = env.SOPORTE_WEBHOOK_URL?.trim();
  const secreto = env.SOPORTE_WEBHOOK_SECRET?.trim();
  if (!urlTexto || !secreto) {
    console.log('[soporte] webhook no configurado: reenvío omitido');
    return 'omitido';
  }
  const url = urlWebhookValida(urlTexto);
  if (!url) {
    console.warn('[soporte] SOPORTE_WEBHOOK_URL no es una URL https válida: reenvío omitido');
    return 'omitido';
  }
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), timeoutMs);
  try {
    const r = await fetchFn(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secreto}` },
      body: JSON.stringify(payloadWebhook(doc)),
      redirect: 'manual',
      signal: control.signal,
    });
    if (r.status >= 200 && r.status < 300) {
      console.log(`[soporte] reenvío ok (${r.status}) id=${doc.id}`);
      return 'ok';
    }
    console.warn(`[soporte] reenvío falló: el webhook respondió ${r.status} id=${doc.id}`);
    return 'fallo';
  } catch (e: any) {
    console.warn(`[soporte] reenvío falló: ${e?.name === 'AbortError' ? 'tiempo agotado' : e?.cause?.code ?? e?.name ?? 'error de red'} id=${doc.id}`);
    return 'fallo';
  } finally {
    clearTimeout(temporizador);
  }
};

// ---- Caso de uso ----
export interface DepsSoporte {
  /** Almacén real de Firestore, o null si el entorno no tiene credenciales (previews, desarrollo). */
  almacen: () => Promise<AlmacenSoporte | null>;
  ahora: () => Date;
  env: Record<string, string | undefined>;
  fetch: FetchLike;
  generarId: () => string;
}

export interface RespuestaSoporte {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Procesa un reporte de un usuario ya autenticado: valida, aplica el límite diario, guarda y reenvía.
 * Sin credenciales de Firestore usa el respaldo en memoria (el reporte no se persiste, solo se reenvía y se registra
 * en el log). Si Firestore falla responde 503: es mejor que el usuario reintente a perder el reporte sin avisarle.
 */
export const procesarReporte = async (
  deps: DepsSoporte,
  usuario: { uid: string; email?: string },
  cuerpo: unknown,
  agente: unknown
): Promise<RespuestaSoporte> => {
  const v = validarSolicitud(cuerpo);
  if (v.ok === false) {
    return { status: 400, body: { ok: false, code: v.code, error: v.mensaje.ES, mensaje: v.mensaje } };
  }

  const ahora = deps.ahora();
  const doc = construirDocumento(v.datos, usuario, { id: deps.generarId(), ahora, agente });
  const fechaDia = fechaBogota(ahora);

  let almacen: AlmacenSoporte;
  let guardado: ResultadoGuardado;
  try {
    const real = await deps.almacen();
    if (!real) console.warn('[soporte] sin credenciales de Firestore: el reporte no se guarda (respaldo en memoria)');
    almacen = real ?? almacenEnMemoria();
    guardado = await almacen.guardar(doc, fechaDia, LIMITE_DIARIO_REPORTES);
  } catch (e: any) {
    console.error('[soporte] no se pudo guardar el reporte:', e?.message ?? e);
    return { status: 503, body: { ok: false, code: 'soporte_no_disponible', error: MENSAJES.noDisponible.ES, mensaje: MENSAJES.noDisponible } };
  }
  if (!guardado.ok) {
    return {
      status: 429,
      body: {
        ok: false,
        code: 'limite_diario',
        error: MENSAJES.limiteDiario.ES,
        mensaje: MENSAJES.limiteDiario,
        limite: LIMITE_DIARIO_REPORTES,
        usado: guardado.usado,
      },
    };
  }

  const reenvio = await reenviarAWebhook(doc, deps.env, deps.fetch);
  if (reenvio !== 'omitido') {
    try { await almacen.marcarReenvio(doc.id, reenvio, deps.ahora()); }
    catch (e: any) { console.warn('[soporte] no se pudo anotar el reenvío:', e?.message ?? e); }
  }
  return { status: 200, body: { ok: true, id: doc.id } };
};
