import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getFirebaseProjectId } from '../_lib/security.js';
import { leerConfigPush } from '../_lib/push/config.js';
import { secretoValido } from '../_lib/push/logica.js';
import { ejecutarCron } from '../_lib/push/cron.js';
import { depsReales, recordarTokenOidc } from '../_lib/push/servicios.js';

/**
 * Cron diario (vercel.json): revisa los presupuestos de los usuarios con notificaciones push y envía las alertas
 * que la app no pudo mostrar. Protegido con CRON_SECRET (Vercel lo envía como `Authorization: Bearer <secreto>`).
 * Sin configuración completa responde 200 { deshabilitado } y no hace nada.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const config = leerConfigPush();
  if (!config.cronSecret) {
    return res.status(200).json({ ok: false, deshabilitado: 'CRON_SECRET no configurado' });
  }
  const auth = Array.isArray(req.headers.authorization) ? req.headers.authorization[0] : req.headers.authorization;
  if (!secretoValido(auth, config.cronSecret)) return res.status(401).json({ error: 'No autorizado' });
  if (!config.vapid || !config.credencial) {
    return res.status(200).json({ ok: false, deshabilitado: 'Faltan variables', faltantes: config.faltantes });
  }
  recordarTokenOidc(req.headers);
  try {
    const resumen = await ejecutarCron(await depsReales(config, getFirebaseProjectId(), new Date()));
    console.log('[push-cron]', JSON.stringify(resumen));
    return res.status(200).json({ ok: true, ...resumen });
  } catch (e: any) {
    console.error('[push-cron]', e?.message ?? e);
    return res.status(500).json({ error: 'Error ejecutando el cron' });
  }
}
