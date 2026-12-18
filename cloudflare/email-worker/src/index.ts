// Cloudflare Email Worker de FinDream: recibe los avisos reenviados a u-<token>@findream.app.
// No guarda el correo original. Registra solo el resultado (sin direcciones ni contenido).

import { crearAlmacenRest, obtenerCredenciales, type EnvCredenciales } from './firestore';
import { procesarCorreo } from './procesar';

export type Env = EnvCredenciales;

interface MensajeEmail {
  from: string;
  to: string;
  raw: ReadableStream<Uint8Array>;
  rawSize: number;
  headers: Headers;
  setReject(motivo: string): void;
}

// Token en memoria del isolate: se renueva 60 s antes de vencer, así los correos siguientes casi no gastan CPU.
let cacheToken: { token: string; projectId: string; vence: number } | null = null;

export const tokenFirestore = async (env: Env, fetchFn: typeof fetch = fetch, ahora = Date.now()) => {
  if (cacheToken && cacheToken.vence > ahora + 60_000) return cacheToken;
  cacheToken = await obtenerCredenciales(env, fetchFn, ahora);
  return cacheToken;
};

/** Solo para pruebas. */
export const limpiarCacheToken = () => { cacheToken = null; };

export default {
  async email(message: MensajeEmail, env: Env): Promise<void> {
    try {
      if (message.rawSize > 1024 * 1024) {
        console.log(JSON.stringify({ resultado: 'descartado', motivo: 'muy_grande' }));
        return;
      }
      const raw = await new Response(message.raw).text();
      const { token, projectId } = await tokenFirestore(env);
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
