import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;
const ALICE = 'alice-uid';
const BOB = 'bob-uid';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-findream-rules',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});
afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'users', ALICE), { nombre: 'Alice' });
    await setDoc(doc(ctx.firestore(), 'users', ALICE, 'consentLog', 'e1'), { type: 'legal', action: 'granted', at: new Date() });
  });
});

const asAlice = () => env.authenticatedContext(ALICE).firestore();
const asBob = () => env.authenticatedContext(BOB).firestore();

const consentimiento = () => ({
  termsVersion: 'v1.0',
  privacyVersion: 'v1.0',
  acceptedAt: serverTimestamp(),
  method: 'registro_email',
  declaredAdult: true,
  language: 'ES',
  country: 'CO',
});

describe('legalConsent y consentLog', () => {
  it('el dueño puede guardar un legalConsent válido', async () => {
    await assertSucceeds(updateDoc(doc(asAlice(), 'users', ALICE), { legalConsent: consentimiento() }));
  });

  it('rechaza legalConsent sin mayoría de edad o con fecha inventada', async () => {
    await assertFails(updateDoc(doc(asAlice(), 'users', ALICE), {
      legalConsent: { ...consentimiento(), declaredAdult: false },
    }));
    await assertFails(updateDoc(doc(asAlice(), 'users', ALICE), {
      legalConsent: { ...consentimiento(), acceptedAt: new Date('2020-01-01') },
    }));
  });

  it('el dueño puede agregar un evento y leerlo, pero no editarlo ni borrarlo', async () => {
    await assertSucceeds(addDoc(collection(asAlice(), 'users', ALICE, 'consentLog'), {
      type: 'iaFinn', action: 'granted', version: 'v1.0', at: serverTimestamp(),
    }));
    await assertSucceeds(getDoc(doc(asAlice(), 'users', ALICE, 'consentLog', 'e1')));
    await assertFails(updateDoc(doc(asAlice(), 'users', ALICE, 'consentLog', 'e1'), { action: 'revoked' }));
    await assertFails(deleteDoc(doc(asAlice(), 'users', ALICE, 'consentLog', 'e1')));
  });

  it('otro usuario no puede leer ni escribir consentLog ajeno', async () => {
    await assertFails(getDoc(doc(asBob(), 'users', ALICE, 'consentLog', 'e1')));
    await assertFails(setDoc(doc(asBob(), 'users', ALICE, 'consentLog', 'x'), {
      type: 'legal', action: 'granted', at: serverTimestamp(),
    }));
  });

  it('nadie puede leer aceptacionesArchivo desde el cliente', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'aceptacionesArchivo', ALICE), { uid: ALICE });
    });
    await assertFails(getDoc(doc(asAlice(), 'aceptacionesArchivo', ALICE)));
  });
});
