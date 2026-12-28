import { iaFinnPermitida } from './consentimiento';
import { IA_CONSENT_VERSION } from './versiones';

type Resolver = (ok: boolean) => void;

let cachePermitida: boolean | null = null;
let pendiente: Promise<boolean> | null = null;
let resolverPendiente: Resolver | null = null;
const oyentes = new Set<(visible: boolean) => void>();

export const avisoIAVisible = (): boolean => resolverPendiente != null;

export const suscribirAvisoIA = (fn: (visible: boolean) => void): (() => void) => {
  oyentes.add(fn);
  fn(avisoIAVisible());
  return () => { oyentes.delete(fn); };
};

const emitir = () => { for (const fn of oyentes) fn(avisoIAVisible()); };

export const marcarIAPermitida = (v: boolean) => { cachePermitida = v; };

export const reiniciarConsentimientoIA = () => {
  cachePermitida = null;
  if (resolverPendiente) resolverPendiente(false);
  pendiente = null;
  resolverPendiente = null;
  emitir();
};

export const cargarConsentimientoIA = async (uid: string | null): Promise<boolean> => {
  if (!uid) { cachePermitida = false; return false; }
  try {
    const { leerConsentimientos } = await import('./consentimiento');
    const { featureConsents } = await leerConsentimientos(uid);
    cachePermitida = iaFinnPermitida(featureConsents);
  } catch {
    cachePermitida = false;
  }
  return cachePermitida === true;
};

/** Pide el aviso de IA si aún no está aceptado para la versión vigente. */
export const pedirConsentimientoIA = async (uid: string | null, idioma: 'ES' | 'EN'): Promise<boolean> => {
  if (cachePermitida === true) return true;
  if (uid) {
    const ok = await cargarConsentimientoIA(uid);
    if (ok) return true;
  }
  if (pendiente) return pendiente;
  pendiente = new Promise<boolean>(resolve => {
    resolverPendiente = resolve;
    emitir();
  });
  const resultado = await pendiente;
  pendiente = null;
  resolverPendiente = null;
  emitir();
  if (resultado && uid) {
    try {
      const { guardarConsentimientoFuncion } = await import('./consentimiento');
      await guardarConsentimientoFuncion({ uid, tipo: 'iaFinn', granted: true, version: IA_CONSENT_VERSION });
      cachePermitida = true;
    } catch {
      cachePermitida = true; // no bloquear el uso si Firestore falla; se reintentará al recargar
    }
  }
  void idioma;
  return resultado;
};

export const resolverAvisoIA = (ok: boolean) => {
  if (resolverPendiente) resolverPendiente(ok);
};
