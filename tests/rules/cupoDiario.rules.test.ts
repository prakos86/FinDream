import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { Firestore } from '@google-cloud/firestore';
import { crearAlmacenCupoFirestore } from '../../api/_lib/cupoDiarioFirestore';
import { reservarCupoIA, type DepsCupo } from '../../api/_lib/cupoDiario';

// Cupo diario de IA: el cliente no toca usoIA/* ni los topes, y el almacén real del servidor (transacción)
// no deja pasar el tope aunque lleguen muchas llamadas a la vez.
let env: RulesTestEnvironment;
let admin: Firestore;
const projectId = 'demo-findream-rules';
const AHORA = new Date('2026-12-13T15:00:00Z');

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

const resFalsa = () => {
  const r: any = { code: 0, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  return r;
};
const depsCon = async (): Promise<DepsCupo> => {
  const almacen = await crearAlmacenCupoFirestore(admin);
  return { almacen: async () => almacen, ahora: () => AHORA, fallaCerrada: true };
};

describe('usoIA y config/cuposIA: reglas', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'usoIA', 'alice-uid_2026-12-13'), { uid: 'alice-uid', usos: { chat: 3 } });
      await setDoc(doc(ctx.firestore(), 'config', 'cuposIA'), { chat: 15, extraccion: 3, auxiliares: 20 });
    });
  });

  it('el dueño no puede leer, crear, bajar ni borrar su contador', async () => {
    const db = env.authenticatedContext('alice-uid').firestore();
    await assertFails(getDoc(doc(db, 'usoIA', 'alice-uid_2026-12-13')));
    await assertFails(updateDoc(doc(db, 'usoIA', 'alice-uid_2026-12-13'), { 'usos.chat': 0 }));
    await assertFails(setDoc(doc(db, 'usoIA', 'alice-uid_2026-12-14'), { uid: 'alice-uid', usos: { chat: 0 } }));
    await assertFails(deleteDoc(doc(db, 'usoIA', 'alice-uid_2026-12-13')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'usoIA', 'alice-uid_2026-12-13')));
  });

  it('los topes (config/cuposIA) no se pueden cambiar desde el cliente', async () => {
    const db = env.authenticatedContext('alice-uid').firestore();
    await assertFails(updateDoc(doc(db, 'config', 'cuposIA'), { chat: 100000 }));
    await assertFails(setDoc(doc(db, 'config', 'cuposIA'), { chat: 100000 }));
  });
});

describe('almacén real del cupo sobre el emulador', () => {
  it('30 llamadas simultáneas de chat: exactamente 15 pasan y el documento queda en 15', async () => {
    const deps = await depsCon();
    const rs = await Promise.all(Array.from({ length: 30 }, async () => {
      const res = resFalsa();
      const reserva = await reservarCupoIA('u1', 'chat', res, deps);
      return { reserva, res };
    }));
    expect(rs.filter(r => r.reserva)).toHaveLength(15);
    expect(rs.filter(r => r.res.code === 429 && r.res.body.code === 'cupo_diario')).toHaveLength(15);
    const snap = await admin.collection('usoIA').doc('u1_2026-12-13').get();
    expect(snap.get('usos.chat')).toBe(15);
    expect(snap.get('rutas.chat')).toBe(15);
    expect(snap.get('uid')).toBe('u1');
    expect(snap.get('fecha')).toBe('2026-12-13');
  });

  it('extracción de documento y video comparten 3; otro usuario y otro día tienen su propio contador', async () => {
    const deps = await depsCon();
    const pedir = async (uid: string, ruta: any, d = deps) => { const res = resFalsa(); const reserva = await reservarCupoIA(uid, ruta, res, d); return { reserva, res }; };
    expect((await pedir('u1', 'extract-document')).reserva).not.toBeNull();
    expect((await pedir('u1', 'extract-video')).reserva).not.toBeNull();
    expect((await pedir('u1', 'extract-video')).reserva).not.toBeNull();
    expect((await pedir('u1', 'extract-document')).res.code).toBe(429);
    expect((await pedir('u2', 'extract-document')).reserva).not.toBeNull();
    const manana: DepsCupo = { ...deps, ahora: () => new Date('2026-12-14T05:00:00Z') };
    expect((await pedir('u1', 'extract-document', manana)).reserva).not.toBeNull();
    const doc1 = await admin.collection('usoIA').doc('u1_2026-12-13').get();
    expect(doc1.get('usos.extraccion')).toBe(3);
    expect(doc1.get('rutas.extract-video')).toBe(2);
    expect(doc1.get('rutas.extract-document')).toBe(1);
    expect((await admin.collection('usoIA').doc('u1_2026-12-14').get()).get('usos.extraccion')).toBe(1);
  });

  it('registra tokens por grupo (acumulados) y la reserva liberada baja el contador', async () => {
    const deps = await depsCon();
    const res = resFalsa();
    const a = (await reservarCupoIA('u1', 'categorize', res, deps))!;
    await a.registrar({ promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 });
    const b = (await reservarCupoIA('u1', 'review-expense', resFalsa(), deps))!;
    await b.registrar({ promptTokenCount: 50, candidatesTokenCount: 10, thoughtsTokenCount: 5, totalTokenCount: 65 });
    let snap = await admin.collection('usoIA').doc('u1_2026-12-13').get();
    expect(snap.get('usos.auxiliares')).toBe(2);
    expect(snap.get('tokens.auxiliares')).toEqual({ prompt: 150, salida: 30, pensamiento: 5, total: 185, llamadas: 2 });
    await b.liberar();
    snap = await admin.collection('usoIA').doc('u1_2026-12-13').get();
    expect(snap.get('usos.auxiliares')).toBe(1);
    expect(snap.get('rutas.review-expense')).toBe(0);
    expect(snap.get('rutas.categorize')).toBe(1);
  });

  it('lee los topes de config/cuposIA (con valores inválidos cae a los de por defecto)', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'config', 'cuposIA'), { chat: 2, extraccion: -1 });
    });
    const deps = await depsCon();
    expect((await reservarCupoIA('u1', 'chat', resFalsa(), deps))).not.toBeNull();
    expect((await reservarCupoIA('u1', 'chat', resFalsa(), deps))).not.toBeNull();
    const res = resFalsa();
    expect(await reservarCupoIA('u1', 'chat', res, deps)).toBeNull();
    expect(res.body).toMatchObject({ code: 'cupo_diario', limite: 2 });
    // extraccion inválido -> 3 por defecto
    for (let i = 0; i < 3; i++) expect(await reservarCupoIA('u1', 'extract-video', resFalsa(), deps)).not.toBeNull();
    expect(await reservarCupoIA('u1', 'extract-video', resFalsa(), deps)).toBeNull();
  });
});
