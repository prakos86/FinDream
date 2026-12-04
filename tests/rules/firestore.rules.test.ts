import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

let env: RulesTestEnvironment;

const ALICE = 'alice-uid';
const BOB = 'bob-uid';
const ALICE_EMAIL = 'alice@example.com';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-findream-rules',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8') },
  });
});
afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  // Datos iniciales, escritos sin pasar por las reglas
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', ALICE), { nombre: 'Alice' });
    await setDoc(doc(db, 'users', ALICE, 'paises', 'CO'), { saldo: 100 });
    await setDoc(doc(db, 'users', BOB), { nombre: 'Bob' });
    await setDoc(doc(db, 'users', ALICE_EMAIL), { nombre: 'Alice (legacy)', pin: '1234' });
    await setDoc(doc(db, 'users', ALICE_EMAIL, 'paises', 'CO'), { saldo: 50 });
    await setDoc(doc(db, 'otra', 'cosa'), { x: 1 });
  });
});

const asAlice = () => env.authenticatedContext(ALICE).firestore();
const asBob = () => env.authenticatedContext(BOB).firestore();
const anon = () => env.unauthenticatedContext().firestore();
// Token de Google/Email con correo. `email_verified` configurable.
const withEmail = (uid: string, email: string, verified: boolean) =>
  env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
// Sesion anonima de Firebase: tiene uid pero no correo.
const anonymousSession = () =>
  env.authenticatedContext('anon-uid', { firebase: { sign_in_provider: 'anonymous' } }).firestore();

describe('borrar mis datos / eliminar cuenta', () => {
  it('el dueno puede borrar paises/CO, paises/CL y su documento principal', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'users', ALICE, 'paises', 'CL'), { saldo: 1 });
    });
    const db = asAlice();
    await assertSucceeds(deleteDoc(doc(db, 'users', ALICE, 'paises', 'CO')));
    await assertSucceeds(deleteDoc(doc(db, 'users', ALICE, 'paises', 'CL')));
    await assertSucceeds(deleteDoc(doc(db, 'users', ALICE)));
    // Borrar un documento que no existe tambien se permite (cuentas de un solo pais)
    await assertSucceeds(deleteDoc(doc(db, 'users', ALICE, 'paises', 'CL')));
  });
  it('otro usuario no puede borrar los datos de Alice', async () => {
    const db = asBob();
    await assertFails(deleteDoc(doc(db, 'users', ALICE, 'paises', 'CO')));
    await assertFails(deleteDoc(doc(db, 'users', ALICE)));
  });
  it('sin sesion no se puede borrar nada', async () => {
    await assertFails(deleteDoc(doc(anon(), 'users', ALICE)));
  });
});

describe('users/{uid}: dueno', () => {
  it('puede leer su documento', async () => {
    await assertSucceeds(getDoc(doc(asAlice(), 'users', ALICE)));
  });
  it('puede crear, actualizar y borrar su documento', async () => {
    const db = env.authenticatedContext('nuevo-uid').firestore();
    await assertSucceeds(setDoc(doc(db, 'users', 'nuevo-uid'), { nombre: 'Nuevo' }));
    await assertSucceeds(updateDoc(doc(db, 'users', 'nuevo-uid'), { nombre: 'Cambiado' }));
    await assertSucceeds(deleteDoc(doc(db, 'users', 'nuevo-uid')));
  });
  it('puede leer y escribir sus subcolecciones (paises/CO, paises/CL)', async () => {
    const db = asAlice();
    await assertSucceeds(getDoc(doc(db, 'users', ALICE, 'paises', 'CO')));
    await assertSucceeds(setDoc(doc(db, 'users', ALICE, 'paises', 'CL'), { saldo: 1 }));
    await assertSucceeds(getDocs(collection(db, 'users', ALICE, 'paises')));
  });
  it('puede escribir en subrutas profundas', async () => {
    await assertSucceeds(setDoc(doc(asAlice(), 'users', ALICE, 'a', 'b', 'c', 'd'), { ok: true }));
  });
});

describe('users/{uid}: otros usuarios y sin sesion', () => {
  it('otro usuario autenticado no puede leer ni escribir el documento', async () => {
    await assertFails(getDoc(doc(asBob(), 'users', ALICE)));
    await assertFails(setDoc(doc(asBob(), 'users', ALICE), { nombre: 'hack' }));
    await assertFails(updateDoc(doc(asBob(), 'users', ALICE), { nombre: 'hack' }));
    await assertFails(deleteDoc(doc(asBob(), 'users', ALICE)));
  });
  it('otro usuario no puede acceder a las subcolecciones', async () => {
    await assertFails(getDoc(doc(asBob(), 'users', ALICE, 'paises', 'CO')));
    await assertFails(setDoc(doc(asBob(), 'users', ALICE, 'paises', 'CO'), { saldo: 999 }));
    await assertFails(getDocs(collection(asBob(), 'users', ALICE, 'paises')));
  });
  it('sin sesion no puede leer ni escribir', async () => {
    await assertFails(getDoc(doc(anon(), 'users', ALICE)));
    await assertFails(setDoc(doc(anon(), 'users', ALICE), { nombre: 'x' }));
    await assertFails(getDoc(doc(anon(), 'users', ALICE, 'paises', 'CO')));
    await assertFails(setDoc(doc(anon(), 'users', 'cualquiera'), { nombre: 'x' }));
  });
  it('no se puede listar la coleccion users (ni como usuario autenticado)', async () => {
    await assertFails(getDocs(collection(asAlice(), 'users')));
    await assertFails(getDocs(collection(anon(), 'users')));
  });
  it('una sesion anonima de Firebase no es dueña de documentos ajenos', async () => {
    // (antes de PR #5 cualquier anonimo era "dueno")
    await assertFails(getDoc(doc(anonymousSession(), 'users', ALICE)));
    await assertFails(setDoc(doc(anonymousSession(), 'users', ALICE), { x: 1 }));
    await assertFails(setDoc(doc(anonymousSession(), 'users', ALICE_EMAIL), { x: 1 }));
  });
  it('una sesion anonima si puede usar su propio users/{uid}', async () => {
    await assertSucceeds(setDoc(doc(anonymousSession(), 'users', 'anon-uid'), { x: 1 }));
  });
});

describe('users/{email} (legacy): solo lectura puntual con correo verificado', () => {
  it('permite get del documento legacy con correo verificado que coincide', async () => {
    await assertSucceeds(getDoc(doc(withEmail(ALICE, ALICE_EMAIL, true), 'users', ALICE_EMAIL)));
  });
  it('permite get de paises/* del documento legacy con correo verificado', async () => {
    await assertSucceeds(
      getDoc(doc(withEmail(ALICE, ALICE_EMAIL, true), 'users', ALICE_EMAIL, 'paises', 'CO')),
    );
  });
  it('compara el correo sin distinguir mayusculas del token', async () => {
    await assertSucceeds(getDoc(doc(withEmail(ALICE, 'Alice@Example.COM', true), 'users', ALICE_EMAIL)));
  });
  it('niega get si el correo NO esta verificado', async () => {
    await assertFails(getDoc(doc(withEmail(ALICE, ALICE_EMAIL, false), 'users', ALICE_EMAIL)));
  });
  it('niega get si el token no trae email_verified', async () => {
    const db = env.authenticatedContext(ALICE, { email: ALICE_EMAIL }).firestore();
    await assertFails(getDoc(doc(db, 'users', ALICE_EMAIL)));
  });
  it('niega get si el token no trae correo', async () => {
    const db = env.authenticatedContext(ALICE, { email_verified: true }).firestore();
    await assertFails(getDoc(doc(db, 'users', ALICE_EMAIL)));
  });
  it('niega get si el correo verificado es de otra persona', async () => {
    await assertFails(getDoc(doc(withEmail(BOB, 'bob@example.com', true), 'users', ALICE_EMAIL)));
  });
  it('niega get sin sesion', async () => {
    await assertFails(getDoc(doc(anon(), 'users', ALICE_EMAIL)));
  });
  it('niega listar el documento legacy / sus subcolecciones, aun verificado', async () => {
    const db = withEmail(ALICE, ALICE_EMAIL, true);
    await assertFails(getDocs(collection(db, 'users', ALICE_EMAIL, 'paises')));
    await assertFails(getDocs(collection(db, 'users')));
  });
  it('niega crear, actualizar y borrar el documento legacy, aun verificado', async () => {
    const db = withEmail(ALICE, ALICE_EMAIL, true);
    await assertFails(setDoc(doc(db, 'users', ALICE_EMAIL), { nombre: 'x' }));
    await assertFails(updateDoc(doc(db, 'users', ALICE_EMAIL), { nombre: 'x' }));
    await assertFails(deleteDoc(doc(db, 'users', ALICE_EMAIL)));
    await assertFails(setDoc(doc(db, 'users', ALICE_EMAIL, 'paises', 'CL'), { saldo: 1 }));
    await assertFails(deleteDoc(doc(db, 'users', ALICE_EMAIL, 'paises', 'CO')));
  });
  it('un correo verificado no da acceso al documento de otro uid', async () => {
    await assertFails(getDoc(doc(withEmail(ALICE, ALICE_EMAIL, true), 'users', BOB)));
  });
  it('una vez migrado, la copia en users/{uid} es escribible por su dueno', async () => {
    const db = withEmail(ALICE, ALICE_EMAIL, true);
    await assertSucceeds(setDoc(doc(db, 'users', ALICE), { nombre: 'Alice', migradoDesdeCorreo: true }));
  });
});

describe('otras rutas: denegadas por defecto', () => {
  it('no se puede leer ni escribir fuera de users', async () => {
    await assertFails(getDoc(doc(asAlice(), 'otra', 'cosa')));
    await assertFails(setDoc(doc(asAlice(), 'otra', 'cosa'), { x: 2 }));
    await assertFails(setDoc(doc(asAlice(), 'publico', 'nuevo'), { x: 2 }));
    await assertFails(getDoc(doc(anon(), 'otra', 'cosa')));
  });
});

// Presupuestos y alertas: viven en users/{uid} (campos `presupuestos` y `alertasPresupuesto`)
// y en users/{uid}/paises/{CO|CL}. No necesitan reglas nuevas: solo el dueño accede.
describe('presupuestos (sin reglas nuevas, solo dueño)', () => {
  const datos = {
    presupuestos: [{ id: 'p1', moneda: 'COP', categoria: 'Alimentación', limite: 800000, creadoEn: '2026-12-01T00:00:00.000Z' }],
    alertasPresupuesto: ['2026-12|COP|cat:alimentacion|80'],
  };

  it('el dueño guarda, lee, edita y borra presupuestos y alertas en su documento', async () => {
    const ref = doc(asAlice(), 'users', ALICE);
    await assertSucceeds(setDoc(ref, datos, { merge: true }));
    const snap = await assertSucceeds(getDoc(ref));
    expect(snap.data()?.presupuestos[0].limite).toBe(800000);
    await assertSucceeds(updateDoc(ref, { 'presupuestos': [], alertasPresupuesto: [] }));
    expect((await getDoc(ref)).data()?.presupuestos).toEqual([]);
  });

  it('el dueño guarda presupuestos en el documento de país (usuario con paises/CO y paises/CL)', async () => {
    await assertSucceeds(setDoc(doc(asAlice(), 'users', ALICE, 'paises', 'CO'), datos, { merge: true }));
    await assertSucceeds(setDoc(doc(asAlice(), 'users', ALICE, 'paises', 'CL'), { ...datos, presupuestos: [] }, { merge: true }));
    await assertSucceeds(getDoc(doc(asAlice(), 'users', ALICE, 'paises', 'CL')));
  });

  it('otro usuario no puede leer ni escribir los presupuestos de Alice', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'users', ALICE), datos, { merge: true });
    });
    await assertFails(getDoc(doc(asBob(), 'users', ALICE)));
    await assertFails(setDoc(doc(asBob(), 'users', ALICE), datos, { merge: true }));
    await assertFails(updateDoc(doc(asBob(), 'users', ALICE), { presupuestos: [] }));
    await assertFails(setDoc(doc(asBob(), 'users', ALICE, 'paises', 'CO'), datos, { merge: true }));
    await assertFails(getDoc(doc(asBob(), 'users', ALICE, 'paises', 'CO')));
  });

  it('sin sesión o con sesión anónima no hay acceso a los presupuestos de nadie', async () => {
    await assertFails(setDoc(doc(anon(), 'users', ALICE), datos, { merge: true }));
    await assertFails(getDoc(doc(anon(), 'users', ALICE)));
    await assertFails(setDoc(doc(anonymousSession(), 'users', ALICE), datos, { merge: true }));
  });

  it('un correo verificado no da acceso de escritura al documento de otro uid', async () => {
    await assertFails(setDoc(doc(withEmail(BOB, ALICE_EMAIL, true), 'users', ALICE), datos, { merge: true }));
  });

  it('no se puede listar la colección users para encontrar presupuestos ajenos', async () => {
    await assertFails(getDocs(collection(asBob(), 'users')));
  });
});

// Notificaciones push del servidor: las suscripciones viven en la colección de nivel superior
// `pushSuscripciones`, que solo usa el servidor con Firebase Admin (que no pasa por las reglas).
// Los clientes no pueden leerla ni escribirla (cae en el "deny" por defecto), sin reglas nuevas.
describe('push del servidor (sin reglas nuevas)', () => {
  it('ningún cliente puede leer, listar ni escribir pushSuscripciones', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'pushSuscripciones', 'abc'), { uid: ALICE, endpoint: 'https://push.example/x' });
    });
    await assertFails(getDoc(doc(asAlice(), 'pushSuscripciones', 'abc')));
    await assertFails(getDocs(collection(asAlice(), 'pushSuscripciones')));
    await assertFails(setDoc(doc(asAlice(), 'pushSuscripciones', 'nueva'), { uid: ALICE }));
    await assertFails(deleteDoc(doc(asAlice(), 'pushSuscripciones', 'abc')));
    await assertFails(getDoc(doc(anon(), 'pushSuscripciones', 'abc')));
  });

  it('el dueño marca alertas pendientes de push (arrayUnion) en su documento y en el de país', async () => {
    await assertSucceeds(setDoc(doc(asAlice(), 'users', ALICE), { alertasPendientesPush: arrayUnion('2026-12|COP|cat:alimentacion|80') }, { merge: true }));
    await assertSucceeds(setDoc(doc(asAlice(), 'users', ALICE, 'paises', 'CO'), { alertasPendientesPush: arrayUnion('2026-12|COP|global|100') }, { merge: true }));
    expect((await getDoc(doc(asAlice(), 'users', ALICE))).data()?.alertasPendientesPush).toEqual(['2026-12|COP|cat:alimentacion|80']);
  });

  it('otro usuario no puede marcar alertas pendientes en el documento de Alice', async () => {
    await assertFails(setDoc(doc(asBob(), 'users', ALICE), { alertasPendientesPush: arrayUnion('x') }, { merge: true }));
  });
});
