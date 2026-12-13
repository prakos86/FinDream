// Conexiones reales: Firebase Admin (Firestore) y Web Push. Se cargan solo cuando hay configuración.
import type { Firestore } from '@google-cloud/firestore';
import { audienciaProveedor, urlSuplantacion, type ConfigGcp, type ConfigPush } from './config.js';
import type { DocSuscripcion, PayloadPush, PlanDocumento } from './logica.js';
import { COLECCION_SUSCRIPCIONES } from './logica.js';
import type { DepsCron } from './cron.js';
import type { AlertaPresupuesto } from '../../../src/presupuestos.js';

// Token OIDC que Vercel entrega a cada petición (cabecera x-vercel-oidc-token). `getVercelOidcToken` ya lo lee del
// contexto de la petición; esta copia es solo un respaldo para llamadas hechas fuera de ese contexto.
let ultimoTokenOidc: string | undefined;
export const recordarTokenOidc = (headers: Record<string, string | string[] | undefined> | undefined): void => {
  const h = headers?.['x-vercel-oidc-token'];
  const v = Array.isArray(h) ? h[0] : h;
  if (v) ultimoTokenOidc = v;
};

/** Entrega el token OIDC de Vercel (con la audiencia personalizada si se configuró). */
export const obtenerTokenOidc = async (audiencia: string | null): Promise<string> => {
  const { getVercelOidcToken } = await import('@vercel/oidc');
  try {
    return audiencia ? await getVercelOidcToken({ audience: audiencia }) : await getVercelOidcToken();
  } catch (e) {
    if (!audiencia && ultimoTokenOidc) return ultimoTokenOidc;
    throw e;
  }
};

/**
 * Cliente de cuenta externa de google-auth-library: cambia el token OIDC de Vercel por un token de acceso de
 * la cuenta de servicio (Workload Identity Federation + suplantación). No hay llaves guardadas en ninguna parte.
 */
export const crearClienteGcp = async (
  g: ConfigGcp,
  tokenOidc: (audiencia: string | null) => Promise<string> = obtenerTokenOidc,
  /** Solo para pruebas: transporte HTTP alterno. */
  transporter?: any
) => {
  const { IdentityPoolClient } = await import('google-auth-library');
  const client = new IdentityPoolClient({
    type: 'external_account',
    audience: audienciaProveedor(g),
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: urlSuplantacion(g.cuentaServicioEmail),
    subject_token_supplier: { getSubjectToken: () => tokenOidc(g.audiencia) },
    ...(transporter ? { transporter } : {}),
  } as any);
  return client;
};

let firestoreEnCache: { clave: string; db: Firestore } | null = null;

/**
 * Firestore (cliente de Google Cloud, sin firebase-admin). Las reglas de seguridad no aplican a este cliente: solo
 * lo usa el servidor. Autenticación: federación OIDC (preferida) o llave JSON como alternativa.
 */
export const firestoreServidor = async (config: Pick<ConfigPush, 'gcp' | 'cuentaServicio'>, projectIdEnv?: string): Promise<Firestore> => {
  const { Firestore } = await import('@google-cloud/firestore');
  if (config.gcp) {
    const g = config.gcp;
    const clave = `gcp:${g.numeroProyecto}:${g.poolId}:${g.proveedorId}:${g.cuentaServicioEmail}:${projectIdEnv}`;
    if (firestoreEnCache?.clave === clave) return firestoreEnCache.db;
    const authClient = await crearClienteGcp(g);
    const db = new Firestore({ projectId: projectIdEnv, authClient });
    firestoreEnCache = { clave, db };
    return db;
  }
  if (config.cuentaServicio) {
    const c = config.cuentaServicio;
    const clave = `cuenta:${c.client_email}:${projectIdEnv}`;
    if (firestoreEnCache?.clave === clave) return firestoreEnCache.db;
    const db = new Firestore({
      projectId: c.project_id || projectIdEnv,
      credentials: { client_email: c.client_email, private_key: c.private_key },
    });
    firestoreEnCache = { clave, db };
    return db;
  }
  throw new Error('Push de servidor sin credenciales de Google configuradas');
};

export type FirestoreAdmin = Firestore;

/** En ESM de Node/Vercel, web-push exporta las funciones en el módulo (sin `.default`); en CJS vienen en `default`. */
export const webPushDeModulo = (mod: any): { setVapidDetails: Function; sendNotification: Function } =>
  mod?.default && typeof mod.default.setVapidDetails === 'function' ? mod.default : mod;

export const crearEnviador = async (vapid: NonNullable<ConfigPush['vapid']>) => {
  const webpush = webPushDeModulo(await import('web-push'));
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
  const db = await firestoreServidor(config, projectIdEnv);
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
