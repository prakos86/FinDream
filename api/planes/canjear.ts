import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest, getFirebaseProjectId } from '../_lib/security.js';
import { recordarTokenOidc } from '../_lib/push/servicios.js';
import { almacenDeEntorno } from '../_lib/planes/servicios.js';
import { canjearCodigo, type ResultadoCanjeServidor } from '../_lib/planes/logica.js';
import type { ErrorCanje } from '../../src/planes.js';
import { ESTADO_HTTP_CANJE, MENSAJE_CANJE, RESPUESTA_NO_DISPONIBLE } from '../_lib/planes/http.js';

/**
 * Canjea un código (p. ej. FAMILIA3: 3 meses). Verifica el ID token, que el código esté activo y vigente, el cupo
 * y que la cuenta no haya canjeado antes; suma el uso y guarda el plan en una transacción.
 * Límite bajo por uid para frenar la adivinación de códigos.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await guardRequest(req, res, { route: 'planes-canjear', limit: 10 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  try {
    const entorno = await almacenDeEntorno(getFirebaseProjectId());
    if (!entorno.almacen) return res.status(503).json(RESPUESTA_NO_DISPONIBLE);
    const r = await canjearCodigo(entorno.almacen, user.uid, req.body?.codigo, new Date());
    if (r.ok === false) {
      const { error } = r as { ok: false; error: ErrorCanje };
      return res.status(ESTADO_HTTP_CANJE[error]).json({ ok: false, codigo: error, error: MENSAJE_CANJE[error] });
    }
    const exito = r as Extract<ResultadoCanjeServidor, { ok: true }>;
    return res.status(200).json({ ok: true, meses: exito.meses, ...exito.estado });
  } catch (e: any) {
    console.error('[planes-canjear]', e?.message ?? e);
    return res.status(500).json({ error: 'No se pudo canjear el código' });
  }
}
