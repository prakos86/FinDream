/**
 * Tiempo y recorte del chat de Prako.
 *
 * En Vercel (plan Hobby + Fluid Compute) el máximo es 300s; la ruta de chat
 * usa 120s en vercel.json / export const config. Abortamos unos segundos
 * antes para devolver JSON en lugar de un 504 HTML silencioso.
 */
export const CHAT_MAX_DURATION_SECONDS = 120;
export const CHAT_SERVER_TIMEOUT_MS = 110_000;
export const MENSAJE_TIMEOUT_PRAKO =
  'Prako se está demorando más de lo normal. Intenta de nuevo o haz una pregunta más corta.';

/** Coincide con el texto del system prompt: "Transacciones recientes (hasta 60…)". */
export const MAX_TRANSACCIONES_CONTEXTO = 60;
export const MAX_MENSAJES_HISTORIAL = 20;
const MAX_ITEMS_LISTA = 50;

export class TimeoutError extends Error {
  constructor(message = 'TIMEOUT') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export function esErrorTimeout(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  const nombre = e.name || '';
  const mensaje = e.message || '';
  return (
    nombre === 'TimeoutError' ||
    nombre === 'AbortError' ||
    nombre === 'APIUserAbortError' ||
    /timeout|aborted|abort/i.test(mensaje)
  );
}

/**
 * Ejecuta `work` con un AbortSignal que se cancela al vencer `ms`.
 * Usa Promise.race para no depender de que el SDK honre el signal
 * (en @google/genai el abort no cancela la petición en el servicio).
 */
export async function conTimeout<T>(
  work: (signal: AbortSignal) => Promise<T>,
  ms: number = CHAT_SERVER_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const timeout = new Promise<never>((_, reject) => {
      const onAbort = () => reject(new TimeoutError());
      if (controller.signal.aborted) onAbort();
      else controller.signal.addEventListener('abort', onAbort, { once: true });
    });
    return await Promise.race([work(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function recortarHistorialChat(history: unknown): unknown[] {
  if (!Array.isArray(history)) return [];
  return history.slice(-MAX_MENSAJES_HISTORIAL);
}

function recortarLista(valor: unknown, max = MAX_ITEMS_LISTA): unknown {
  if (!Array.isArray(valor) || valor.length <= max) return valor;
  return valor.slice(0, max);
}

/**
 * Recorta listas obviamente grandes del contexto. Las transacciones llegan
 * ya ordenadas de más reciente a más antigua desde el cliente.
 */
export function recortarContextoChat<T>(context: T): T {
  if (!context || typeof context !== 'object') return context;
  const c = context as Record<string, unknown>;
  const next: Record<string, unknown> = { ...c };

  if (Array.isArray(c.transacciones) && c.transacciones.length > MAX_TRANSACCIONES_CONTEXTO) {
    next.transacciones = c.transacciones.slice(0, MAX_TRANSACCIONES_CONTEXTO);
  }
  for (const clave of [
    'productos',
    'suenos',
    'suscripciones',
    'gastosRecurrentes',
    'categorias',
    'portafolios',
    'formasDePago',
  ]) {
    if (Array.isArray(c[clave]) && (c[clave] as unknown[]).length > MAX_ITEMS_LISTA) {
      next[clave] = recortarLista(c[clave]);
    }
  }
  return next as T;
}
