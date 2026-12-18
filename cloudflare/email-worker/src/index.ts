// Cloudflare Email Worker de FinDream: recibe los avisos reenviados a u-<token>@findream.app.
// No guarda el correo original. Registra solo el resultado (sin direcciones ni contenido).

import { crearAlmacenRest, leerCuentaServicio, obtenerTokenAcceso } from './firestore';
import { procesarCorreo } from './procesar';

export interface Env {
  /** JSON completo de la cuenta de servicio de Firebase (secreto). */
  FIREBASE_SERVICE_ACCOUNT: string;
}

interface MensajeEmail {
  from: string;
  to: string;
  raw: ReadableStream<Uint8Array>;
  rawSize: number;
  headers: Headers;
  setReject(motivo: string): void;
}

let cacheToken: { token: string; vence: number } | null = null;

const tokenFirestore = async (cuentaJson: string): Promise<{ token: string; projectId: string }> => {
  const cuenta = leerCuentaServicio(cuentaJson);
  if (cacheToken && cacheToken.vence > Date.now() + 60_000) return { token: cacheToken.token, projectId: cuenta.project_id };
  const token = await obtenerTokenAcceso(cuenta);
  cacheToken = { token, vence: Date.now() + 55 * 60_000 };
  return { token, projectId: cuenta.project_id };
};

export default {
  async email(message: MensajeEmail, env: Env): Promise<void> {
    try {
      if (message.rawSize > 1024 * 1024) {
        console.log(JSON.stringify({ resultado: 'descartado', motivo: 'muy_grande' }));
        return;
      }
      const raw = await new Response(message.raw).text();
      const { token, projectId } = await tokenFirestore(env.FIREBASE_SERVICE_ACCOUNT);
      const almacen = crearAlmacenRest(projectId, token);
      const r = await procesarCorreo({ para: message.to, de: message.from, raw, tamano: message.rawSize }, almacen);
      console.log(JSON.stringify({ resultado: r.accion, motivo: 'motivo' in r ? r.motivo : undefined,
        reconocido: 'reconocido' in r ? r.reconocido : undefined, duplicado: 'duplicado' in r ? r.duplicado : undefined }));
    } catch (e) {
      // No se rechaza el correo para no generar rebotes al banco o al usuario; se registra el fallo.
      console.error(JSON.stringify({ resultado: 'error', error: e instanceof Error ? e.message : 'desconocido' }));
    }
  },
};
