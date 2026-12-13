import type { User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { stripSecrets } from './security';
import { sinCamposDePlan } from './planes';

/**
 * Los documentos de usuario viven en `users/{uid}` (uid de Firebase Auth).
 * Versiones anteriores usaban `users/{email}`. Esta migracion copia, una sola vez,
 * `users/{email}` (y `users/{email}/paises/{CO|CL}`) a `users/{uid}` cuando:
 *   - el usuario inicio sesion con una cuenta real (no anonima),
 *   - su correo esta verificado (Google o Email/Password verificado),
 *   - y `users/{uid}` todavia no existe.
 * Las reglas de Firestore solo permiten leer el documento legacy en ese caso.
 * El documento legacy NO se modifica ni se borra (las reglas no lo permiten).
 */
export async function migrateLegacyEmailDoc(user: User): Promise<boolean> {
  if (!user || user.isAnonymous || !user.email || !user.emailVerified) return false;
  const emailKey = user.email.toLowerCase().trim();
  if (!emailKey || emailKey === user.uid) return false;

  const uidRef = doc(db, 'users', user.uid);
  const uidSnap = await getDoc(uidRef);
  if (uidSnap.exists()) return false;

  let legacySnap;
  try {
    legacySnap = await getDoc(doc(db, 'users', emailKey));
  } catch (e) {
    console.warn('[migracion] No se pudo leer el documento legacy', e);
    return false;
  }
  if (!legacySnap.exists()) return false;

  // Copiar primero las subcolecciones por pais (usuarios multi-pais / admin),
  // y al final el documento principal: su existencia marca la migracion como completa.
  for (const pais of ['CO', 'CL']) {
    try {
      const paisSnap = await getDoc(doc(db, 'users', emailKey, 'paises', pais));
      if (paisSnap.exists()) {
        await setDoc(doc(db, 'users', user.uid, 'paises', pais), sinCamposDePlan(stripSecrets(paisSnap.data())));
      }
    } catch (e) {
      console.warn(`[migracion] No se pudo copiar paises/${pais}`, e);
      return false; // reintenta en el proximo inicio de sesion
    }
  }

  const data = sinCamposDePlan(stripSecrets(legacySnap.data()));
  await setDoc(uidRef, {
    ...data,
    migradoDesdeCorreo: true,
    migradoEn: new Date().toISOString(),
  });
  return true;
}

/** Carga (o crea) el perfil en `users/{uid}`, migrando antes el doc legacy si aplica. */
export async function loadOrCreateUserProfile(user: User, defaults: Record<string, any>): Promise<any> {
  try {
    await migrateLegacyEmailDoc(user);
  } catch (e) {
    console.warn('[migracion] Error migrando documento legacy', e);
  }
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return stripSecrets(snap.data());
  const prof = sinCamposDePlan(stripSecrets(defaults));
  await setDoc(ref, prof, { merge: true }); // merge: no borra un paisPreferido guardado entre la lectura y la escritura
  return prof;
}
