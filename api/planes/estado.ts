import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest, getFirebaseProjectId } from '../_lib/security.js';
import { recordarTokenOidc } from '../_lib/push/servicios.js';
import { almacenDeEntorno } from '../_lib/planes/servicios.js';
import { asegurarPlan } from '../_lib/planes/logica.js';

/**
 * Estado del plan de la cuenta. Requiere ID token de Firebase.
 * Los planes están APAGADOS por defecto (config/planes.activos): en ese caso responde { ok: true, activos: false } sin
 * leer ni escribir nada de la cuenta (no hay prueba, ni plan, ni contador) y la app da acceso completo. Lo mismo ocurre
 * si el servidor no tiene credenciales de Firestore o no puede leer el interruptor.
 * Encendidos, inicia el mes de prueba una sola vez (ver asegurarPlan).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await guardRequest(req, res, { route: 'planes-estado', limit: 60 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  try {
    const entorno = await almacenDeEntorno(getFirebaseProjectId());
    if (!entorno.almacen || !(await entorno.almacen.activos())) {
      return res.status(200).json({ ok: true, activos: false });
    }
    const estado = await asegurarPlan(entorno.almacen, user.uid, new Date());
    return res.status(200).json({ ok: true, activos: true, ...estado });
  } catch (e: any) {
    console.error('[planes-estado]', e?.message ?? e);
    // Ante un error, la app sigue con acceso completo (el cliente lo trata como planes apagados).
    return res.status(200).json({ ok: true, activos: false });
  }
}
