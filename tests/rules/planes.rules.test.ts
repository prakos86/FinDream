import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, arrayUnion, deleteDoc, deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// Campos del plan (plan, planHasta, codigoCanjeado) y modo de solo lectura. Ver docs/planes-codigos.md.
let env: RulesTestEnvironment;
const ALICE = 'alice-uid';
const BOB = 'bob-uid';

const PASADO = Timestamp.fromDate(new Date('2020-01-01T00:00:00Z'));
const FUTURO = Timestamp.fromDate(new Date('2099-01-01T00:00:00Z'));

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-findream-rules',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});
afterAll(async () => { await env?.cleanup(); });

const sembrar = async (usuarios: Record<string, Record<string, unknown>>, config?: Record<string, unknown>) => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    for (const [uid, datos] of Object.entries(usuarios)) await setDoc(doc(db, 'users', uid), datos);
    if (config) await setDoc(doc(db, 'config', 'planes'), config);
  });
};
beforeEach(async () => { await env.clearFirestore(); });

const asAlice = () => env.authenticatedContext(ALICE).firestore();
const asBob = () => env.authenticatedContext(BOB).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('campos del plan: el cliente no puede escribirlos', () => {
  beforeEach(async () => {
    await sembrar({ [ALICE]: { nombre: 'Alice', plan: 'prueba', planHasta: FUTURO, codigoCanjeado: null } });
  });

  it('el dueño puede LEER su plan', async () => {
    const snap = await assertSucceeds(getDoc(doc(asAlice(), 'users', ALICE)));
    expect(snap.get('plan')).toBe('prueba');
  });

  it('no puede cambiar plan, planHasta ni codigoCanjeado (updateDoc ni setDoc con merge)', async () => {
    const ref = doc(asAlice(), 'users', ALICE);
    await assertFails(updateDoc(ref, { plan: 'anual' }));
    await assertFails(updateDoc(ref, { planHasta: Timestamp.fromDate(new Date('2100-01-01T00:00:00Z')) }));
    await assertFails(updateDoc(ref, { codigoCanjeado: 'FAMILIA3' }));
    await assertFails(setDoc(ref, { plan: 'anual', planHasta: FUTURO }, { merge: true }));
    await assertFails(updateDoc(ref, { nombre: 'Alice', plan: 'familia' }));
  });

  it('no puede borrar los campos del plan ni reemplazar el documento sin ellos', async () => {
    const ref = doc(asAlice(), 'users', ALICE);
    await assertFails(updateDoc(ref, { plan: deleteField() }));
    await assertFails(updateDoc(ref, { planHasta: deleteField(), codigoCanjeado: deleteField() }));
    await assertFails(setDoc(ref, { nombre: 'Alice' })); // setDoc sin merge los eliminaría
  });

  it('guardar el mismo valor que ya tiene (el perfil leído y reescrito) sí se permite', async () => {
    const ref = doc(asAlice(), 'users', ALICE);
    await assertSucceeds(setDoc(ref, { nombre: 'Alice B', plan: 'prueba', planHasta: FUTURO, codigoCanjeado: null }, { merge: true }));
  });

  it('una cuenta nueva no puede crear su documento con plan', async () => {
    const ref = doc(asBob(), 'users', BOB);
    await assertFails(setDoc(ref, { nombre: 'Bob', plan: 'anual', planHasta: FUTURO }));
    await assertFails(setDoc(ref, { nombre: 'Bob', codigoCanjeado: 'X' }));
    await assertSucceeds(setDoc(ref, { nombre: 'Bob' }));
  });

  it('el resto del perfil se sigue escribiendo igual (merge y arrayUnion)', async () => {
    const ref = doc(asAlice(), 'users', ALICE);
    await assertSucceeds(setDoc(ref, { celular: '3001234567', updatedAt: 'x' }, { merge: true }));
    await assertSucceeds(updateDoc(ref, { alertasPendientesPush: arrayUnion('a') }));
  });

  it('otra cuenta no puede leer ni escribir el plan ajeno; sin sesión tampoco', async () => {
    await assertFails(getDoc(doc(asBob(), 'users', ALICE)));
    await assertFails(updateDoc(doc(asBob(), 'users', ALICE), { plan: 'anual' }));
    await assertFails(updateDoc(doc(anon(), 'users', ALICE), { plan: 'anual' }));
  });

  it('el dueño puede borrar su documento (eliminar cuenta) aunque tenga plan', async () => {
    await assertSucceeds(deleteDoc(doc(asAlice(), 'users', ALICE)));
  });
});

describe('codigos y registro del servidor: sin acceso desde el cliente', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'codigos', 'FAMILIA3'), { activo: true, meses: 3, cupoMax: 10, usos: 0 });
      await setDoc(doc(db, 'planesServidor', ALICE), { plan: 'prueba', planHasta: FUTURO });
    });
  });

  it('no se puede leer, crear, cambiar ni borrar un código (ni el contador de usos)', async () => {
    const db = asAlice();
    await assertFails(getDoc(doc(db, 'codigos', 'FAMILIA3')));
    await assertFails(updateDoc(doc(db, 'codigos', 'FAMILIA3'), { cupoMax: 100000 }));
    await assertFails(updateDoc(doc(db, 'codigos', 'FAMILIA3'), { usos: 0 }));
    await assertFails(setDoc(doc(db, 'codigos', 'MIO'), { activo: true, meses: 24 }));
    await assertFails(deleteDoc(doc(db, 'codigos', 'FAMILIA3')));
  });

  it('no se puede tocar planesServidor/{uid}', async () => {
    const db = asAlice();
    await assertFails(getDoc(doc(db, 'planesServidor', ALICE)));
    await assertFails(setDoc(doc(db, 'planesServidor', ALICE), { plan: 'anual', planHasta: FUTURO }));
    await assertFails(deleteDoc(doc(db, 'planesServidor', ALICE)));
  });
});

describe('config/planes: interruptores solo del servidor', () => {
  it('ningún cliente lee ni escribe config/planes (la app se entera por /api/planes/estado)', async () => {
    await sembrar({}, { activos: false, soloLectura: false });
    await assertFails(getDoc(doc(asAlice(), 'config', 'planes')));
    await assertFails(setDoc(doc(asAlice(), 'config', 'planes'), { activos: true }));
    await assertFails(updateDoc(doc(asAlice(), 'config', 'planes'), { activos: true, soloLectura: true }));
    await assertFails(getDoc(doc(anon(), 'config', 'planes')));
  });

  it('otros documentos de config (p. ej. cuposIA) tampoco son legibles ni escribibles', async () => {
    await assertFails(setDoc(doc(asAlice(), 'config', 'otro'), { x: 1 }));
    await assertFails(getDoc(doc(asAlice(), 'config', 'cuposIA')));
  });
});

describe('solo lectura con el plan vencido', () => {
  const datos = { nombre: 'Alice', transacciones: [], suenos: [], gastosRecurrentes: [], categorias: [] };

  it('interruptor APAGADO (sin documento config/planes): un plan vencido escribe todo', async () => {
    await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } });
    const ref = doc(asAlice(), 'users', ALICE);
    await assertSucceeds(updateDoc(ref, { transacciones: [{ id: '1' }] }));
    await assertSucceeds(updateDoc(ref, { suenos: [{ id: 's' }] }));
    await assertSucceeds(updateDoc(ref, { gastosRecurrentes: [{ id: 'g' }] }));
  });

  it('interruptor con soloLectura:false: tampoco bloquea', async () => {
    await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } }, { soloLectura: false });
    await assertSucceeds(updateDoc(doc(asAlice(), 'users', ALICE), { transacciones: [{ id: '1' }] }));
  });

  it('soloLectura:true pero planes APAGADOS (activos ausente o false): un plan vencido sigue escribiendo todo', async () => {
    await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } }, { soloLectura: true });
    await assertSucceeds(updateDoc(doc(asAlice(), 'users', ALICE), { transacciones: [{ id: '1' }] }));
    await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } }, { activos: false, soloLectura: true });
    await assertSucceeds(updateDoc(doc(asAlice(), 'users', ALICE), { suenos: [{ id: 's' }] }));
  });

  describe('interruptor ENCENDIDO', () => {
    it('plan vencido: no puede agregar ni editar movimientos, sueños ni recurrentes', async () => {
      await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } }, { activos: true, soloLectura: true });
      const ref = doc(asAlice(), 'users', ALICE);
      await assertFails(updateDoc(ref, { transacciones: [{ id: '1' }] }));
      await assertFails(updateDoc(ref, { suenos: [{ id: 's' }] }));
      await assertFails(updateDoc(ref, { gastosRecurrentes: [{ id: 'g' }] }));
      await assertFails(setDoc(ref, { transacciones: [{ id: '1' }] }, { merge: true }));
      await assertFails(updateDoc(ref, { nombre: 'X', transacciones: [{ id: '1' }] }));
    });

    it('plan vencido: lee todo y sigue guardando perfil, categorías y presupuestos', async () => {
      await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } }, { activos: true, soloLectura: true });
      const ref = doc(asAlice(), 'users', ALICE);
      await assertSucceeds(getDoc(ref));
      await assertSucceeds(updateDoc(ref, { nombre: 'Alice B', celular: '300', categorias: [{ nombre: 'x' }], presupuestos: [] }));
    });

    it('plan vencido: puede borrar sus datos y su cuenta', async () => {
      await sembrar({ [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO } }, { activos: true, soloLectura: true });
      await assertSucceeds(deleteDoc(doc(asAlice(), 'users', ALICE)));
    });

    it('plan vigente: escribe todo', async () => {
      await sembrar({ [ALICE]: { ...datos, plan: 'familia', planHasta: FUTURO } }, { activos: true, soloLectura: true });
      const ref = doc(asAlice(), 'users', ALICE);
      await assertSucceeds(updateDoc(ref, { transacciones: [{ id: '1' }] }));
      await assertSucceeds(updateDoc(ref, { gastosRecurrentes: [{ id: 'g' }] }));
    });

    it('sin plan todavía (el servidor aún no lo inicia): no se bloquea nada', async () => {
      await sembrar({ [ALICE]: { ...datos } }, { activos: true, soloLectura: true });
      await assertSucceeds(updateDoc(doc(asAlice(), 'users', ALICE), { transacciones: [{ id: '1' }] }));
    });

    it('el bloqueo es solo del dueño vencido: otra cuenta con plan vigente sigue escribiendo', async () => {
      await sembrar({
        [ALICE]: { ...datos, plan: 'prueba', planHasta: PASADO },
        [BOB]: { ...datos, plan: 'prueba', planHasta: FUTURO },
      }, { activos: true, soloLectura: true });
      await assertFails(updateDoc(doc(asAlice(), 'users', ALICE), { transacciones: [{ id: '1' }] }));
      await assertSucceeds(updateDoc(doc(asBob(), 'users', BOB), { transacciones: [{ id: '1' }] }));
    });

    it('cuenta administradora (datos por país en users/{uid}/paises/*): también se bloquea con el plan vencido', async () => {
      await sembrar({ [ALICE]: { nombre: 'Alice', plan: 'prueba', planHasta: PASADO } }, { activos: true, soloLectura: true });
      await env.withSecurityRulesDisabled(async ctx => {
        await setDoc(doc(ctx.firestore(), 'users', ALICE, 'paises', 'CO'), { transacciones: [], suenos: [] });
      });
      const ref = doc(asAlice(), 'users', ALICE, 'paises', 'CO');
      await assertSucceeds(getDoc(ref));
      await assertFails(updateDoc(ref, { transacciones: [{ id: '1' }] }));
      await assertFails(setDoc(doc(asAlice(), 'users', ALICE, 'paises', 'CL'), { transacciones: [{ id: '1' }] }));
      await assertSucceeds(updateDoc(ref, { categorias: [{ nombre: 'x' }] }));
      await assertSucceeds(deleteDoc(ref));
    });

    it('cuenta administradora con plan vigente: escribe sus países', async () => {
      await sembrar({ [ALICE]: { nombre: 'Alice', plan: 'familia', planHasta: FUTURO } }, { activos: true, soloLectura: true });
      await assertSucceeds(setDoc(doc(asAlice(), 'users', ALICE, 'paises', 'CL'), { transacciones: [{ id: '1' }] }));
    });
  });
});
