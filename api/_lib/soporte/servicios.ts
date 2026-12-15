// Almacén real de los reportes de soporte sobre Firestore del servidor (cliente de Google Cloud, no pasa por las reglas).
// Mismo patrón que el cupo diario de IA (api/_lib/cupoDiarioFirestore.ts).
import type { Firestore } from '@google-cloud/firestore';
import { firestoreDeEntorno } from '../firestoreEntorno.js';
import { getFirebaseProjectId } from '../security.js';
import {
  COLECCION_LIMITES_SOPORTE,
  COLECCION_SOPORTE,
  generarIdReporte,
  type AlmacenSoporte,
  type DepsSoporte,
} from './logica.js';

/**
 * soporte/{id} → { id, uid, tipo, descripcion, pantalla, idioma, version, pais, moneda, agente, fecha, creadoEn,
 *                  contacto (correo o null), estado: 'nuevo', reenvio?: { estado, en } }
 * soporteLimites/{uid}_{AAAA-MM-DD} → { uid, fecha, n, actualizadoEn }
 * Reporte y contador se escriben en la MISMA transacción: ni se guarda de más ni se cuenta un reporte que no se guardó.
 */
export const crearAlmacenSoporteFirestore = async (db: Firestore): Promise<AlmacenSoporte> => {
  const { Timestamp } = await import('@google-cloud/firestore');
  return {
    guardar: (doc, fechaDia, limite) => db.runTransaction(async t => {
      const refLimite = db.collection(COLECCION_LIMITES_SOPORTE).doc(`${doc.uid}_${fechaDia}`);
      const snap = await t.get(refLimite);
      const usado = Number(snap.get('n')) || 0;
      if (usado >= limite) return { ok: false as const, usado };
      t.create(db.collection(COLECCION_SOPORTE).doc(doc.id), {
        ...doc,
        creadoEn: Timestamp.fromDate(new Date(doc.creadoEn)),
      });
      t.set(refLimite, { uid: doc.uid, fecha: fechaDia, n: usado + 1, actualizadoEn: Timestamp.now() }, { merge: true });
      return { ok: true as const, usado: usado + 1 };
    }),
    marcarReenvio: async (id, estado, en) => {
      await db.collection(COLECCION_SOPORTE).doc(id).set({ reenvio: { estado, en: Timestamp.fromDate(en) } }, { merge: true });
    },
  };
};

let almacenEnCache: AlmacenSoporte | null = null;

/** Dependencias reales para /api/soporte/reportar. */
export const depsSoporteReales = (): DepsSoporte => ({
  almacen: async () => {
    if (almacenEnCache) return almacenEnCache;
    const db = await firestoreDeEntorno(getFirebaseProjectId());
    if (!db) return null;
    almacenEnCache = await crearAlmacenSoporteFirestore(db);
    return almacenEnCache;
  },
  ahora: () => new Date(),
  env: process.env,
  fetch: (url, init) => fetch(url, init),
  generarId: generarIdReporte,
});
