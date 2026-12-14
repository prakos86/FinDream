import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest } from '../_lib/security.js';
import { recordarTokenOidc } from '../_lib/push/servicios.js';
import { procesarReporte } from '../_lib/soporte/logica.js';
import { depsSoporteReales } from '../_lib/soporte/servicios.js';

/**
 * «Reportar un problema». Requiere ID token de Firebase (401 sin él). Valida y limpia el mensaje, aplica el límite de
 * 5 reportes por usuario y día (429), guarda el reporte en soporte/{id} (solo el servidor puede escribir ahí) y, si están
 * SOPORTE_WEBHOOK_URL y SOPORTE_WEBHOOK_SECRET, lo reenvía a ese webhook sin que un fallo afecte la respuesta.
 * Ver docs/soporte.md.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Freno por ráfagas (10 min, en memoria); el límite diario real va en el almacén.
  const user = await guardRequest(req, res, { route: 'soporte-reportar', limit: 10 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  try {
    const ua = req.headers['user-agent'];
    const r = await procesarReporte(depsSoporteReales(), { uid: user.uid, email: user.email }, req.body, Array.isArray(ua) ? ua[0] : ua);
    return res.status(r.status).json(r.body);
  } catch (e: any) {
    console.error('[soporte-reportar]', e?.message ?? e);
    return res.status(500).json({ ok: false, error: 'No se pudo enviar el reporte' });
  }
}
