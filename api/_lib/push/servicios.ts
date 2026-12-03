// Conexiones reales: Firebase Admin (Firestore) y Web Push. Se cargan solo cuando hay configuración.
import type { ConfigPush, CuentaServicio } from './config.js';
import type { DocSuscripcion, PayloadPush, PlanDocumento } from './logica.js';
import { COLECCION_SUSCRIPCIONES } from './logica.js';
import type { DepsCron } from './cron.js';
import type { AlertaPresupuesto } from '../../../src/presupuestos.js';

const NOMBRE_APP = 'findream-push';

/** Firestore con credenciales de la cuenta de servicio (app con nombre propio, se crea una sola vez). */
export const firestoreAdmin = async (cuenta: CuentaServicio, projectIdEnv?: string) => {
  const { initializeApp, getApps, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const existente = getApps().find(a => a.name === NOMBRE_APP);
  const app = existente ?? initializeApp(
    {
      credential: cert({ projectId: cuenta.project_id || projectIdEnv, clientEmail: cuenta.client_email, privateKey: cuenta.private_key }),
      projectId: cuenta.project_id || projectIdEnv,
    },
    NOMBRE_APP
  );
  return getFirestore(app);
};

export type FirestoreAdmin = Awaited<ReturnType<typeof firestoreAdmin>>;

export const crearEnviador = async (vapid: NonNullable<ConfigPush['vapid']>) => {
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(vapid.sujeto, vapid.publica, vapid.privada);
  return async (sub: DocSuscripcion, payload: PayloadPush): Promise<'ok' | 'expirada' | 'error'> => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        JSON.stringify(payload),
        { TTL: 24 * 60 * 60, urgency: 'normal' }
      );
      return 'ok';
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) return 'expirada';
      console.warn('[push] envío fallido', e?.statusCode ?? e?.message);
      return 'error';
    }
  };
};

/** Dependencias reales del cron sobre Firestore (Admin) y Web Push. */
export const depsReales = async (config: ConfigPush, projectIdEnv: string | undefined, hoy: Date): Promise<DepsCron> => {
  const db = await firestoreAdmin(config.cuentaServicio!, projectIdEnv);
  const enviar = await crearEnviador(config.vapid!);
  return {
    hoy,
    listarSuscripciones: async () => {
      const snap = await db.collection(COLECCION_SUSCRIPCIONES).get();
      return snap.docs.map(d => ({ id: d.id, data: d.data() as DocSuscripcion }));
    },
    documentosDeUsuario: async uid => {
      const rutas = [`users/${uid}`, `users/${uid}/paises/CO`, `users/${uid}/paises/CL`];
      const snaps = await db.getAll(...rutas.map(r => db.doc(r)), { fieldMask: ['presupuestos'] });
      return snaps.filter(s => s.exists && Array.isArray(s.get('presupuestos')) && s.get('presupuestos').length > 0).map(s => s.ref.path);
    },
    enTransaccion: async (ruta, planificar: (d: Record<string, any> | undefined) => PlanDocumento) => {
      const ref = db.doc(ruta);
      return db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        const plan = planificar(snap.exists ? snap.data() : undefined);
        if (plan.actualizacion) tx.update(ref, plan.actualizacion);
        return plan.alertas as AlertaPresupuesto[];
      });
    },
    enviar,
    borrarSuscripcion: async id => { await db.collection(COLECCION_SUSCRIPCIONES).doc(id).delete(); },
    log: m => console.warn(m),
  };
};
