import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { Firestore } from '@google-cloud/firestore';
import { crearAlmacenSoporteFirestore } from '../../api/_lib/soporte/servicios';
import { procesarReporte, type DepsSoporte } from '../../api/_lib/soporte/logica';

// «Reportar un problema»: el cliente no toca soporte/* ni soporteLimites/*, y el almacén real del servidor (transacción)
// no deja pasar el límite diario aunque lleguen muchos reportes a la vez.
let env: RulesTestEnvironment;
let admin: Firestore;
const projectId = 'demo-findream-rules';
const AHORA = new Date('2026-12-14T15:00:00Z');

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Falta FIRESTORE_EMULATOR_HOST: usa npm run test:rules');
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
  admin = new Firestore({ projectId });
});
afterAll(async () => { await env?.cleanup(); await admin?.terminate(); });
beforeEach(async () => { await env.clearFirestore(); });

let n = 0;
const depsReales = async (extra: Partial<DepsSoporte> = {}): Promise<DepsSoporte> => {
  const almacen = await crearAlmacenSoporteFirestore(admin);
  return {
    almacen: async () => almacen,
    ahora: () => AHORA,
    env: {},
    fetch: async () => ({ status: 200 }),
    generarId: () => `SOP-TEST${String(++n).padStart(4, '0')}`,
    ...extra,
  };
};
const cuerpo = (descripcion = 'No me carga el balance') => ({ tipo: 'error', descripcion, pantalla: 'finance', idioma: 'ES', version: 'abc1234', pais: 'CO' });

describe('soporte y soporteLimites: reglas', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'soporte', 'SOP-AAAA1111'), { uid: 'alice-uid', tipo: 'error', descripcion: 'x' });
      await setDoc(doc(ctx.firestore(), 'soporteLimites', 'alice-uid_2026-12-14'), { uid: 'alice-uid', n: 2 });
    });
  });

  it('el dueño del reporte no puede leerlo, listarlo, crearlo, cambiarlo ni borrarlo', async () => {
    const db = env.authenticatedContext('alice-uid').firestore();
    await assertFails(getDoc(doc(db, 'soporte', 'SOP-AAAA1111')));
    await assertFails(getDocs(collection(db, 'soporte')));
    await assertFails(setDoc(doc(db, 'soporte', 'SOP-BBBB2222'), { uid: 'alice-uid', tipo: 'error', descripcion: 'hola' }));
    await assertFails(addDoc(collection(db, 'soporte'), { uid: 'alice-uid', descripcion: 'hola' }));
    await assertFails(updateDoc(doc(db, 'soporte', 'SOP-AAAA1111'), { descripcion: 'otra' }));
    await assertFails(deleteDoc(doc(db, 'soporte', 'SOP-AAAA1111')));
  });

  it('otro usuario y un visitante sin sesión tampoco', async () => {
    for (const db of [env.authenticatedContext('bob-uid').firestore(), env.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, 'soporte', 'SOP-AAAA1111')));
      await assertFails(getDocs(collection(db, 'soporte')));
      await assertFails(setDoc(doc(db, 'soporte', 'SOP-CCCC3333'), { uid: 'bob-uid', descripcion: 'x' }));
    }
  });

  it('el contador diario no se puede leer ni reiniciar desde el cliente', async () => {
    const db = env.authenticatedContext('alice-uid').firestore();
    await assertFails(getDoc(doc(db, 'soporteLimites', 'alice-uid_2026-12-14')));
    await assertFails(updateDoc(doc(db, 'soporteLimites', 'alice-uid_2026-12-14'), { n: 0 }));
    await assertFails(setDoc(doc(db, 'soporteLimites', 'alice-uid_2026-12-15'), { uid: 'alice-uid', n: 0 }));
    await assertFails(deleteDoc(doc(db, 'soporteLimites', 'alice-uid_2026-12-14')));
  });
});

describe('almacén real de soporte sobre el emulador', () => {
  it('guarda el reporte con uid y sin correo si no se marcó la casilla', async () => {
    const deps = await depsReales();
    const r = await procesarReporte(deps, { uid: 'u1', email: 'a@b.co' }, cuerpo(), 'Mozilla/5.0 (iPhone)');
    expect(r.status).toBe(200);
    const snap = await admin.collection('soporte').doc(r.body.id as string).get();
    expect(snap.exists).toBe(true);
    expect(snap.data()).toMatchObject({
      uid: 'u1', tipo: 'error', descripcion: 'No me carga el balance', pantalla: 'finance', idioma: 'ES', version: 'abc1234',
      pais: 'CO', moneda: 'COP', agente: 'Mozilla/5.0 (iPhone)', contacto: null, estado: 'nuevo', fecha: '2026-12-14T10:00:00-05:00',
    });
    expect(JSON.stringify(snap.data())).not.toContain('a@b.co');
    expect(snap.get('creadoEn').toDate().toISOString()).toBe(AHORA.toISOString());
    const limite = await admin.collection('soporteLimites').doc('u1_2026-12-14').get();
    expect(limite.get('n')).toBe(1);
  });

  it('con la casilla marcada guarda el correo de la sesión (no uno enviado por el cliente)', async () => {
    const deps = await depsReales();
    const r = await procesarReporte(deps, { uid: 'u1', email: 'real@findream.co' }, { ...cuerpo(), contactoPorCorreo: true, correo: 'falso@x.com', uid: 'otro' }, 'UA');
    const snap = await admin.collection('soporte').doc(r.body.id as string).get();
    expect(snap.get('contacto')).toBe('real@findream.co');
    expect(snap.get('uid')).toBe('u1');
    expect(JSON.stringify(snap.data())).not.toContain('falso@x.com');
  });

  it('12 reportes simultáneos del mismo usuario: nunca se guardan más de 5 y el contador coincide con lo guardado', async () => {
    const deps = await depsReales();
    const rs = await Promise.all(Array.from({ length: 12 }, () => procesarReporte(deps, { uid: 'u1' }, cuerpo(), 'UA')));
    const guardados = rs.filter(r => r.status === 200).length;
    // Con mucha contención una transacción puede agotar sus reintentos (503, el usuario reintenta); nunca debe colarse un sexto.
    for (const r of rs) expect([200, 429, 503]).toContain(r.status);
    expect(guardados).toBeGreaterThanOrEqual(1);
    expect(guardados).toBeLessThanOrEqual(5);
    expect(rs.filter(r => r.status === 429 && r.body.code === 'limite_diario').length + rs.filter(r => r.status === 503).length).toBe(12 - guardados);
    expect((await admin.collection('soporte').where('uid', '==', 'u1').get()).size).toBe(guardados);
    expect((await admin.collection('soporteLimites').doc('u1_2026-12-14').get()).get('n')).toBe(guardados);
  });

  it('otro usuario y el día siguiente (Bogotá) tienen su propio contador', async () => {
    const deps = await depsReales();
    for (let i = 0; i < 5; i++) expect((await procesarReporte(deps, { uid: 'u1' }, cuerpo(), 'UA')).status).toBe(200);
    expect((await procesarReporte(deps, { uid: 'u1' }, cuerpo(), 'UA')).status).toBe(429);
    expect((await procesarReporte(deps, { uid: 'u2' }, cuerpo(), 'UA')).status).toBe(200);
    // 05:00 UTC = medianoche en Bogotá: día nuevo
    const manana = await depsReales({ ahora: () => new Date('2026-12-15T05:00:00Z') });
    expect((await procesarReporte(manana, { uid: 'u1' }, cuerpo(), 'UA')).status).toBe(200);
  });

  it('secuencial y determinista: exactamente 5 se guardan, el 6.º recibe 429 y el contador queda en 5', async () => {
    const deps = await depsReales();
    const codigos: number[] = [];
    for (let i = 0; i < 7; i++) codigos.push((await procesarReporte(deps, { uid: 'u1' }, cuerpo(), 'UA')).status);
    expect(codigos).toEqual([200, 200, 200, 200, 200, 429, 429]);
    expect((await admin.collection('soporte').where('uid', '==', 'u1').get()).size).toBe(5);
    expect((await admin.collection('soporteLimites').doc('u1_2026-12-14').get()).get('n')).toBe(5);
  });

  it('el día es el de Bogotá: 23:59:59 sigue contando en el mismo día y a las 00:00 empieza otro documento', async () => {
    const tarde = await depsReales({ ahora: () => new Date('2026-12-15T04:59:59Z') }); // 14 dic 23:59:59 Bogotá
    for (let i = 0; i < 5; i++) expect((await procesarReporte(tarde, { uid: 'u1' }, cuerpo(), 'UA')).status).toBe(200);
    expect((await procesarReporte(tarde, { uid: 'u1' }, cuerpo(), 'UA')).status).toBe(429);
    const medianoche = await depsReales({ ahora: () => new Date('2026-12-15T05:00:00Z') });
    expect((await procesarReporte(medianoche, { uid: 'u1' }, cuerpo(), 'UA')).status).toBe(200);
    expect((await admin.collection('soporteLimites').doc('u1_2026-12-14').get()).get('n')).toBe(5);
    expect((await admin.collection('soporteLimites').doc('u1_2026-12-15').get()).get('n')).toBe(1);
  });

  it('anota el reenvío al webhook en el documento', async () => {
    const deps = await depsReales({ env: { SOPORTE_WEBHOOK_URL: 'https://hooks.example.com/x', SOPORTE_WEBHOOK_SECRET: 'secreto-1234' } });
    const r = await procesarReporte(deps, { uid: 'u1' }, cuerpo(), 'UA');
    const snap = await admin.collection('soporte').doc(r.body.id as string).get();
    expect(snap.get('reenvio.estado')).toBe('ok');
  });
});
