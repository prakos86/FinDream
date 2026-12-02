import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHAT_MAX_DURATION_SECONDS,
  CHAT_SERVER_TIMEOUT_MS,
  MENSAJE_TIMEOUT_PRAKO,
  MAX_TRANSACCIONES_CONTEXTO,
  MAX_MENSAJES_HISTORIAL,
  TimeoutError,
  esErrorTimeout,
  conTimeout,
  recortarHistorialChat,
  recortarContextoChat,
} from '../../api/_lib/chatTimeout';
import {
  CHAT_CLIENT_TIMEOUT_MS,
  MENSAJE_TIMEOUT_PRAKO_ES,
  MENSAJE_TIMEOUT_PRAKO_EN,
  MENSAJE_ERROR_GENERICO_ES,
  MENSAJE_ERROR_GENERICO_EN,
  mensajeErrorChatPrako,
  interpretarRespuestaChat,
  mensajeErrorCapturado,
  esErrorAbortado,
} from '../../src/chatErrores';

const raiz = join(__dirname, '..', '..');

describe('límites de tiempo del chat', () => {
  it('el timeout del servidor queda unos segundos por debajo de maxDuration', () => {
    expect(CHAT_MAX_DURATION_SECONDS).toBe(120);
    expect(CHAT_SERVER_TIMEOUT_MS).toBe(110_000);
    expect(CHAT_SERVER_TIMEOUT_MS).toBeLessThan(CHAT_MAX_DURATION_SECONDS * 1000);
    expect(CHAT_MAX_DURATION_SECONDS * 1000 - CHAT_SERVER_TIMEOUT_MS).toBeGreaterThanOrEqual(5_000);
  });

  it('el timeout del cliente queda entre el aborto del servidor y maxDuration', () => {
    expect(CHAT_CLIENT_TIMEOUT_MS).toBeGreaterThan(CHAT_SERVER_TIMEOUT_MS);
    expect(CHAT_CLIENT_TIMEOUT_MS).toBeLessThan(CHAT_MAX_DURATION_SECONDS * 1000);
  });

  it('vercel.json declara 120s solo en la ruta de chat (Hobby permite hasta 300s)', () => {
    const conf = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8'));
    expect(conf.functions['api/gemini/chat.ts'].maxDuration).toBe(120);
    expect(conf.functions['api/**/*.ts'].maxDuration).toBe(60);
    const keys = Object.keys(conf.functions);
    expect(keys.indexOf('api/gemini/chat.ts')).toBeLessThan(keys.indexOf('api/**/*.ts'));
  });

  it('chat.ts exporta maxDuration 120, usa conTimeout y abortSignal', () => {
    const src = readFileSync(join(raiz, 'api/gemini/chat.ts'), 'utf8');
    expect(src).toMatch(/maxDuration:\s*120/);
    expect(src).toMatch(/conTimeout/);
    expect(src).toMatch(/abortSignal/);
    expect(src).toMatch(/recortarContextoChat/);
    expect(src).toMatch(/recortarHistorialChat/);
    expect(src).toMatch(/esErrorTimeout/);
    expect(src).toMatch(/MENSAJE_TIMEOUT_PRAKO/);
  });
});

describe('conTimeout', () => {
  it('resuelve si el trabajo termina a tiempo', async () => {
    const valor = await conTimeout(async () => 42, 100);
    expect(valor).toBe(42);
  });

  it('pasa un AbortSignal al trabajo', async () => {
    let visto: AbortSignal | undefined;
    await conTimeout(async (signal) => {
      visto = signal;
      return true;
    }, 100);
    expect(visto).toBeInstanceOf(AbortSignal);
    expect(visto?.aborted).toBe(false);
  });

  it('rechaza con TimeoutError y aborta el signal si se agota el tiempo', async () => {
    let visto: AbortSignal | undefined;
    await expect(
      conTimeout((signal) => {
        visto = signal;
        return new Promise(() => {});
      }, 20)
    ).rejects.toSatisfy((err) => err instanceof TimeoutError && esErrorTimeout(err));
    expect(visto?.aborted).toBe(true);
  });

  it('limpia el temporizador si el trabajo gana la carrera', async () => {
    const inicio = Date.now();
    await conTimeout(async () => 'ok', 200);
    expect(Date.now() - inicio).toBeLessThan(150);
  });
});

describe('esErrorTimeout', () => {
  it('reconoce TimeoutError, AbortError y mensajes de aborto', () => {
    expect(esErrorTimeout(new TimeoutError())).toBe(true);
    const abort = new Error('The operation was aborted.');
    abort.name = 'AbortError';
    expect(esErrorTimeout(abort)).toBe(true);
    const api = new Error('aborted');
    api.name = 'APIUserAbortError';
    expect(esErrorTimeout(api)).toBe(true);
    expect(esErrorTimeout(new Error('request timeout'))).toBe(true);
    expect(esErrorTimeout(new Error('fallo de red'))).toBe(false);
    expect(esErrorTimeout(null)).toBe(false);
    expect(esErrorTimeout('timeout')).toBe(false);
  });
});

describe('recortarHistorialChat', () => {
  it('devuelve arreglo vacío si el historial no es una lista', () => {
    expect(recortarHistorialChat(undefined)).toEqual([]);
    expect(recortarHistorialChat(null)).toEqual([]);
    expect(recortarHistorialChat('x')).toEqual([]);
  });

  it('conserva el historial corto intacto', () => {
    const hist = [{ role: 'user', parts: [{ text: 'hola' }] }];
    expect(recortarHistorialChat(hist)).toEqual(hist);
  });

  it(`se queda con los últimos ${20} mensajes`, () => {
    const hist = Array.from({ length: 35 }, (_, i) => ({ i }));
    const recortado = recortarHistorialChat(hist) as { i: number }[];
    expect(recortado).toHaveLength(MAX_MENSAJES_HISTORIAL);
    expect(recortado[0].i).toBe(15);
    expect(recortado.at(-1)?.i).toBe(34);
  });
});

describe('recortarContextoChat', () => {
  it('deja pasar contexto nulo o no objeto', () => {
    expect(recortarContextoChat(undefined as any)).toBeUndefined();
    expect(recortarContextoChat(null as any)).toBeNull();
  });

  it('no muta un contexto dentro del límite', () => {
    const ctx = { transacciones: [{ id: 'a' }, { id: 'b' }], productos: [{ id: 'p' }] };
    expect(recortarContextoChat(ctx)).toEqual(ctx);
    expect(recortarContextoChat(ctx).transacciones).toBe(ctx.transacciones);
  });

  it('recorta transacciones a las 60 más recientes (el cliente las envía de más nueva a más vieja)', () => {
    const transacciones = Array.from({ length: 80 }, (_, i) => ({ id: `t${i}` }));
    const recortado = recortarContextoChat({ transacciones, currencySymbol: '$' });
    expect(recortado.transacciones).toHaveLength(MAX_TRANSACCIONES_CONTEXTO);
    expect(recortado.transacciones[0].id).toBe('t0');
    expect(recortado.transacciones.at(-1)?.id).toBe('t59');
    expect(recortado.currencySymbol).toBe('$');
    expect(transacciones).toHaveLength(80);
  });

  it('recorta otras listas grandes sin tocar el resto', () => {
    const productos = Array.from({ length: 80 }, (_, i) => ({ id: `p${i}` }));
    const recortado = recortarContextoChat({ productos, filtroActivo: 'Mes' });
    expect(recortado.productos).toHaveLength(50);
    expect(recortado.filtroActivo).toBe('Mes');
  });
});

describe('mensajeErrorChatPrako', () => {
  it('usa el mensaje de timeout en español cuando se aborta o hay 504 sin JSON', () => {
    expect(mensajeErrorChatPrako({ language: 'ES', aborted: true })).toBe(MENSAJE_TIMEOUT_PRAKO_ES);
    expect(mensajeErrorChatPrako({ language: 'ES', status: 504, nonJson: true })).toBe(MENSAJE_TIMEOUT_PRAKO_ES);
    expect(mensajeErrorChatPrako({ language: 'ES', status: 408 })).toBe(MENSAJE_TIMEOUT_PRAKO_ES);
    expect(mensajeErrorChatPrako({ language: 'EN', status: 504, nonJson: true })).toBe(MENSAJE_TIMEOUT_PRAKO_EN);
  });

  it('prefiere el cuerpo JSON amigable de un 504', () => {
    expect(
      mensajeErrorChatPrako({ language: 'ES', status: 504, errorBody: MENSAJE_TIMEOUT_PRAKO_ES })
    ).toBe(MENSAJE_TIMEOUT_PRAKO_ES);
  });

  it('usa un mensaje genérico en otros errores', () => {
    expect(mensajeErrorChatPrako({ language: 'ES', status: 500 })).toBe(MENSAJE_ERROR_GENERICO_ES);
    expect(mensajeErrorChatPrako({ language: 'EN', status: 500 })).toBe(MENSAJE_ERROR_GENERICO_EN);
    expect(mensajeErrorChatPrako({ language: 'ES', nonJson: true, status: 200 })).toBe(MENSAJE_ERROR_GENERICO_ES);
  });
});

describe('interpretarRespuestaChat', () => {
  it('devuelve el JSON cuando la respuesta es 200 application/json', async () => {
    const res = new Response(JSON.stringify({ text: 'Hola' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    await expect(interpretarRespuestaChat(res, 'ES')).resolves.toEqual({
      ok: true,
      data: { text: 'Hola' },
    });
  });

  it('no se queda mudo ante un 504 HTML', async () => {
    const res = new Response('<html>FUNCTION_INVOCATION_TIMEOUT</html>', {
      status: 504,
      headers: { 'Content-Type': 'text/html' },
    });
    await expect(interpretarRespuestaChat(res, 'ES')).resolves.toEqual({
      ok: false,
      message: MENSAJE_TIMEOUT_PRAKO_ES,
    });
  });

  it('muestra el error JSON del servidor en un 504', async () => {
    const res = new Response(
      JSON.stringify({ error: MENSAJE_TIMEOUT_PRAKO_ES, code: 'timeout' }),
      { status: 504, headers: { 'Content-Type': 'application/json' } }
    );
    await expect(interpretarRespuestaChat(res, 'ES')).resolves.toEqual({
      ok: false,
      message: MENSAJE_TIMEOUT_PRAKO_ES,
    });
  });

  it('trata un 200 no JSON como error amigable', async () => {
    const res = new Response('<html>oops</html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
    const result = await interpretarRespuestaChat(res, 'ES');
    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.message).toBe(MENSAJE_ERROR_GENERICO_ES);
    }
  });
});

describe('mensajeErrorCapturado', () => {
  it('distingue un aborto de un error genérico', () => {
    const abort = new Error('The operation was aborted.');
    abort.name = 'AbortError';
    expect(esErrorAbortado(abort)).toBe(true);
    expect(mensajeErrorCapturado(abort, 'ES')).toBe(MENSAJE_TIMEOUT_PRAKO_ES);
    expect(mensajeErrorCapturado(new Error('network'), 'ES')).toBe(MENSAJE_ERROR_GENERICO_ES);
  });
});
