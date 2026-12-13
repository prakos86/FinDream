// Almacén real de planes: Firestore del servidor (cliente de Google Cloud, sin firebase-admin; mismo patrón que
// api/_lib/push/servicios.ts). Las reglas de seguridad no aplican a este cliente.
import type { Firestore } from '@google-cloud/firestore';
import { firestoreDeEntorno } from '../firestoreEntorno.js';
import type { DocCodigo } from '../../../src/planes.js';
import {
  COLECCION_CODIGOS,
  COLECCION_REGISTRO,
  COLECCION_USUARIOS,
  DOC_CONFIG,
  type AlmacenPlanes,
} from './logica.js';

/** Almacén sobre una instancia de Firestore (la real en Vercel, o el emulador en las pruebas). */
export const crearAlmacenFirestore = async (db: Firestore): Promise<AlmacenPlanes> => {
  const { Timestamp } = await import('@google-cloud/firestore');
  return {
    activos: async () => {
      try {
        const snap = await db.doc(DOC_CONFIG).get();
        return snap.exists && snap.get('activos') === true;
      } catch (e) {
        console.warn('[planes] no se pudo leer config/planes', (e as any)?.message ?? e);
        return false; // ante la duda, apagado: acceso completo y sin cambios en las cuentas
      }
    },
    soloLectura: async () => {
      try {
        const snap = await db.doc(DOC_CONFIG).get();
        return snap.exists && snap.get('soloLectura') === true;
      } catch (e) {
        console.warn('[planes] no se pudo leer config/planes', (e as any)?.message ?? e);
        return false; // ante la duda, no bloquear
      }
    },
    transaccion: f => db.runTransaction(async t => {
      const escrituras: Array<() => void> = [];
      const resultado = await f({
        usuario: async uid => {
          const s = await t.get(db.collection(COLECCION_USUARIOS).doc(uid));
          return { existe: s.exists, creadoEn: s.exists && s.createTime ? s.createTime.toDate() : null };
        },
        registro: async uid => {
          const s = await t.get(db.collection(COLECCION_REGISTRO).doc(uid));
          return s.exists ? (s.data() as Record<string, unknown>) : null;
        },
        codigo: async id => {
          const s = await t.get(db.collection(COLECCION_CODIGOS).doc(id));
          return s.exists ? (s.data() as DocCodigo) : null;
        },
        guardarPlan: (uid, p) => {
          const campos = {
            plan: p.plan,
            planHasta: Timestamp.fromDate(p.planHasta),
            codigoCanjeado: p.codigoCanjeado,
          };
          escrituras.push(() => {
            t.set(db.collection(COLECCION_REGISTRO).doc(uid), { ...campos, actualizadoEn: Timestamp.now() }, { merge: true });
            t.update(db.collection(COLECCION_USUARIOS).doc(uid), campos);
          });
        },
        guardarUsos: (id, usos) => {
          escrituras.push(() => { t.update(db.collection(COLECCION_CODIGOS).doc(id), { usos }); });
        },
      });
      escrituras.forEach(w => w());
      return resultado;
    }),
  };
};

export type FinAlmacen = { almacen: AlmacenPlanes } | { almacen: null; motivo: string };

/** Almacén de Vercel (token OIDC + federación, o llave JSON). null si el entorno no tiene credenciales. */
export const almacenDeEntorno = async (projectId: string | undefined, env = process.env): Promise<FinAlmacen> => {
  const db = await firestoreDeEntorno(projectId, env);
  if (!db) return { almacen: null, motivo: 'Sin credenciales de Google en este entorno' };
  return { almacen: await crearAlmacenFirestore(db) };
};
