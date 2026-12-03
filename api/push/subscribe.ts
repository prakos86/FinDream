import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest, getFirebaseProjectId } from '../_lib/security.js';
import { leerConfigPush } from '../_lib/push/config.js';
import { COLECCION_SUSCRIPCIONES, idSuscripcion, validarSuscripcion } from '../_lib/push/logica.js';
import { firestoreServidor, recordarTokenOidc } from '../_lib/push/servicios.js';

/**
 * Guarda la suscripción Web Push del dispositivo del usuario (Firestore vía Admin, colección pushSuscripciones).
 * Si el servidor no tiene configurado push (llaves VAPID / cuenta de servicio), responde 503 { deshabilitado: true }
 * y la app sigue solo con notificaciones locales.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await guardRequest(req, res, { route: 'push-subscribe', limit: 30 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  const config = leerConfigPush();
  if (!config.vapid || !config.credencial) {
    return res.status(503).json({ error: 'Notificaciones push no configuradas en el servidor', deshabilitado: true });
  }
  const v = validarSuscripcion(req.body);
  if (!v.ok) return res.status(400).json({ error: (v as { error: string }).error });

  try {
    const db = await firestoreServidor(config, getFirebaseProjectId());
    const ref = db.collection(COLECCION_SUSCRIPCIONES).doc(idSuscripcion(v.suscripcion.endpoint));
    const ahora = new Date().toISOString();
    await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      tx.set(ref, {
        uid: user.uid,
        endpoint: v.suscripcion.endpoint,
        keys: v.suscripcion.keys,
        idioma: v.idioma,
        ocultarMontos: v.ocultarMontos,
        creadaEn: snap.exists && snap.get('uid') === user.uid ? snap.get('creadaEn') ?? ahora : ahora,
        actualizadaEn: ahora,
      });
    });
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    console.error('[push-subscribe]', e?.message ?? e);
    return res.status(500).json({ error: 'No se pudo guardar la suscripción' });
  }
}
