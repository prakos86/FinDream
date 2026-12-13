import type { VercelRequest, VercelResponse } from '@vercel/node';
import { guardRequest, getFirebaseProjectId } from '../_lib/security.js';
import { recordarTokenOidc } from '../_lib/push/servicios.js';
import { almacenDeEntorno } from '../_lib/planes/servicios.js';
import { canjearCodigo, type ResultadoCanjeServidor } from '../_lib/planes/logica.js';
import { normalizarCodigo, type ErrorCanje } from '../../src/planes.js';
import { ESTADO_HTTP_CANJE, MENSAJE_CANJE, MENSAJE_PLANES_APAGADOS } from '../_lib/planes/http.js';

/**
 * Canjea un código. Verifica el ID token y el formato del código.
 * Con los planes APAGADOS (config/planes.activos, apagado por defecto) NO toca los códigos ni la cuenta: no suma usos y
 * no otorga nada; solo responde que los códigos se activarán más adelante. Sin credenciales de Firestore cuenta como apagado.
 * Encendidos: verifica que el código esté activo y vigente, el cupo y que la cuenta no haya canjeado antes; suma el uso
 * y guarda el plan en una transacción. Límite bajo por uid para frenar la adivinación de códigos.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const user = await guardRequest(req, res, { route: 'planes-canjear', limit: 10 });
  if (!user) return;

  recordarTokenOidc(req.headers);
  try {
    const id = normalizarCodigo(req.body?.codigo);
    if (!id) return res.status(400).json({ ok: false, codigo: 'FORMATO', error: 'Formato de código no válido' });

    const entorno = await almacenDeEntorno(getFirebaseProjectId());
    if (!entorno.almacen || !(await entorno.almacen.activos())) {
      return res.status(200).json({ ok: false, activos: false, codigo: 'PLANES_APAGADOS', error: MENSAJE_PLANES_APAGADOS });
    }
    const r = await canjearCodigo(entorno.almacen, user.uid, id, new Date());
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
