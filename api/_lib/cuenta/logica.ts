/** Borrado completo de datos / cuenta. Independiente de Firestore para poder probarlo. */

export type ModoBorrado = 'datos' | 'cuenta';

export interface ResultadoBorrado {
  ok: boolean;
  modo: ModoBorrado;
  pendientes: string[];
}

export interface AlmacenBorrado {
  leerUsuario: (uid: string) => Promise<Record<string, unknown> | null>;
  listarSubcoleccion: (uid: string, nombre: string) => Promise<string[]>;
  borrarDoc: (ruta: string[]) => Promise<void>;
  escribirUsuario: (uid: string, datos: Record<string, unknown>) => Promise<void>;
  borrarPorUid: (coleccion: string, uid: string) => Promise<void>;
  borrarDocPorId: (coleccion: string, id: string) => Promise<void>;
  listarConsentLog: (uid: string) => Promise<Record<string, unknown>[]>;
  archivarConsentimiento: (uid: string, eventos: Record<string, unknown>[], legalConsent: unknown) => Promise<void>;
  leerAjustesCorreo: (uid: string) => Promise<{ token?: string } | null>;
}

const SUBS_DATOS = ['paises', 'correoPendientes', 'correoConfig'];
const SUBS_CUENTA = [...SUBS_DATOS, 'consentLog'];

const intentar = async (pendientes: string[], etiqueta: string, fn: () => Promise<void>) => {
  try {
    await fn();
  } catch {
    pendientes.push(etiqueta);
  }
};

export const procesarBorrado = async (
  almacen: AlmacenBorrado,
  opts: { uid: string; email?: string; emailVerified?: boolean; modo: ModoBorrado },
): Promise<ResultadoBorrado> => {
  const pendientes: string[] = [];
  const { uid, modo } = opts;
  const usuario = await almacen.leerUsuario(uid).catch(() => null);

  const ajustes = await almacen.leerAjustesCorreo(uid).catch(() => null);
  if (ajustes?.token) {
    await intentar(pendientes, 'correoTokens', () => almacen.borrarDocPorId('correoTokens', ajustes.token as string));
  }

  const subs = modo === 'cuenta' ? SUBS_CUENTA : SUBS_DATOS;
  for (const sub of subs) {
    const ids = await almacen.listarSubcoleccion(uid, sub).catch(() => {
      pendientes.push(`users/${uid}/${sub}`);
      return [] as string[];
    });
    for (const id of ids) {
      await intentar(pendientes, `users/${uid}/${sub}/${id}`, () => almacen.borrarDoc(['users', uid, sub, id]));
    }
  }

  if (opts.email && opts.emailVerified) {
    const correo = opts.email.toLowerCase().trim();
    if (correo && correo !== uid) {
      for (const pais of ['CO', 'CL']) {
        await intentar(pendientes, `users/${correo}/paises/${pais}`, () => almacen.borrarDoc(['users', correo, 'paises', pais]));
      }
      await intentar(pendientes, `users/${correo}`, () => almacen.borrarDoc(['users', correo]));
    }
  }

  await intentar(pendientes, 'soporte', () => almacen.borrarPorUid('soporte', uid));
  await intentar(pendientes, 'soporteLimites', () => almacen.borrarPorUid('soporteLimites', uid));
  await intentar(pendientes, 'usoIA', () => almacen.borrarPorUid('usoIA', uid));
  await intentar(pendientes, 'pushSuscripciones', () => almacen.borrarPorUid('pushSuscripciones', uid));
  await intentar(pendientes, 'planesServidor', () => almacen.borrarDocPorId('planesServidor', uid));

  if (modo === 'datos') {
    const conservado: Record<string, unknown> = {};
    if (usuario?.legalConsent) conservado.legalConsent = usuario.legalConsent;
    if (usuario?.featureConsents) conservado.featureConsents = usuario.featureConsents;
    await intentar(pendientes, `users/${uid}`, async () => {
      await almacen.borrarDoc(['users', uid]);
      await almacen.escribirUsuario(uid, conservado);
    });
  } else {
    const eventos = await almacen.listarConsentLog(uid).catch(() => [] as Record<string, unknown>[]);
    await intentar(pendientes, 'aceptacionesArchivo', () =>
      almacen.archivarConsentimiento(uid, eventos, usuario?.legalConsent ?? null));
    for (const id of await almacen.listarSubcoleccion(uid, 'consentLog').catch(() => [] as string[])) {
      await intentar(pendientes, `users/${uid}/consentLog/${id}`, () => almacen.borrarDoc(['users', uid, 'consentLog', id]));
    }
    await intentar(pendientes, `users/${uid}`, () => almacen.borrarDoc(['users', uid]));
  }

  return { ok: pendientes.length === 0, modo, pendientes };
};

export const SESION_RECIENTE_MS = 5 * 60 * 1000;

export const sesionReciente = (authTime: unknown, ahoraMs = Date.now()): boolean => {
  if (typeof authTime !== 'number' || !Number.isFinite(authTime)) return false;
  return ahoraMs - authTime * 1000 <= SESION_RECIENTE_MS;
};
