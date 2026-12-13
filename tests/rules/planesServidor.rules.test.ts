import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { Firestore } from '@google-cloud/firestore';
import { asegurarPlan, canjearCodigo } from '../../api/_lib/planes/logica';
import { crearAlmacenFirestore } from '../../api/_lib/planes/servicios';

// El almacén REAL del servidor (@google-cloud/firestore) contra el emulador: escribe plan, planHasta y
// codigoCanjeado aunque las reglas se los prohíban al cliente, y el canje es transaccional.
let env: RulesTestEnvironment;
let admin: Firestore;
const projectId = 'demo-findream-rules';
const ahora = new Date('2026-12-13T12:00:00Z');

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

const crearUsuario = (uid: string, datos: Record<string, unknown> = { nombre: uid }) =>
  env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'users', uid), datos); });
const crearCodigo = (id: string, datos: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'codigos', id), datos); });

describe('servidor real sobre el emulador', () => {
  it('inicia la prueba (cuenta nueva) y el cliente la lee pero no puede alterarla', async () => {
    await crearUsuario('u1');
    const almacen = await crearAlmacenFirestore(admin);
    const r = await asegurarPlan(almacen, 'u1', new Date());
    expect(r.estado).toBe('ok');
    expect(r.plan).toBe('prueba');

    const db = env.authenticatedContext('u1').firestore();
    const snap = await getDoc(doc(db, 'users', 'u1'));
    expect(snap.get('plan')).toBe('prueba');
    expect(snap.get('planHasta')).toBeInstanceOf(Timestamp);
    await expect(updateDoc(doc(db, 'users', 'u1'), { plan: 'anual' })).rejects.toThrow();
    // y el registro del servidor existe
    expect((await admin.collection('planesServidor').doc('u1').get()).get('plan')).toBe('prueba');
  });

  it('sin documento users/{uid} no crea nada', async () => {
    const almacen = await crearAlmacenFirestore(admin);
    expect((await asegurarPlan(almacen, 'fantasma', ahora)).estado).toBe('sin_perfil');
    expect((await admin.collection('users').doc('fantasma').get()).exists).toBe(false);
    expect((await admin.collection('planesServidor').doc('fantasma').get()).exists).toBe(false);
  });

  it('canje: valida, guarda el plan familia y suma el uso en una transacción', async () => {
    await crearUsuario('u1');
    await crearCodigo('FAMILIA3', { activo: true, meses: 3, cupoMax: 5, usos: 0, venceEl: Timestamp.fromDate(new Date('2099-01-01T00:00:00Z')) });
    const almacen = await crearAlmacenFirestore(admin);
    const r = await canjearCodigo(almacen, 'u1', 'familia3', ahora);
    expect(r).toMatchObject({ ok: true, meses: 3, estado: { plan: 'familia', planHasta: '2027-04-13T12:00:00.000Z', codigoCanjeado: 'FAMILIA3' } });
    expect((await admin.collection('codigos').doc('FAMILIA3').get()).get('usos')).toBe(1);
    const u = await admin.collection('users').doc('u1').get();
    expect(u.get('plan')).toBe('familia');
    expect(u.get('codigoCanjeado')).toBe('FAMILIA3');
    // segundo intento de la misma cuenta
    expect(await canjearCodigo(almacen, 'u1', 'FAMILIA3', ahora)).toEqual({ ok: false, error: 'YA_USO_CODIGO' });
    expect((await admin.collection('codigos').doc('FAMILIA3').get()).get('usos')).toBe(1);
  });

  it('canjes simultáneos de cuentas distintas no pasan el cupo', async () => {
    const uids = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (const u of uids) await crearUsuario(u);
    await crearCodigo('FAMILIA3', { activo: true, meses: 3, cupoMax: 3, usos: 0 });
    const almacen = await crearAlmacenFirestore(admin);
    const rs = await Promise.all(uids.map(u => canjearCodigo(almacen, u, 'FAMILIA3', ahora)));
    expect(rs.filter(r => r.ok)).toHaveLength(3);
    expect(rs.filter(r => !r.ok && (r as { error: string }).error === 'CUPO_AGOTADO')).toHaveLength(3);
    expect((await admin.collection('codigos').doc('FAMILIA3').get()).get('usos')).toBe(3);
  });

  it('dos canjes simultáneos de la misma cuenta: solo uno gana', async () => {
    await crearUsuario('u1');
    await crearCodigo('FAMILIA3', { activo: true, meses: 3, cupoMax: 10, usos: 0 });
    const almacen = await crearAlmacenFirestore(admin);
    const rs = await Promise.all([1, 2, 3].map(() => canjearCodigo(almacen, 'u1', 'FAMILIA3', ahora)));
    expect(rs.filter(r => r.ok)).toHaveLength(1);
    expect((await admin.collection('codigos').doc('FAMILIA3').get()).get('usos')).toBe(1);
  });

  it('borrar los datos de la cuenta no reinicia la prueba ni permite canjear de nuevo', async () => {
    await crearUsuario('u1');
    await crearCodigo('FAMILIA3', { activo: true, meses: 3, cupoMax: 10, usos: 0 });
    const almacen = await crearAlmacenFirestore(admin);
    await canjearCodigo(almacen, 'u1', 'FAMILIA3', ahora);
    await admin.collection('users').doc('u1').delete();
    await crearUsuario('u1', { nombre: 'de nuevo' }); // el cliente vuelve a crear su perfil, sin plan
    const r = await asegurarPlan(almacen, 'u1', new Date('2026-12-20T12:00:00Z'));
    expect(r).toMatchObject({ plan: 'familia', planHasta: '2027-04-13T12:00:00.000Z', codigoCanjeado: 'FAMILIA3' });
    expect((await admin.collection('users').doc('u1').get()).get('plan')).toBe('familia');
    expect(await canjearCodigo(almacen, 'u1', 'FAMILIA3', ahora)).toEqual({ ok: false, error: 'YA_USO_CODIGO' });
  });

  it('lee el interruptor config/planes', async () => {
    const almacen = await crearAlmacenFirestore(admin);
    expect(await almacen.soloLectura()).toBe(false);
    expect(await almacen.activos()).toBe(false); // sin documento: planes APAGADOS
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'config', 'planes'), { soloLectura: true }); });
    expect(await almacen.soloLectura()).toBe(true);
    expect(await almacen.activos()).toBe(false); // soloLectura sin activos no enciende los planes
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'config', 'planes'), { activos: true, soloLectura: true }); });
    expect(await almacen.activos()).toBe(true);
  });
});
