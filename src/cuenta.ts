/**
 * "Borrar mis datos" y "Eliminar mi cuenta" (Mi Cuenta).
 *
 * - Los datos del usuario viven en `users/{uid}` y, para cuentas multi-país, en `users/{uid}/paises/{CO|CL}`.
 *   Las reglas de Firestore permiten al dueño borrar esos documentos (ver tests/rules).
 * - Antes de borrar se detiene la sincronización: si no, el listener de `useFirestore` vería el documento
 *   vacío y lo volvería a crear con los datos que hay en memoria.
 * - Firebase exige un inicio de sesión reciente para borrar el usuario de Auth, así que se pide reautenticar
 *   (contraseña o Google) ANTES de tocar los datos: así nunca quedan datos borrados con la cuenta viva por error.
 * - Las funciones reciben sus dependencias para poder probarlas sin Firebase.
 */

export type ProveedorCuenta = 'password' | 'google' | 'otro';

/** Palabra que el usuario debe escribir para confirmar. */
export const PALABRA_CONFIRMACION = 'ELIMINAR';

export const confirmacionValida = (texto: string): boolean =>
  texto.trim().toUpperCase() === PALABRA_CONFIRMACION;

/** Documentos de datos del usuario (los que no existan se ignoran al borrar). */
export const rutasDatosUsuario = (uid: string): string[][] => [
  ['users', uid, 'paises', 'CO'],
  ['users', uid, 'paises', 'CL'],
  ['users', uid],
];

/** Prefijos de las llaves de localStorage de la app. */
export const PREFIJOS_LOCALES = ['finanza_', 'findream_'];

export const llavesLocalesDeLaApp = (llaves: string[]): string[] =>
  llaves.filter(k => PREFIJOS_LOCALES.some(p => k.startsWith(p)));

export const proveedorPrincipal = (providerIds: string[]): ProveedorCuenta => {
  if (providerIds.includes('password')) return 'password';
  if (providerIds.includes('google.com')) return 'google';
  return 'otro';
};

export interface DepsCuenta {
  uid: string;
  /** Detiene el listener de Firestore y bloquea escrituras pendientes. */
  detenerSincronizacion: () => void;
  borrarDocumento: (ruta: string[]) => Promise<void>;
  /** Da de baja la suscripción push de este dispositivo (no debe lanzar). */
  darDeBajaPush: () => Promise<void>;
  limpiarLocal: () => void;
  /** Borrado completo en el servidor (soporte, uso de IA, push, planes, documentos legacy). */
  borrarEnServidor?: (modo: 'datos' | 'cuenta') => Promise<void>;
}

export interface DepsEliminarCuenta extends DepsCuenta {
  reautenticar: () => Promise<void>;
  borrarUsuarioAuth: () => Promise<void>;
}

export type FalloCuenta = { ok: false; motivo: 'reautenticacion' | 'datos' | 'servidor' | 'auth'; codigo?: string };
export type ResultadoCuenta = { ok: true } | FalloCuenta;

const codigoError = (e: unknown): string | undefined =>
  (e && typeof e === 'object' && 'code' in e && typeof (e as any).code === 'string') ? (e as any).code : undefined;

/** Borra los datos de Firestore y locales; la cuenta de acceso sigue existiendo. */
export const borrarMisDatos = async (deps: DepsCuenta): Promise<ResultadoCuenta> => {
  deps.detenerSincronizacion();
  try {
    if (deps.borrarEnServidor) {
      await deps.borrarEnServidor('datos');
    } else {
      for (const ruta of rutasDatosUsuario(deps.uid)) await deps.borrarDocumento(ruta);
    }
  } catch (e) {
    const codigo = codigoError(e);
    if (codigo === 'server-delete-failed' || codigo === 'borrado_no_disponible') {
      return { ok: false, motivo: 'servidor', codigo };
    }
    return { ok: false, motivo: 'datos', codigo };
  }
  await deps.darDeBajaPush();
  deps.limpiarLocal();
  return { ok: true };
};

/** Reautentica, borra los datos y por último el usuario de Firebase Auth. */
export const eliminarMiCuenta = async (deps: DepsEliminarCuenta): Promise<ResultadoCuenta> => {
  try {
    await deps.reautenticar();
  } catch (e) {
    return { ok: false, motivo: 'reautenticacion', codigo: codigoError(e) };
  }
  const datos = await borrarMisDatos({
    ...deps,
    borrarEnServidor: deps.borrarEnServidor
      ? async () => { await deps.borrarEnServidor!('cuenta'); }
      : undefined,
  });
  if (!datos.ok) return datos;
  try {
    await deps.borrarUsuarioAuth();
  } catch (e) {
    return { ok: false, motivo: 'auth', codigo: codigoError(e) };
  }
  return { ok: true };
};

/** Mensaje en español/inglés para cada fallo. */
export const mensajeErrorCuenta = (r: ResultadoCuenta, idioma: 'ES' | 'EN'): string => {
  if (r.ok) return '';
  const f = r as FalloCuenta;
  const es = idioma === 'ES';
  if (f.motivo === 'reautenticacion') {
    if (f.codigo === 'auth/wrong-password' || f.codigo === 'auth/invalid-credential' || f.codigo === 'auth/invalid-login-credentials') {
      return es ? 'La contraseña no es correcta.' : 'The password is incorrect.';
    }
    if (f.codigo === 'auth/popup-closed-by-user' || f.codigo === 'auth/cancelled-popup-request') {
      return es ? 'Cancelaste la verificación con Google. No se borró nada.' : 'You cancelled the Google check. Nothing was deleted.';
    }
    if (f.codigo === 'auth/user-mismatch') {
      return es ? 'Elegiste otra cuenta de Google. Usa la misma con la que entraste.' : 'You picked a different Google account. Use the one you signed in with.';
    }
    return es ? 'No pudimos confirmar tu identidad. No se borró nada.' : 'We could not verify your identity. Nothing was deleted.';
  }
  if (f.motivo === 'servidor') {
    return es
      ? 'No pudimos completar el borrado en este momento. Inténtalo más tarde o escribe a privacidad@findream.app.'
      : 'We couldn\'t complete the deletion right now. Please try again later or email privacidad@findream.app.';
  }
  if (f.motivo === 'datos') {
    return es ? 'No se pudieron borrar tus datos. Revisa tu conexión e inténtalo de nuevo.' : 'Your data could not be deleted. Check your connection and try again.';
  }
  return es
    ? 'Tus datos se borraron, pero la cuenta no se pudo eliminar. Vuelve a iniciar sesión e inténtalo otra vez.'
    : 'Your data was deleted, but the account could not be removed. Sign in again and retry.';
};
