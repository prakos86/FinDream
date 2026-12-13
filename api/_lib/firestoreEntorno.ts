// Firestore del servidor para las rutas de Vercel (planes y cupo diario de IA): token OIDC + federación de Google, o
// llave JSON. Devuelve null si el entorno no tiene credenciales (previews, desarrollo). Mismo patrón que el push.
import type { Firestore } from '@google-cloud/firestore';
import { leerConfigGcp, leerCuentaServicio } from './push/config.js';
import { firestoreServidor } from './push/servicios.js';

export const firestoreDeEntorno = async (projectId: string | undefined, env = process.env): Promise<Firestore | null> => {
  const cuentaServicio = leerCuentaServicio(env.FIREBASE_SERVICE_ACCOUNT);
  const g = leerConfigGcp(env);
  if (!cuentaServicio && !g.gcp) return null;
  return firestoreServidor({ gcp: g.gcp, cuentaServicio }, projectId);
};
