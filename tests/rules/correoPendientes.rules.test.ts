import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

// Carga desde el correo (Beta): bandeja «Por confirmar», preferencia de activación y formatos candidatos.
let env: RulesTestEnvironment;

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Falta FIRESTORE_EMULATOR_HOST: usa npm run test:rules');
  env = await initializeTestEnvironment({
    projectId: 'demo-findream-rules',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});
afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'alice', 'correoPendientes', 'p1'), {
      reconocido: true, pais: 'CO', recibidoEn: '2026-03-05T10:00:00Z', tipo: 'Gasto', monto: 1000, marcas: [],
    });
    await setDoc(doc(db, 'users', 'alice', 'correoConfig', 'ajustes'), { activa: true });
    await setDoc(doc(db, 'correoFormatos', 'f1'), { dominio: 'ejemplo.com' });
  });
});

const alice = () => env.authenticatedContext('alice').firestore();
const bob = () => env.authenticatedContext('bob').firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('correoPendientes', () => {
  it('el dueño lee, lista y borra', async () => {
    await assertSucceeds(getDoc(doc(alice(), 'users', 'alice', 'correoPendientes', 'p1')));
    await assertSucceeds(getDocs(collection(alice(), 'users', 'alice', 'correoPendientes')));
    await assertSucceeds(deleteDoc(doc(alice(), 'users', 'alice', 'correoPendientes', 'p1')));
  });
  it('el dueño no crea ni modifica avisos', async () => {
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoPendientes', 'p2'), { reconocido: false, pais: 'CO' }));
    await assertFails(updateDoc(doc(alice(), 'users', 'alice', 'correoPendientes', 'p1'), { monto: 5 }));
  });
  it('otro usuario y un anónimo no pueden nada', async () => {
    for (const db of [bob(), anon()]) {
      await assertFails(getDoc(doc(db, 'users', 'alice', 'correoPendientes', 'p1')));
      await assertFails(getDocs(collection(db, 'users', 'alice', 'correoPendientes')));
      await assertFails(setDoc(doc(db, 'users', 'alice', 'correoPendientes', 'p3'), { pais: 'CO' }));
      await assertFails(updateDoc(doc(db, 'users', 'alice', 'correoPendientes', 'p1'), { monto: 5 }));
      await assertFails(deleteDoc(doc(db, 'users', 'alice', 'correoPendientes', 'p1')));
    }
  });
  it('no se pueden crear subdocumentos dentro de un pendiente', async () => {
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoPendientes', 'p1', 'extra', 'x'), { a: 1 }));
  });
});

describe('correoConfig', () => {
  it('el dueño lee y cambia su preferencia', async () => {
    await assertSucceeds(getDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes')));
    await assertSucceeds(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { activa: false }));
    await assertSucceeds(deleteDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes')));
  });
  it('rechaza campos extra, valores no booleanos y otros documentos', async () => {
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { activa: 'si' }));
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { activa: true, otro: 1 }));
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'otro'), { activa: true }));
  });
  it('otro usuario no puede leerla ni cambiarla', async () => {
    await assertFails(getDoc(doc(bob(), 'users', 'alice', 'correoConfig', 'ajustes')));
    await assertFails(setDoc(doc(bob(), 'users', 'alice', 'correoConfig', 'ajustes'), { activa: true }));
    await assertFails(deleteDoc(doc(bob(), 'users', 'alice', 'correoConfig', 'ajustes')));
  });
});

describe('correoFormatos', () => {
  it('ningún cliente los lee ni escribe', async () => {
    for (const db of [alice(), bob(), anon()]) {
      await assertFails(getDoc(doc(db, 'correoFormatos', 'f1')));
      await assertFails(getDocs(collection(db, 'correoFormatos')));
      await assertFails(setDoc(doc(db, 'correoFormatos', 'f2'), { dominio: 'x.com' }));
    }
  });
});

describe('las demás subcolecciones siguen igual', () => {
  it('el dueño sigue leyendo y escribiendo paises/CO', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'users', 'alice', 'paises', 'CO'), { transacciones: [] }));
    await assertSucceeds(getDoc(doc(alice(), 'users', 'alice', 'paises', 'CO')));
    await assertFails(getDoc(doc(bob(), 'users', 'alice', 'paises', 'CO')));
  });
});

describe('direcciones de reenvío: correoTokens y token en ajustes', () => {
  const TOKEN = 'abcdefghijkmnpqrstuv';
  const OTRO = 'zyxwvutsrqpnmkjihgfe';

  it('el dueño crea su token y nadie puede leerlo ni listarlo', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'correoTokens', TOKEN), { uid: 'alice', creadoEn: new Date() }));
    for (const db of [alice(), bob(), anon()]) {
      await assertFails(getDoc(doc(db, 'correoTokens', TOKEN)));
    }
    await assertFails(getDocs(collection(alice(), 'correoTokens')));
  });
  it('no se puede crear un token a nombre de otro, con formato inválido ni modificarlo', async () => {
    await assertFails(setDoc(doc(bob(), 'correoTokens', TOKEN), { uid: 'alice' }));
    await assertFails(setDoc(doc(alice(), 'correoTokens', 'corto'), { uid: 'alice' }));
    await assertFails(setDoc(doc(alice(), 'correoTokens', OTRO), { uid: 'alice', extra: 1 }));
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'correoTokens', TOKEN), { uid: 'alice' }); });
    await assertFails(setDoc(doc(bob(), 'correoTokens', TOKEN), { uid: 'bob' }));
    await assertFails(updateDoc(doc(alice(), 'correoTokens', TOKEN), { uid: 'bob' }));
  });
  it('solo el dueño borra su token', async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'correoTokens', TOKEN), { uid: 'alice' }); });
    await assertFails(deleteDoc(doc(bob(), 'correoTokens', TOKEN)));
    await assertSucceeds(deleteDoc(doc(alice(), 'correoTokens', TOKEN)));
  });
  it('el dueño guarda un token válido en sus ajustes sin pisar lo del worker', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { token: TOKEN, actualizadaEn: new Date() }, { merge: true }));
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { token: 'malo' }, { merge: true }));
    await assertFails(setDoc(doc(bob(), 'users', 'alice', 'correoConfig', 'ajustes'), { token: OTRO }, { merge: true }));
  });
  it('el dueño no puede escribir la verificación ni ultimoCorreoEn', async () => {
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { verificacion: { codigo: '1' } }, { merge: true }));
    await assertFails(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { ultimoCorreoEn: new Date() }, { merge: true }));
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'users', 'alice', 'correoConfig', 'ajustes'), { activa: true, verificacion: { proveedor: 'gmail', codigo: '123456789' } });
    });
    await assertSucceeds(setDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes'), { activa: false, actualizadaEn: new Date() }, { merge: true }));
    await assertSucceeds(getDoc(doc(alice(), 'users', 'alice', 'correoConfig', 'ajustes')));
  });
});
