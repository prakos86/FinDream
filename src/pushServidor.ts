/**
 * Suscripción Web Push del navegador para que el servidor (cron diario) pueda avisar con la app cerrada.
 *
 * - Necesita la llave pública VAPID en `VITE_VAPID_PUBLIC_KEY` (se incrusta al compilar). Sin ella, o si el
 *   navegador no tiene PushManager, o si el servidor responde que push no está configurado, todo queda en
 *   notificaciones locales (como antes) sin errores visibles.
 * - Las funciones reciben sus dependencias para poder probarlas sin navegador.
 */
import type { Idioma } from './presupuestosTextos';

export type EstadoPush = 'activo' | 'sin-llave' | 'no-soportado' | 'servidor-no-configurado' | 'error' | 'inactivo';

export interface SuscripcionNavegador {
  endpoint: string;
  toJSON: () => { endpoint?: string; keys?: Record<string, string> };
  unsubscribe: () => Promise<boolean>;
}

export interface PushManagerLike {
  getSubscription: () => Promise<SuscripcionNavegador | null>;
  subscribe: (o: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => Promise<SuscripcionNavegador>;
}

export interface DepsPush {
  clavePublica: string | undefined;
  /** PushManager del service worker listo, o null si no hay soporte. */
  pushManager: () => Promise<PushManagerLike | null>;
  /** fetch con el ID token (apiFetch). */
  api: (ruta: string, cuerpo: unknown) => Promise<{ status: number; json: () => Promise<any> }>;
}

/** Llave VAPID en base64url -> bytes (formato que pide pushManager.subscribe). */
export const base64UrlABytes = (b64: string): Uint8Array => {
  const relleno = '='.repeat((4 - (b64.length % 4)) % 4);
  const base64 = (b64 + relleno).replace(/-/g, '+').replace(/_/g, '/');
  const bin = typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('binary');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** Llave pública válida (65 bytes, punto P-256 sin comprimir). */
export const clavePublicaValida = (clave: string | undefined): clave is string => {
  if (!clave || !/^[A-Za-z0-9_-]+$/.test(clave)) return false;
  try {
    const b = base64UrlABytes(clave);
    return b.length === 65 && b[0] === 4;
  } catch { return false; }
};

/**
 * Crea (o reutiliza) la suscripción del navegador y la registra en el servidor.
 * Llamar después de que el usuario dio permiso de notificaciones.
 */
export const sincronizarPush = async (
  deps: DepsPush,
  preferencias: { idioma: Idioma; ocultarMontos: boolean }
): Promise<EstadoPush> => {
  if (!clavePublicaValida(deps.clavePublica)) return 'sin-llave';
  let pm: PushManagerLike | null = null;
  try { pm = await deps.pushManager(); } catch { pm = null; }
  if (!pm) return 'no-soportado';
  try {
    const sub = (await pm.getSubscription()) ?? await pm.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlABytes(deps.clavePublica),
    });
    const r = await deps.api('/api/push/subscribe', { subscription: sub.toJSON(), ...preferencias });
    if (r.status === 200) {
      // Solo cuenta como activo si el servidor confirma {ok:true} (QA #24: un 500 o un cuerpo raro pasaba en silencio)
      let cuerpo: any = null;
      try { cuerpo = await r.json(); } catch { cuerpo = null; }
      return cuerpo && cuerpo.ok === true ? 'activo' : 'error';
    }
    if (r.status === 503) return 'servidor-no-configurado';
    return 'error';
  } catch {
    return 'error';
  }
};

/** Quita la suscripción del servidor y del navegador (al desactivar las notificaciones). */
export const darDeBajaPush = async (deps: Pick<DepsPush, 'pushManager' | 'api'>): Promise<void> => {
  try {
    const pm = await deps.pushManager();
    const sub = pm ? await pm.getSubscription() : null;
    if (!sub) return;
    try { await deps.api('/api/push/unsubscribe', { endpoint: sub.endpoint }); } catch { /* el cron limpia las expiradas */ }
    await sub.unsubscribe();
  } catch { /* nada que hacer */ }
};

/** Dependencias reales del navegador. */
export const depsPushNavegador = (): DepsPush => ({
  clavePublica: (import.meta as any).env?.VITE_VAPID_PUBLIC_KEY,
  pushManager: async () => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    const reg = await navigator.serviceWorker.ready;
    return ((reg as any).pushManager as PushManagerLike | undefined) ?? null;
  },
  api: async (ruta, cuerpo) => {
    const { apiFetch } = await import('./apiClient');
    const r = await apiFetch(ruta, { method: 'POST', body: JSON.stringify(cuerpo) });
    return { status: r.status, json: () => r.json() };
  },
});
