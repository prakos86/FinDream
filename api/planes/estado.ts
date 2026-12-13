import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest, getFirebaseProjectId } from '../_lib/security.js';
import { recordarTokenOidc } from '../_lib/push/servicios.js';
import { almacenDeEntorno } from '../_lib/planes/servicios.js';
import { asegurarPlan } from '../_lib/planes/logica.js';
import { RESPUESTA_NO_DISPONIBLE } from '../_lib/planes/http.js';

/**
 * Estado del plan de la cuenta. Si todavía no tiene, inicia su mes de prueba (una sola vez; ver asegurarPlan).
 * Requiere ID token de Firebase. Si el servidor no tiene credenciales de Firestore responde 503 { deshabilitado: true }
 * y la app sigue funcionando sin bloquear nada.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await guardRequest(req, res, { route: 'planes-estado', limit: 60 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  try {
    const entorno = await almacenDeEntorno(getFirebaseProjectId());
    if (!entorno.almacen) return res.status(503).json(RESPUESTA_NO_DISPONIBLE);
    const estado = await asegurarPlan(entorno.almacen, user.uid, new Date());
    return res.status(200).json({ ok: true, ...estado });
  } catch (e: any) {
    console.error('[planes-estado]', e?.message ?? e);
    return res.status(500).json({ error: 'No se pudo consultar el plan' });
  }
}
