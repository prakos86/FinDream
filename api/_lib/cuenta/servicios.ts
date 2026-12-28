import type { Firestore } from '@google-cloud/firestore';
import { firestoreDeEntorno } from '../firestoreEntorno.js';
import { getFirebaseProjectId } from '../security.js';
import type { AlmacenBorrado } from './logica.js';

const borrarConsulta = async (db: Firestore, coleccion: string, uid: string) => {
  const snap = await db.collection(coleccion).where('uid', '==', uid).get();
  if (snap.empty) return;
  const lote = db.batch();
  snap.docs.forEach(d => lote.delete(d.ref));
  await lote.commit();
};

export const crearAlmacenBorrado = (db: Firestore): AlmacenBorrado => ({
  leerUsuario: async uid => {
    const snap = await db.collection('users').doc(uid).get();
    return snap.exists ? (snap.data() as Record<string, unknown>) : null;
  },
  listarSubcoleccion: async (uid, nombre) => {
    const snap = await db.collection('users').doc(uid).collection(nombre).get();
    return snap.docs.map(d => d.id);
  },
  borrarDoc: async ruta => {
    await db.doc(ruta.join('/')).delete();
  },
  escribirUsuario: async (uid, datos) => {
    await db.collection('users').doc(uid).set(datos, { merge: false });
  },
  borrarPorUid: (coleccion, uid) => borrarConsulta(db, coleccion, uid),
  borrarDocPorId: async (coleccion, id) => {
    await db.collection(coleccion).doc(id).delete();
  },
  listarConsentLog: async uid => {
    const snap = await db.collection('users').doc(uid).collection('consentLog').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  archivarConsentimiento: async (uid, eventos, legalConsent) => {
    const hasta = new Date();
    hasta.setFullYear(hasta.getFullYear() + 2);
    await db.collection('aceptacionesArchivo').doc(uid).set({
      uid,
      legalConsent: legalConsent ?? null,
      eventos,
      archivadoEn: new Date().toISOString(),
      conservarHasta: hasta.toISOString(),
    });
  },
  leerAjustesCorreo: async uid => {
    const snap = await db.collection('users').doc(uid).collection('correoConfig').doc('ajustes').get();
    if (!snap.exists) return null;
    const token = snap.get('token');
    return typeof token === 'string' ? { token } : {};
  },
});

export const almacenBorradoDeEntorno = async (): Promise<AlmacenBorrado | null> => {
  const db = await firestoreDeEntorno(getFirebaseProjectId());
  if (!db) return null;
  return crearAlmacenBorrado(db);
};
