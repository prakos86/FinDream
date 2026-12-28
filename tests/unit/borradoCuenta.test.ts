import { describe, it, expect, vi } from 'vitest';
import { procesarBorrado, sesionReciente, type AlmacenBorrado } from '../../api/_lib/cuenta/logica';
import { esPedidoBorrado, manejarBorrado } from '../../api/_lib/cuenta/manejar';

const almacenMemoria = () => {
  const docs = new Map<string, Record<string, unknown>>();
  const key = (ruta: string[]) => ruta.join('/');
  docs.set('users/u1', { nombre: 'Ana', legalConsent: { termsVersion: 'v1.0' }, featureConsents: { iaFinn: { granted: true } } });
  docs.set('users/u1/paises/CO', { saldo: 1 });
  docs.set('users/u1/correoConfig/ajustes', { token: 'abcdefghijkmnpqrstuv' });
  docs.set('users/u1/consentLog/e1', { type: 'legal', action: 'granted' });
  docs.set('correoTokens/abcdefghijkmnpqrstuv', { uid: 'u1' });
  docs.set('users/ana@mail.co', { legacy: true });
  docs.set('soporte/s1', { uid: 'u1' });
  docs.set('usoIA/u1_2026-12-28', { uid: 'u1' });
  docs.set('pushSuscripciones/p1', { uid: 'u1' });
  docs.set('planesServidor/u1', { plan: 'x' });

  const almacen: AlmacenBorrado = {
    leerUsuario: async uid => (docs.get(`users/${uid}`) as Record<string, unknown>) ?? null,
    listarSubcoleccion: async (uid, nombre) =>
      [...docs.keys()].filter(k => k.startsWith(`users/${uid}/${nombre}/`)).map(k => k.split('/').pop() as string),
    borrarDoc: async ruta => { docs.delete(key(ruta)); },
    escribirUsuario: async (uid, datos) => { docs.set(`users/${uid}`, datos); },
    borrarPorUid: async (coleccion, uid) => {
      for (const [k, v] of docs) if (k.startsWith(`${coleccion}/`) && (v as any).uid === uid) docs.delete(k);
    },
    borrarDocPorId: async (coleccion, id) => { docs.delete(`${coleccion}/${id}`); },
    listarConsentLog: async uid =>
      [...docs.entries()].filter(([k]) => k.startsWith(`users/${uid}/consentLog/`)).map(([, v]) => v),
    archivarConsentimiento: async (uid, eventos, legalConsent) => {
      docs.set(`aceptacionesArchivo/${uid}`, { uid, eventos, legalConsent });
    },
    leerAjustesCorreo: async uid => {
      const d = docs.get(`users/${uid}/correoConfig/ajustes`) as any;
      return d ? { token: d.token } : null;
    },
  };
  return { docs, almacen };
};

describe('borrado completo en backend', () => {
  it('borrar datos conserva legalConsent y borra finanzas, correo, soporte, IA, push y planes', async () => {
    const { docs, almacen } = almacenMemoria();
    const r = await procesarBorrado(almacen, { uid: 'u1', email: 'ana@mail.co', emailVerified: true, modo: 'datos' });
    expect(r.ok).toBe(true);
    expect(docs.get('users/u1')).toEqual({ legalConsent: { termsVersion: 'v1.0' }, featureConsents: { iaFinn: { granted: true } } });
    expect(docs.has('users/u1/paises/CO')).toBe(false);
    expect(docs.has('users/u1/consentLog/e1')).toBe(true);
    expect(docs.has('correoTokens/abcdefghijkmnpqrstuv')).toBe(false);
    expect(docs.has('users/ana@mail.co')).toBe(false);
    expect(docs.has('soporte/s1')).toBe(false);
    expect(docs.has('usoIA/u1_2026-12-28')).toBe(false);
    expect(docs.has('pushSuscripciones/p1')).toBe(false);
    expect(docs.has('planesServidor/u1')).toBe(false);
  });

  it('eliminar cuenta archiva aceptaciones y borra el documento del usuario', async () => {
    const { docs, almacen } = almacenMemoria();
    const r = await procesarBorrado(almacen, { uid: 'u1', email: 'ana@mail.co', emailVerified: true, modo: 'cuenta' });
    expect(r.ok).toBe(true);
    expect(docs.has('users/u1')).toBe(false);
    expect(docs.has('users/u1/consentLog/e1')).toBe(false);
    expect(docs.get('aceptacionesArchivo/u1')).toMatchObject({ uid: 'u1' });
  });

  it('si un paso falla, informa lo pendiente y se puede reintentar', async () => {
    const { almacen } = almacenMemoria();
    almacen.borrarPorUid = vi.fn(async (coleccion: string) => {
      if (coleccion === 'soporte') throw new Error('tmp');
    });
    const r = await procesarBorrado(almacen, { uid: 'u1', modo: 'datos' });
    expect(r.ok).toBe(false);
    expect(r.pendientes).toContain('soporte');
  });

  it('sesión reciente: auth_time de hace 1 minuto sí, de hace 10 no', () => {
    const ahora = Date.now();
    expect(sesionReciente(Math.floor(ahora / 1000) - 60, ahora)).toBe(true);
    expect(sesionReciente(Math.floor(ahora / 1000) - 600, ahora)).toBe(false);
  });

  it('el despacho reconoce action borrarCuenta y exige sesión reciente para cuenta', async () => {
    expect(esPedidoBorrado({ action: 'borrarCuenta', modo: 'datos' })).toBe(true);
    expect(esPedidoBorrado({ tipo: 'duda' })).toBe(false);
    const { almacen } = almacenMemoria();
    const r = await manejarBorrado(
      { uid: 'u1', email: 'ana@mail.co', claims: { auth_time: Math.floor(Date.now() / 1000) - 1000, email_verified: true } as any },
      { action: 'borrarCuenta', modo: 'cuenta' },
      async () => almacen,
    );
    expect(r.status).toBe(401);
  });

  it('manejarBorrado cubre modo datos y modo cuenta, y 503 si no hay almacén', async () => {
    const reciente = { uid: 'u1', email: 'ana@mail.co', claims: { auth_time: Math.floor(Date.now() / 1000), email_verified: true } as any };
    const datos = almacenMemoria();
    const rDatos = await manejarBorrado(reciente, { action: 'borrarCuenta', modo: 'datos' }, async () => datos.almacen);
    expect(rDatos.status).toBe(200);
    expect(datos.docs.has('users/u1/paises/CO')).toBe(false);
    expect(datos.docs.has('soporte/s1')).toBe(false);
    expect(datos.docs.has('usoIA/u1_2026-12-28')).toBe(false);
    expect(datos.docs.has('pushSuscripciones/p1')).toBe(false);
    expect(datos.docs.has('planesServidor/u1')).toBe(false);
    expect(datos.docs.has('correoTokens/abcdefghijkmnpqrstuv')).toBe(false);
    expect(datos.docs.has('users/ana@mail.co')).toBe(false);
    expect(datos.docs.get('users/u1')).toMatchObject({ legalConsent: { termsVersion: 'v1.0' } });

    const cuenta = almacenMemoria();
    const rCuenta = await manejarBorrado(reciente, { action: 'borrarCuenta', modo: 'cuenta' }, async () => cuenta.almacen);
    expect(rCuenta.status).toBe(200);
    expect(cuenta.docs.has('users/u1')).toBe(false);
    expect(cuenta.docs.get('aceptacionesArchivo/u1')).toMatchObject({ uid: 'u1' });

    const sinAlmacen = await manejarBorrado(reciente, { action: 'borrarCuenta', modo: 'datos' }, async () => null);
    expect(sinAlmacen).toEqual({ status: 503, body: { ok: false, error: 'borrado_no_disponible' } });

    const modoMalo = await manejarBorrado(reciente, { action: 'borrarCuenta', modo: 'otro' }, async () => datos.almacen);
    expect(modoMalo.status).toBe(400);
  });
});
