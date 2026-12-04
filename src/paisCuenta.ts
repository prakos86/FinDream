import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

/**
 * País y moneda por cuenta (ronda UX 1, #26, F1): antes se guardaba solo por dispositivo
 * y una cuenta de Colombia entraba en CLP después de usar una de Chile en el mismo equipo.
 * El país vive en `users/{uid}.paisPreferido`; el dispositivo solo se usa sin sesión.
 */
export type PaisApp = 'CO' | 'CL';

export const CLAVE_PAIS_DISPOSITIVO = 'findream_selected_country';
export const clavePaisCuenta = (uid: string) => `findream_selected_country_${uid}`;

export const esPais = (v: unknown): v is PaisApp => v === 'CO' || v === 'CL';

/** País con el que arranca la app: el de la cuenta si hay sesión; el del dispositivo si no. */
export function resolverPais(opts: { conSesion: boolean; paisCuenta?: unknown; paisDispositivo?: unknown }): PaisApp {
  if (opts.conSesion) return esPais(opts.paisCuenta) ? opts.paisCuenta : 'CO';
  return esPais(opts.paisDispositivo) ? opts.paisDispositivo : 'CO';
}

const leerLocal = (clave: string): string | null => {
  try { return localStorage.getItem(clave); } catch { return null; }
};
const escribirLocal = (clave: string, valor: string) => {
  try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ }
};

export const paisDispositivo = (): PaisApp => resolverPais({ conSesion: false, paisDispositivo: leerLocal(CLAVE_PAIS_DISPOSITIVO) });
export const guardarPaisDispositivo = (p: PaisApp) => escribirLocal(CLAVE_PAIS_DISPOSITIVO, p);
/** Copia en caché del país de la cuenta, para no parpadear mientras llega Firestore. */
export const paisCuentaEnCache = (uid: string): PaisApp | null => {
  const v = leerLocal(clavePaisCuenta(uid));
  return esPais(v) ? v : null;
};

const paisDeMoneda = (m: unknown): PaisApp | null => (m === 'CLP' ? 'CL' : m === 'COP' ? 'CO' : null);
const fechaDe = (x: any): string => String(x?.fecha || x?.creadoEn || x?.fechaInicio || x?.updatedAt || '').slice(0, 10);

/**
 * País deducido de los datos de una cuenta sin `paisPreferido` (cuentas anteriores a guardarlo; ronda QA #26).
 * Los usuarios normales guardan todo en `users/{uid}`, cada elemento con su país: transacciones, sueños y
 * recurrentes con `paisMoneda` (sin campo = Colombia, como en el resto de la app), presupuestos con `moneda`,
 * suscripciones con `moneda` (USD no indica país). Reglas: solo Chile → CL; solo Colombia → CO; ambos → el de
 * actividad más reciente y, si empatan, el que tiene más datos (empate final: CO). Sin datos → null.
 */
export function paisPorDatos(data: any): PaisApp | null {
  if (!data || typeof data !== 'object') return null;
  const cuenta: Record<PaisApp, { n: number; ultima: string }> = { CO: { n: 0, ultima: '' }, CL: { n: 0, ultima: '' } };
  const sumar = (p: PaisApp | null, x: any) => {
    if (!p) return;
    cuenta[p].n += 1;
    const f = fechaDe(x);
    if (f > cuenta[p].ultima) cuenta[p].ultima = f;
  };
  const lista = (v: unknown): any[] => (Array.isArray(v) ? v : []);
  for (const t of lista(data.transacciones)) sumar(paisDeMoneda(t?.paisMoneda) || 'CO', t);
  for (const s of lista(data.suenos)) sumar(paisDeMoneda(s?.paisMoneda) || 'CO', s);
  for (const g of lista(data.gastosRecurrentes)) sumar(paisDeMoneda(g?.paisMoneda) || 'CO', g);
  for (const b of lista(data.presupuestos)) sumar(paisDeMoneda(b?.moneda), b);
  for (const s of lista(data.suscripciones)) sumar(paisDeMoneda(s?.moneda), s);
  const { CO, CL } = cuenta;
  if (CO.n === 0 && CL.n === 0) return null;
  if (CO.n === 0) return 'CL';
  if (CL.n === 0) return 'CO';
  if (CL.ultima !== CO.ultima) return CL.ultima > CO.ultima ? 'CL' : 'CO';
  return CL.n > CO.n ? 'CL' : 'CO';
}

/**
 * País de la cuenta al iniciar sesión:
 * 1) `paisPreferido` del perfil; 2) si no hay, el país donde la cuenta tiene datos;
 * 3) si no tiene datos, la preferencia antigua del dispositivo; 4) Colombia.
 * `guardar` indica que hay que persistir el resultado en el perfil (casos 2–4).
 */
export function elegirPaisCuenta(perfil: any, paisDispositivoPrevio: unknown): { pais: PaisApp; guardar: boolean; origen: 'perfil' | 'datos' | 'dispositivo' | 'defecto' } {
  if (esPais(perfil?.paisPreferido)) return { pais: perfil.paisPreferido, guardar: false, origen: 'perfil' };
  const porDatos = paisPorDatos(perfil);
  if (porDatos) return { pais: porDatos, guardar: true, origen: 'datos' };
  if (esPais(paisDispositivoPrevio)) return { pais: paisDispositivoPrevio, guardar: true, origen: 'dispositivo' };
  return { pais: 'CO', guardar: true, origen: 'defecto' };
}

/** Lee el perfil y decide el país de la cuenta (ver `elegirPaisCuenta`); lo persiste si no estaba guardado. */
export async function leerPaisCuenta(uid: string): Promise<PaisApp> {
  const snap = await getDoc(doc(db, 'users', uid));
  const perfil = snap.exists() ? snap.data() : null;
  const r = elegirPaisCuenta(perfil, leerLocal(CLAVE_PAIS_DISPOSITIVO));
  escribirLocal(clavePaisCuenta(uid), r.pais);
  if (r.guardar) {
    await setDoc(doc(db, 'users', uid), { paisPreferido: r.pais }, { merge: true }).catch((e) => {
      console.warn('[pais] No se pudo guardar el país deducido', e);
    });
  }
  return r.pais;
}

/** Guarda el país en el perfil de la cuenta (merge: no toca el resto del documento). */
export async function guardarPaisCuenta(uid: string, pais: PaisApp): Promise<void> {
  escribirLocal(clavePaisCuenta(uid), pais);
  await setDoc(doc(db, 'users', uid), { paisPreferido: pais }, { merge: true });
}
