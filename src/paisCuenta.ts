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
 * `guardar` solo es verdadero en el caso 2 (deducido del perfil ya leído). El país del dispositivo
 * o el de defecto nunca se escriben en la cuenta (ronda QA #28): se mostraban como «elegidos» y una
 * cuenta sin documento todavía terminaba creada solo con `paisPreferido`, antes del perfil y de la migración.
 */
export function elegirPaisCuenta(perfil: any, paisDispositivoPrevio: unknown): { pais: PaisApp; guardar: boolean; origen: 'perfil' | 'datos' | 'dispositivo' | 'defecto' } {
  if (esPais(perfil?.paisPreferido)) return { pais: perfil.paisPreferido, guardar: false, origen: 'perfil' };
  const porDatos = paisPorDatos(perfil);
  if (porDatos) return { pais: porDatos, guardar: true, origen: 'datos' };
  if (esPais(paisDispositivoPrevio)) return { pais: paisDispositivoPrevio, guardar: false, origen: 'dispositivo' };
  return { pais: 'CO', guardar: false, origen: 'defecto' };
}

const esperarMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Lee `users/{uid}` (null si no existe). Reintenta: justo al iniciar sesión el primer getDoc puede fallar
 * («client is offline», credenciales aún sin cambiar) y antes eso dejaba la cuenta en CO sin avisar.
 */
export async function leerPerfilCuenta(uid: string, opts: { intentos?: number; esperar?: (ms: number) => Promise<void> } = {}): Promise<any | null> {
  const intentos = opts.intentos ?? 3;
  const esperar = opts.esperar ?? esperarMs;
  let ultimoError: unknown;
  for (let i = 0; i < intentos; i++) {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? snap.data() : null;
    } catch (e) {
      ultimoError = e;
      if (i < intentos - 1) await esperar(500 * (i + 1));
    }
  }
  throw ultimoError;
}

/** Guarda el país en el perfil de la cuenta (merge: no toca el resto del documento). */
export async function guardarPaisCuenta(uid: string, pais: PaisApp): Promise<void> {
  escribirLocal(clavePaisCuenta(uid), pais);
  await setDoc(doc(db, 'users', uid), { paisPreferido: pais }, { merge: true });
}

export interface DepsCargadorPais {
  /** Cambia el país en pantalla (setSelectedCountry). */
  aplicar: (p: PaisApp) => void;
  leerPerfil: (uid: string) => Promise<any | null>;
  guardarCuenta: (uid: string, p: PaisApp) => Promise<void>;
  leerCache: (uid: string) => PaisApp | null;
  escribirCache: (uid: string, p: PaisApp) => void;
  leerDispositivo: () => PaisApp;
  guardarDispositivo: (p: PaisApp) => void;
  avisar?: (msg: string, e?: unknown) => void;
}

/**
 * Carga y guardado del país por cuenta (ronda QA #28). Reglas:
 * - Nada se escribe en `users/{uid}` hasta haber leído ese perfil (por getDoc o por el snapshot de datos).
 * - Solo se escribe lo que la persona elige (`elegir`) o el país deducido de sus datos; nunca el del dispositivo.
 * - Si la persona elige antes de que llegue el perfil, su elección gana y se guarda al llegar.
 * - Si la lectura falla no se da la cuenta por cargada: el snapshot de `users/{uid}` la completa después.
 * - Las respuestas de una sesión anterior (otra cuenta) se ignoran.
 */
export function crearCargadorPais(deps: DepsCargadorPais) {
  let uid: string | null = null;
  let cargado = false;
  let pendiente: PaisApp | null = null;
  let turno = 0;
  let origen: 'perfil' | 'datos' | 'dispositivo' | 'defecto' | 'eleccion' | null = null;
  const avisar = deps.avisar ?? (() => {});

  const resolver = (u: string, perfil: any) => {
    if (u !== uid || cargado) return;
    cargado = true;
    const r = elegirPaisCuenta(perfil, deps.leerDispositivo());
    let pais = r.pais;
    let guardar = r.guardar;
    origen = r.origen;
    if (pendiente) {
      origen = 'eleccion';
      pais = pendiente;
      guardar = perfil?.paisPreferido !== pendiente;
      pendiente = null;
    }
    deps.escribirCache(u, pais);
    deps.aplicar(pais);
    if (guardar) deps.guardarCuenta(u, pais).catch((e) => avisar('[pais] No se pudo guardar el país de la cuenta', e));
  };

  return {
    /** onAuthStateChanged: uid de la cuenta real, o null sin sesión (o anónima). */
    alCambiarSesion(nuevo: string | null): Promise<void> {
      const miTurno = ++turno;
      uid = nuevo;
      cargado = false;
      pendiente = null;
      origen = null;
      if (!nuevo) {
        deps.aplicar(deps.leerDispositivo());
        return Promise.resolve();
      }
      const enCache = deps.leerCache(nuevo);
      if (enCache) deps.aplicar(enCache);
      return deps.leerPerfil(nuevo)
        .then((perfil) => { if (miTurno === turno) resolver(nuevo, perfil); })
        .catch((e) => avisar('[pais] No se pudo leer el país de la cuenta; se espera el perfil sincronizado', e));
    },
    /** Llegó el documento `users/{uid}` por el listener de datos (o null si no existe). */
    alLeerPerfil(u: string, perfil: any) {
      resolver(u, perfil);
    },
    /** La persona eligió un país (cabecera, primer uso o selector). */
    elegir(p: PaisApp) {
      deps.aplicar(p);
      if (!uid) { deps.guardarDispositivo(p); return; }
      if (!cargado) { pendiente = p; return; }
      origen = 'eleccion';
      if (deps.leerCache(uid) === p) return;
      deps.guardarCuenta(uid, p).catch((e) => avisar('[pais] No se pudo guardar el país de la cuenta', e));
    },
    estado: () => ({ uid, cargado, pendiente, origen }),
  };
}

/**
 * País por defecto al abrir (JAR-31). Antes, si la cuenta tenía datos en paises/CO y paises/CL,
 * el modal «¿A qué país quieres ir?» salía en cada apertura, y solo después de leer esos documentos
 * en Firestore (y de cerrar la portada). Ahora:
 * - Si ya hay un país por defecto (guardado en el perfil, elegido en esta sesión, deducido de los datos
 *   o el último usado en este dispositivo), se abre directo en él y no se pregunta.
 * - Solo se pregunta si no hay ninguno conocido.
 * - «esperar»: todavía no se sabe (el perfil de la cuenta no llegó); no se decide aún.
 */
export type DecisionPaisApertura = 'esperar' | 'entrar' | 'preguntar' | 'usar-ultimo-y-guardar';

export function decidirPaisAlAbrir(opts: {
  conSesion: boolean;
  paisesConDatos: number;
  cargado: boolean;
  origen: 'perfil' | 'datos' | 'dispositivo' | 'defecto' | 'eleccion' | null;
  ultimoDispositivo?: unknown;
}): DecisionPaisApertura {
  if (opts.paisesConDatos <= 1) return 'entrar';
  if (!opts.conSesion) return esPais(opts.ultimoDispositivo) ? 'entrar' : 'preguntar';
  if (!opts.cargado) return 'esperar';
  if (opts.origen === 'perfil' || opts.origen === 'eleccion' || opts.origen === 'datos') return 'entrar';
  // Sin país por defecto en la cuenta: el último usado en este dispositivo pasa a ser el default.
  if (opts.origen === 'dispositivo' && esPais(opts.ultimoDispositivo)) return 'usar-ultimo-y-guardar';
  return 'preguntar';
}

/** Último país usado en este dispositivo, o null si nunca se eligió uno. */
export function ultimoPaisDispositivo(): PaisApp | null {
  const v = leerLocal(CLAVE_PAIS_DISPOSITIVO);
  return esPais(v) ? v : null;
}
