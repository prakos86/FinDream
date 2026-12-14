import type { VercelRequest, VercelResponse } from '@vercel/node';
import subscribe from '../_lib/push/subscribe.js';
import unsubscribe from '../_lib/push/unsubscribe.js';

/**
 * /api/push/subscribe y /api/push/unsubscribe en UNA sola función de Vercel (ruta dinámica). El plan Hobby admite como
 * máximo 12 funciones por despliegue y /api/soporte/reportar hizo la número 13. Las URLs no cambian y la lógica de cada
 * una sigue en api/_lib/push/. /api/push/cron conserva su propio archivo (las rutas exactas ganan a las dinámicas).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const accion = Array.isArray(req.query?.accion) ? req.query.accion[0] : req.query?.accion;
  if (accion === 'subscribe') return subscribe(req, res);
  if (accion === 'unsubscribe') return unsubscribe(req, res);
  return res.status(404).json({ error: 'No encontrado' });
}
