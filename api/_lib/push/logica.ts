// Lógica pura de las notificaciones push (sin red ni Firebase) para poder probarla.
import { createHash } from 'node:crypto';
import {
  evaluarAlertasPresupuesto,
  podarAlertas,
  registrarAlertas,
  sanearAlertas,
  sanearPresupuestos,
  type AlertaPresupuesto,
} from '../../../src/presupuestos.js';
import { mensajeAlerta, type Idioma } from '../../../src/presupuestosTextos.js';
import type { Transaccion } from '../../../src/types.js';

export const COLECCION_SUSCRIPCIONES = 'pushSuscripciones';
/** Campo (junto a `alertasPresupuesto`) con alertas que la app no pudo mostrar y debe entregar el servidor. */
export const CAMPO_PENDIENTES = 'alertasPendientesPush';
export const CAMPO_ALERTAS = 'alertasPresupuesto';

// ---------------------------------------------------------------------------
// Suscripciones
// ---------------------------------------------------------------------------

export interface SuscripcionPush {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface DocSuscripcion extends SuscripcionPush {
  uid: string;
  idioma: Idioma;
  ocultarMontos: boolean;
  creadaEn: string;
  actualizadaEn: string;
}

const BASE64URL = /^[A-Za-z0-9_-]+=*$/;

/** Valida el cuerpo de /api/push/subscribe. Devuelve el error en español o los datos limpios. */
export const validarSuscripcion = (
  body: unknown
): { ok: true; suscripcion: SuscripcionPush; idioma: Idioma; ocultarMontos: boolean } | { ok: false; error: string } => {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, any>;
  const s = b.subscription;
  if (!s || typeof s !== 'object') return { ok: false, error: 'Falta la suscripción' };
  const endpoint = s.endpoint;
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return { ok: false, error: 'Endpoint inválido' };
  let url: URL;
  try { url = new URL(endpoint); } catch { return { ok: false, error: 'Endpoint inválido' }; }
  if (url.protocol !== 'https:') return { ok: false, error: 'Endpoint inválido' };
  const p256dh = s.keys?.p256dh;
  const auth = s.keys?.auth;
  if (typeof p256dh !== 'string' || !BASE64URL.test(p256dh) || p256dh.length < 40 || p256dh.length > 200) {
    return { ok: false, error: 'Llave p256dh inválida' };
  }
  if (typeof auth !== 'string' || !BASE64URL.test(auth) || auth.length < 8 || auth.length > 100) {
    return { ok: false, error: 'Llave auth inválida' };
  }
  return {
    ok: true,
    suscripcion: { endpoint, keys: { p256dh, auth } },
    idioma: b.idioma === 'EN' ? 'EN' : 'ES',
    ocultarMontos: b.ocultarMontos !== false, // por defecto oculta montos (pantalla bloqueada)
  };
};

/** Id del documento de una suscripción: hash del endpoint (evita duplicados y no expone la URL en el id). */
export const idSuscripcion = (endpoint: string): string =>
  createHash('sha256').update(endpoint).digest('hex').slice(0, 40);

// ---------------------------------------------------------------------------
// Qué enviar por cada documento de datos (users/{uid} o users/{uid}/paises/{CO|CL})
// ---------------------------------------------------------------------------

export interface PlanDocumento {
  /** Alertas a notificar (una por presupuesto: el umbral más alto). */
  alertas: AlertaPresupuesto[];
  /** Cambios a guardar en el mismo documento (en la transacción), o null si no hay cambios. */
  actualizacion: { [CAMPO_ALERTAS]: string[]; [CAMPO_PENDIENTES]: string[] } | null;
}

const transaccionesDe = (raw: unknown): Transaccion[] =>
  Array.isArray(raw)
    ? raw.filter(t => t && typeof t === 'object').map((t: any) => ({ ...t, monto: Math.abs(Number(t.monto) || 0) }))
    : [];

/**
 * Decide qué alertas mandar por push para un documento y cómo dejarlo marcado.
 *
 * Coordinación con la app (para no avisar dos veces):
 * - `alertasPresupuesto` = umbrales ya registrados por la app (mostrados, sembrados o ya enviados por push).
 *   El servidor solo avisa de umbrales que NO estén ahí (cruces que la app nunca evaluó) y los registra.
 * - `alertasPendientesPush` = umbrales que la app registró pero NO pudo mostrar (app en segundo plano y sin
 *   notificación local). El servidor los entrega si el presupuesto sigue en ese nivel y los quita de la lista.
 * Esto se ejecuta dentro de una transacción: dos ejecuciones simultáneas no pueden enviar la misma alerta.
 */
export const planificarDocumento = (data: Record<string, any> | undefined, hoy: Date): PlanDocumento => {
  if (!data) return { alertas: [], actualizacion: null };
  const presupuestos = sanearPresupuestos(data.presupuestos);
  const previas = sanearAlertas(data[CAMPO_ALERTAS]);
  const pendientes = sanearAlertas(data[CAMPO_PENDIENTES]);
  if (presupuestos.length === 0) {
    return { alertas: [], actualizacion: pendientes.length > 0 ? { [CAMPO_ALERTAS]: previas, [CAMPO_PENDIENTES]: [] } : null };
  }
  const transacciones = transaccionesDe(data.transacciones);
  const setPendientes = new Set(pendientes);
  const sinPendientes = previas.filter(c => !setPendientes.has(c));
  const monedas = [...new Set(presupuestos.map(p => p.moneda))];

  const porClave = new Map<string, AlertaPresupuesto>();
  let registradas = previas;
  for (const moneda of monedas) {
    // 1) Cruces que la app nunca registró.
    const nuevas = evaluarAlertasPresupuesto(presupuestos, transacciones, moneda, registradas, hoy);
    for (const a of nuevas.alertas) porClave.set(a.clave, a);
    registradas = registrarAlertas(registradas, nuevas.clavesAlcanzadas);
    // 2) Pendientes que la app no pudo mostrar (siguen vigentes: mismo mes y mismo nivel).
    if (setPendientes.size > 0) {
      const vigentes = evaluarAlertasPresupuesto(presupuestos, transacciones, moneda, sinPendientes, hoy);
      for (const a of vigentes.alertas) if (setPendientes.has(a.clave)) porClave.set(a.clave, a);
    }
  }
  // Una sola alerta por presupuesto (si hay 80% y 100% del mismo, solo la de 100%).
  const porPresupuesto = new Map<string, AlertaPresupuesto>();
  for (const a of porClave.values()) {
    const id = a.clave.split('|').slice(0, 3).join('|');
    const actual = porPresupuesto.get(id);
    if (!actual || a.umbral > actual.umbral) porPresupuesto.set(id, a);
  }
  const alertas = [...porPresupuesto.values()].sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'excedido' ? -1 : 1));
  const finales = podarAlertas(registradas, hoy);
  const cambio = finales.length !== previas.length || finales.some((c, i) => c !== previas[i]) || pendientes.length > 0;
  return {
    alertas,
    actualizacion: cambio ? { [CAMPO_ALERTAS]: finales, [CAMPO_PENDIENTES]: [] } : null,
  };
};

// ---------------------------------------------------------------------------
// Contenido de la notificación
// ---------------------------------------------------------------------------

export interface PayloadPush {
  titulo: string;
  cuerpo: string;
  tag: string;
  url: string;
  clave: string;
  lang: 'es' | 'en';
}

/** Mismo texto y misma etiqueta que la notificación local (así el sistema no muestra dos iguales). */
export const payloadDeAlerta = (alerta: AlertaPresupuesto, idioma: Idioma, ocultarMontos: boolean): PayloadPush => {
  const { titulo, detalle } = mensajeAlerta(alerta, idioma, { ocultar: ocultarMontos });
  return {
    titulo,
    cuerpo: detalle,
    tag: `findream-presupuesto-${alerta.clave}`,
    url: '/?abrir=balance',
    clave: alerta.clave,
    lang: idioma === 'EN' ? 'en' : 'es',
  };
};

/** Compara el secreto del cron en tiempo constante. */
export const secretoValido = (cabecera: string | undefined, secreto: string | null): boolean => {
  if (!secreto || !cabecera) return false;
  const esperado = Buffer.from(`Bearer ${secreto}`);
  const recibido = Buffer.from(cabecera);
  if (esperado.length !== recibido.length) return false;
  let diff = 0;
  for (let i = 0; i < esperado.length; i++) diff |= esperado[i] ^ recibido[i];
  return diff === 0;
};
