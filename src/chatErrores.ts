import { CODIGO_CUPO_DIARIO, mensajeCupoDiario, type GrupoCupo } from './cupoDiarioIA';

/** Unos segundos por encima del aborto del servidor (110s) y por debajo de maxDuration (120s). */
export const CHAT_CLIENT_TIMEOUT_MS = 115_000;
export const MAX_TRANSACCIONES_CONTEXTO_CLIENTE = 60;
export const MAX_MENSAJES_HISTORIAL_CLIENTE = 20;

export const MENSAJE_TIMEOUT_PRAKO_ES =
  'Finn se está demorando más de lo normal. Intenta de nuevo o haz una pregunta más corta.';
export const MENSAJE_TIMEOUT_PRAKO_EN =
  'Finn is taking longer than usual. Try again or ask a shorter question.';
export const MENSAJE_ERROR_GENERICO_ES =
  'Lo siento, ocurrió un error al conectarse con el servidor de Gemini.';
export const MENSAJE_ERROR_GENERICO_EN =
  'Sorry, an error occurred while connecting to the Gemini server.';

export function esIdiomaEs(language: string): boolean {
  return language !== 'EN';
}

export function esErrorAbortado(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  return (
    e.name === 'AbortError' ||
    e.name === 'TimeoutError' ||
    /aborted|timeout/i.test(e.message || '')
  );
}

export function mensajeErrorChatPrako(opts: {
  language: string;
  status?: number;
  errorBody?: string;
  aborted?: boolean;
  nonJson?: boolean;
}): string {
  const es = esIdiomaEs(opts.language);
  const timeoutMsg = es ? MENSAJE_TIMEOUT_PRAKO_ES : MENSAJE_TIMEOUT_PRAKO_EN;
  const generico = es ? MENSAJE_ERROR_GENERICO_ES : MENSAJE_ERROR_GENERICO_EN;

  if (opts.aborted) return timeoutMsg;

  const esTimeoutHttp = opts.status === 504 || opts.status === 408 || opts.status === 503;
  if (esTimeoutHttp) {
    if (opts.errorBody && opts.errorBody.trim() && !opts.nonJson) return opts.errorBody.trim();
    return timeoutMsg;
  }

  return generico;
}

export type ResultadoChatHttp =
  | { ok: true; data: { text?: string; [k: string]: unknown } }
  | { ok: false; message: string; cupoGrupo?: GrupoCupo };

async function leerCuerpoJson(res: Response): Promise<any | undefined> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/**
 * Interpreta la respuesta de /api/gemini/chat.
 * Nunca lanza: un 504 HTML, un cuerpo no JSON o un JSON de error
 * se convierten en un mensaje amigable para el usuario.
 */
export async function interpretarRespuestaChat(
  res: Response,
  language: string
): Promise<ResultadoChatHttp> {
  const contentType = res.headers.get('content-type') || '';
  const pareceJson = contentType.includes('application/json');

  if (res.ok) {
    const data = await leerCuerpoJson(res);
    if (data && typeof data === 'object') return { ok: true, data };
    return {
      ok: false,
      message: mensajeErrorChatPrako({ language, status: res.status, nonJson: true }),
    };
  }

  let errorBody: string | undefined;
  let nonJson = !pareceJson;
  if (pareceJson) {
    const data = await leerCuerpoJson(res);
    // Tope diario de Finn: el mensaje sale en el idioma de la app, no el del servidor.
    if (res.status === 429 && data?.code === CODIGO_CUPO_DIARIO) {
      const g = data?.grupo;
      const grupo: GrupoCupo = g === 'extraccion' || g === 'auxiliares' ? g : 'chat';
      return { ok: false, message: mensajeCupoDiario(language, grupo), cupoGrupo: grupo };
    }
    if (typeof data?.error === 'string') errorBody = data.error;
    else nonJson = true;
  }

  return {
    ok: false,
    message: mensajeErrorChatPrako({ language, status: res.status, errorBody, nonJson }),
  };
}

export function mensajeErrorCapturado(error: unknown, language: string): string {
  return mensajeErrorChatPrako({ language, aborted: esErrorAbortado(error) });
}
