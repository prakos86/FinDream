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

/** Lee el país guardado en el perfil de la cuenta (null si no hay o falla la lectura). */
export async function leerPaisCuenta(uid: string): Promise<PaisApp | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  const v = snap.exists() ? (snap.data() as any)?.paisPreferido : null;
  if (esPais(v)) escribirLocal(clavePaisCuenta(uid), v);
  return esPais(v) ? v : null;
}

/** Guarda el país en el perfil de la cuenta (merge: no toca el resto del documento). */
export async function guardarPaisCuenta(uid: string, pais: PaisApp): Promise<void> {
  escribirLocal(clavePaisCuenta(uid), pais);
  await setDoc(doc(db, 'users', uid), { paisPreferido: pais }, { merge: true });
}
