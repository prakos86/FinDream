import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest, getFirebaseProjectId } from '../_lib/security.js';
import { leerConfigPush } from '../_lib/push/config.js';
import { COLECCION_SUSCRIPCIONES, idSuscripcion } from '../_lib/push/logica.js';
import { firestoreServidor, recordarTokenOidc } from '../_lib/push/servicios.js';

/** Borra la suscripción del dispositivo (solo si pertenece al usuario del token). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await guardRequest(req, res, { route: 'push-unsubscribe', limit: 30 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  const config = leerConfigPush();
  if (!config.credencial) {
    return res.status(503).json({ error: 'Notificaciones push no configuradas en el servidor', deshabilitado: true });
  }
  const endpoint = (req.body as any)?.endpoint;
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 2048) {
    return res.status(400).json({ error: 'Endpoint inválido' });
  }
  try {
    const db = await firestoreServidor(config, getFirebaseProjectId());
    const ref = db.collection(COLECCION_SUSCRIPCIONES).doc(idSuscripcion(endpoint));
    const borrada = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.get('uid') !== user.uid) return false;
      tx.delete(ref);
      return true;
    });
    return res.status(200).json({ ok: true, borrada });
  } catch (e: any) {
    console.error('[push-unsubscribe]', e?.message ?? e);
    return res.status(500).json({ error: 'No se pudo borrar la suscripción' });
  }
}
