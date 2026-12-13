// Almacén real del cupo diario de IA sobre Firestore del servidor (ver cupoDiario.ts).
import type { Firestore } from '@google-cloud/firestore';
import { firestoreDeEntorno } from './firestoreEntorno.js';
import { getFirebaseProjectId } from './security.js';
import {
  COLECCION_USO_IA,
  DOC_CUPOS_IA,
  idDocUso,
  leerCupos,
  type AlmacenCupo,
  type DepsCupo,
  type GrupoIA,
} from './cupoDiario.js';

const CACHE_CUPOS_MS = 60_000;

/**
 * Documento usoIA/{uid}_{AAAA-MM-DD}:
 *   { uid, fecha, usos: { chat, extraccion, auxiliares }, rutas: { <ruta>: n },
 *     tokens: { <grupo>: { prompt, salida, pensamiento, total, llamadas } }, actualizadoEn }
 */
export const crearAlmacenCupoFirestore = async (db: Firestore): Promise<AlmacenCupo> => {
  const { FieldValue, Timestamp } = await import('@google-cloud/firestore');
  const ref = (uid: string, fecha: string) => db.collection(COLECCION_USO_IA).doc(idDocUso(uid, fecha));
  let cache: { en: number; cupos: Record<GrupoIA, number> } | null = null;
  return {
    cupos: async () => {
      if (cache && Date.now() - cache.en < CACHE_CUPOS_MS) return cache.cupos;
      const snap = await db.doc(DOC_CUPOS_IA).get();
      cache = { en: Date.now(), cupos: leerCupos(snap.exists ? snap.data() : null) };
      return cache.cupos;
    },
    reservar: (uid, fecha, grupo, ruta, cupo) => db.runTransaction(async t => {
      const r = ref(uid, fecha);
      const snap = await t.get(r);
      const usado = Number(snap.get(`usos.${grupo}`)) || 0;
      if (usado >= cupo) return { ok: false, usado };
      const rutaUsos = Number(snap.get(`rutas.${ruta}`)) || 0;
      t.set(r, {
        uid,
        fecha,
        usos: { [grupo]: usado + 1 },
        rutas: { [ruta]: rutaUsos + 1 },
        actualizadoEn: Timestamp.now(),
      }, { merge: true });
      return { ok: true, usado: usado + 1 };
    }),
    liberar: (uid, fecha, grupo, ruta) => db.runTransaction(async t => {
      const r = ref(uid, fecha);
      const snap = await t.get(r);
      if (!snap.exists) return;
      const usado = Number(snap.get(`usos.${grupo}`)) || 0;
      const rutaUsos = Number(snap.get(`rutas.${ruta}`)) || 0;
      t.set(r, {
        usos: { [grupo]: Math.max(0, usado - 1) },
        rutas: { [ruta]: Math.max(0, rutaUsos - 1) },
        actualizadoEn: Timestamp.now(),
      }, { merge: true });
    }),
    registrarTokens: async (uid, fecha, grupo, _ruta, t) => {
      await ref(uid, fecha).set({
        tokens: {
          [grupo]: {
            prompt: FieldValue.increment(t.prompt),
            salida: FieldValue.increment(t.salida),
            pensamiento: FieldValue.increment(t.pensamiento),
            total: FieldValue.increment(t.total),
            llamadas: FieldValue.increment(1),
          },
        },
        actualizadoEn: Timestamp.now(),
      }, { merge: true });
    },
  };
};

let almacenEnCache: AlmacenCupo | null = null;

/** Dependencias reales para los handlers de /api/gemini/*. */
export const depsCupoReales = (): DepsCupo => ({
  almacen: async () => {
    if (almacenEnCache) return almacenEnCache;
    const db = await firestoreDeEntorno(getFirebaseProjectId());
    if (!db) return null;
    almacenEnCache = await crearAlmacenCupoFirestore(db);
    return almacenEnCache;
  },
  ahora: () => new Date(),
  fallaCerrada: process.env.CUPO_IA_FALLA_CERRADA === '1',
});
