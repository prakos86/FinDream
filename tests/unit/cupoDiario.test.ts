import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CUPOS_DEFECTO,
  GRUPO_DE_RUTA,
  MENSAJE_CUPO_DIARIO,
  _vaciarMemoriaCupo,
  almacenEnMemoria,
  fechaBogota,
  idDocUso,
  leerCupos,
  reservarCupoIA,
  tokensDeUso,
  type AlmacenCupo,
  type DepsCupo,
  type RutaIA,
} from '../../api/_lib/cupoDiario';

const resFalsa = () => {
  const r: any = { code: 0, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  return r;
};
const AHORA = new Date('2026-12-13T15:00:00Z'); // 10:00 en Bogotá
const deps = (almacen: AlmacenCupo | null = null, extra: Partial<DepsCupo> = {}): DepsCupo =>
  ({ almacen: async () => almacen, ahora: () => AHORA, fallaCerrada: false, ...extra });

beforeEach(() => _vaciarMemoriaCupo());

describe('día de Bogotá y topes', () => {
  it('el día cambia a medianoche de Bogotá (05:00 UTC), no a la de UTC', () => {
    expect(fechaBogota(new Date('2026-12-14T04:59:59Z'))).toBe('2026-12-13');
    expect(fechaBogota(new Date('2026-12-14T05:00:00Z'))).toBe('2026-12-14');
    expect(fechaBogota(new Date('2026-12-13T00:30:00Z'))).toBe('2026-12-12');
    expect(fechaBogota(new Date('2027-01-01T04:00:00Z'))).toBe('2026-12-31');
  });

  it('documento usoIA/{uid}_{fecha}', () => {
    expect(idDocUso('abc123', '2026-12-13')).toBe('abc123_2026-12-13');
  });

  it('topes por defecto: chat 15, extracción 3 (documento y video juntos), auxiliares 20', () => {
    expect(CUPOS_DEFECTO).toEqual({ chat: 15, extraccion: 3, auxiliares: 20 });
    const grupos: Record<RutaIA, string> = {
      chat: 'chat', 'extract-document': 'extraccion', 'extract-video': 'extraccion',
      categorize: 'auxiliares', 'review-expense': 'auxiliares', 'recommend-goal': 'auxiliares', 'recommend-custom-products': 'auxiliares',
    };
    expect(GRUPO_DE_RUTA).toEqual(grupos);
  });

  it('leerCupos usa el documento de configuración solo con enteros >= 0', () => {
    expect(leerCupos(null)).toEqual(CUPOS_DEFECTO);
    expect(leerCupos({ chat: 5, extraccion: 0, auxiliares: 40 })).toEqual({ chat: 5, extraccion: 0, auxiliares: 40 });
    expect(leerCupos({ chat: -1, extraccion: 2.5, auxiliares: '9' })).toEqual(CUPOS_DEFECTO);
    expect(leerCupos({ chat: 7 })).toEqual({ chat: 7, extraccion: 3, auxiliares: 20 });
  });

  it('tokensDeUso lee usageMetadata y descarta lo que no es número', () => {
    expect(tokensDeUso({ promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5, totalTokenCount: 125 }))
      .toEqual({ prompt: 100, salida: 20, pensamiento: 5, total: 125 });
    expect(tokensDeUso({ promptTokenCount: 10, candidatesTokenCount: 4 })).toMatchObject({ total: 14 });
    expect(tokensDeUso(undefined)).toBeNull();
    expect(tokensDeUso({ promptTokenCount: 'x' })).toBeNull();
  });
});

describe('reservarCupoIA (almacén en memoria)', () => {
  const pedir = async (uid: string, ruta: RutaIA, d = deps()) => {
    const res = resFalsa();
    const reserva = await reservarCupoIA(uid, ruta, res, d);
    return { reserva, res };
  };

  it('chat: 15 llamadas por día; la 16.ª recibe 429 cupo_diario con mensaje en ES y EN', async () => {
    for (let i = 1; i <= 15; i++) expect((await pedir('u1', 'chat')).reserva).not.toBeNull();
    const { reserva, res } = await pedir('u1', 'chat');
    expect(reserva).toBeNull();
    expect(res.code).toBe(429);
    expect(res.body).toMatchObject({
      code: 'cupo_diario',
      grupo: 'chat',
      limite: 15,
      usado: 15,
      error: 'Llegaste al límite de Finn por hoy, vuelve mañana.',
      mensaje: MENSAJE_CUPO_DIARIO,
    });
    expect(res.body.mensaje.EN).toMatch(/come back tomorrow/);
  });

  it('extract-document y extract-video comparten 3 por día', async () => {
    expect((await pedir('u1', 'extract-document')).reserva).not.toBeNull();
    expect((await pedir('u1', 'extract-video')).reserva).not.toBeNull();
    expect((await pedir('u1', 'extract-document')).reserva).not.toBeNull();
    const cuarta = await pedir('u1', 'extract-video');
    expect(cuarta.reserva).toBeNull();
    expect(cuarta.res.body).toMatchObject({ code: 'cupo_diario', grupo: 'extraccion', limite: 3 });
  });

  it('categorize, review-expense y recommend-* comparten 20 por día', async () => {
    const rutas: RutaIA[] = ['categorize', 'review-expense', 'recommend-goal', 'recommend-custom-products'];
    for (let i = 0; i < 20; i++) expect((await pedir('u1', rutas[i % 4])).reserva).not.toBeNull();
    for (const r of rutas) expect((await pedir('u1', r)).res.code).toBe(429);
  });

  it('los grupos no se pisan entre sí ni entre usuarios', async () => {
    for (let i = 0; i < 3; i++) await pedir('u1', 'extract-document');
    expect((await pedir('u1', 'extract-document')).res.code).toBe(429);
    expect((await pedir('u1', 'chat')).reserva).not.toBeNull();
    expect((await pedir('u1', 'categorize')).reserva).not.toBeNull();
    expect((await pedir('u2', 'extract-document')).reserva).not.toBeNull();
  });

  it('al día siguiente (hora de Bogotá) el contador vuelve a cero', async () => {
    for (let i = 0; i < 3; i++) await pedir('u1', 'extract-video');
    expect((await pedir('u1', 'extract-video')).reserva).toBeNull();
    const manana = deps(null, { ahora: () => new Date('2026-12-14T05:00:01Z') });
    expect((await pedir('u1', 'extract-video', manana)).reserva).not.toBeNull();
  });

  it('liberar devuelve la reserva (Gemini falló) y registrar nunca lanza', async () => {
    for (let i = 0; i < 3; i++) await pedir('u1', 'extract-document');
    const { res } = await pedir('u1', 'extract-document');
    expect(res.code).toBe(429);
    // una reserva fallida se devuelve y la siguiente pasa
    _vaciarMemoriaCupo();
    const a = (await pedir('u1', 'extract-document')).reserva!;
    await pedir('u1', 'extract-document');
    await pedir('u1', 'extract-document');
    expect((await pedir('u1', 'extract-document')).reserva).toBeNull();
    await a.liberar();
    expect((await pedir('u1', 'extract-document')).reserva).not.toBeNull();
    await expect(a.registrar({ promptTokenCount: 1 })).resolves.toBeUndefined();
  });

  it('el tope sale del documento de configuración cuando hay almacén real', async () => {
    const almacen = almacenEnMemoria({ chat: 2, extraccion: 3, auxiliares: 20 });
    expect((await pedir('u1', 'chat', deps(almacen))).reserva).not.toBeNull();
    expect((await pedir('u1', 'chat', deps(almacen))).reserva).not.toBeNull();
    const tercera = await pedir('u1', 'chat', deps(almacen));
    expect(tercera.res.body).toMatchObject({ code: 'cupo_diario', limite: 2, usado: 2 });
  });

  it('tope 0 desactiva ese grupo', async () => {
    const almacen = almacenEnMemoria({ chat: 0, extraccion: 3, auxiliares: 20 });
    expect((await pedir('u1', 'chat', deps(almacen))).res.code).toBe(429);
  });

  it('registra los tokens de cada llamada en el almacén', async () => {
    const registrar = vi.fn(async () => {});
    const base = almacenEnMemoria();
    const almacen: AlmacenCupo = { ...base, registrarTokens: registrar };
    const { reserva } = await pedir('u1', 'chat', deps(almacen));
    await reserva!.registrar({ promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 });
    expect(registrar).toHaveBeenCalledWith('u1', '2026-12-13', 'chat', 'chat', { prompt: 100, salida: 20, pensamiento: 0, total: 120 });
  });

  it('si Firestore falla usa el respaldo en memoria (mismos topes); con falla cerrada responde 503', async () => {
    const roto: AlmacenCupo = {
      cupos: async () => { throw new Error('permission denied'); },
      reservar: async () => { throw new Error('x'); },
      liberar: async () => {},
      registrarTokens: async () => {},
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let i = 0; i < 3; i++) expect((await pedir('u1', 'extract-document', deps(roto))).reserva).not.toBeNull();
    expect((await pedir('u1', 'extract-document', deps(roto))).res.code).toBe(429);
    const cerrada = await pedir('u2', 'chat', deps(roto, { fallaCerrada: true }));
    expect(cerrada.reserva).toBeNull();
    expect(cerrada.res.code).toBe(503);
    expect(cerrada.res.body.code).toBe('cupo_no_disponible');
  });
});

// ---- Handlers reales de /api/gemini/* con Gemini y la guardia simulados ----
const h = vi.hoisted(() => {
  const almacenCalls: any[] = [];
  return {
    almacenCalls,
    generar: vi.fn(),
    usuario: { uid: 'u1' } as { uid: string } | null,
    registrar: vi.fn(async (..._a: any[]) => {}),
    liberar: vi.fn(async (..._a: any[]) => {}),
    cupos: { chat: 15, extraccion: 3, auxiliares: 20 } as Record<string, number>,
  };
});
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { models = { generateContent: (...a: any[]) => h.generar(...a) }; },
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', ARRAY: 'ARRAY', INTEGER: 'INTEGER', BOOLEAN: 'BOOLEAN' },
}));
vi.mock('../../api/_lib/security.js', () => ({
  guardRequest: async (_req: any, res: any) => {
    if (!h.usuario) { res.status(401).json({ error: 'Autenticacion requerida' }); return null; }
    return h.usuario;
  },
  getFirebaseProjectId: () => 'p',
}));
vi.mock('../../api/_lib/cupoDiarioFirestore.js', async () => {
  const real = await vi.importActual<typeof import('../../api/_lib/cupoDiario')>('../../api/_lib/cupoDiario');
  return {
    depsCupoReales: () => ({
      almacen: async () => ({
        ...real.almacenEnMemoria(h.cupos as any),
        registrarTokens: async (...a: any[]) => { await h.registrar(...a); },
        liberar: async (...a: any[]) => { await h.liberar(...a); },
      }),
      ahora: () => new Date('2026-12-13T15:00:00Z'),
      fallaCerrada: false,
    }),
  };
});

const USO = { promptTokenCount: 100, candidatesTokenCount: 20, totalTokenCount: 120 };
const respuestaGemini = (obj: unknown) => ({ text: JSON.stringify(obj), usageMetadata: USO });

describe('handlers /api/gemini/* con cupo diario', () => {
  beforeEach(() => {
    _vaciarMemoriaCupo();
    h.usuario = { uid: 'u1' };
    h.cupos = { chat: 15, extraccion: 3, auxiliares: 20 };
    h.generar.mockReset(); h.registrar.mockClear(); h.liberar.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  const llamar = async (modulo: string, body: any) => {
    const handler = (await import(modulo)).default;
    const res = resFalsa();
    res.setHeader = () => res;
    res.end = () => res;
    await handler({ method: 'POST', headers: {}, body } as any, res);
    return res;
  };

  it('chat: llama a Gemini, anota los tokens y, al llegar al tope, responde 429 sin llamar a Gemini', async () => {
    h.cupos.chat = 2;
    h.generar.mockResolvedValue(respuestaGemini({ text: 'hola', actions: [] }));
    for (let i = 0; i < 2; i++) expect((await llamar('../../api/gemini/chat', { message: 'hola' })).code).toBe(0);
    expect(h.registrar).toHaveBeenCalledTimes(2);
    expect(h.registrar).toHaveBeenCalledWith('u1', '2026-12-13', 'chat', 'chat', { prompt: 100, salida: 20, pensamiento: 0, total: 120 });
    h.generar.mockClear();
    const tercera = await llamar('../../api/gemini/chat', { message: 'hola' });
    expect(tercera.code).toBe(429);
    expect(tercera.body).toMatchObject({ code: 'cupo_diario', grupo: 'chat', limite: 2 });
    expect(h.generar).not.toHaveBeenCalled();
  });

  it('chat: si Gemini falla se devuelve la reserva', async () => {
    h.generar.mockRejectedValue(new Error('boom'));
    const r = await llamar('../../api/gemini/chat', { message: 'hola' });
    expect(r.code).toBe(500);
    expect(h.liberar).toHaveBeenCalledTimes(1);
  });

  it('chat: un mensaje inválido (400) no gasta cupo', async () => {
    const r = await llamar('../../api/gemini/chat', {});
    expect(r.code).toBe(400);
    h.cupos.chat = 1;
    h.generar.mockResolvedValue(respuestaGemini({ text: 'ok', actions: [] }));
    expect((await llamar('../../api/gemini/chat', { message: 'hola' })).code).toBe(0);
  });

  it('extract-document + extract-video comparten el tope de 3 y no llaman a Gemini al pasarse', async () => {
    h.generar.mockResolvedValue(respuestaGemini([{ fecha: '2026-12-01', monto: '1.000', nombre: 'x' }]));
    h.generar.mockResolvedValueOnce(respuestaGemini([])).mockResolvedValueOnce({ text: '{"transacciones":[]}', usageMetadata: USO });
    expect((await llamar('../../api/gemini/extract-document', { textContent: 'a' })).code).not.toBe(429);
    expect((await llamar('../../api/gemini/extract-video', { frames: ['abc'] })).code).toBe(200);
    expect((await llamar('../../api/gemini/extract-document', { textContent: 'b' })).code).not.toBe(429);
    h.generar.mockClear();
    const r = await llamar('../../api/gemini/extract-video', { frames: ['abc'] });
    expect(r.code).toBe(429);
    expect(r.body.code).toBe('cupo_diario');
    expect(h.generar).not.toHaveBeenCalled();
    expect(h.registrar).toHaveBeenCalledTimes(3);
  });

  it('categorize usa gemini-2.0-flash-lite y responde 429 al agotar el cupo auxiliar', async () => {
    h.cupos.auxiliares = 1;
    h.generar.mockResolvedValue(respuestaGemini({ category: 'Alimentación' }));
    const ok = await llamar('../../api/gemini/categorize', { description: 'Arepas', categories: ['Alimentación'] });
    expect(ok.body).toEqual({ category: 'Alimentación' });
    expect(h.generar.mock.calls[0][0].model).toBe('gemini-2.0-flash-lite');
    const tope = await llamar('../../api/gemini/categorize', { description: 'Pan', categories: ['Alimentación'] });
    expect(tope.code).toBe(429);
    expect(tope.body.code).toBe('cupo_diario');
  });

  it('review-expense usa gemini-2.0-flash-lite y comparte el cupo auxiliar con categorize', async () => {
    h.cupos.auxiliares = 2;
    h.generar.mockResolvedValue(respuestaGemini({ alertas: [] }));
    await llamar('../../api/gemini/categorize', { description: 'Arepas', categories: ['Otros'] });
    const rev = await llamar('../../api/gemini/review-expense', { nuevoGasto: { monto: 1000, descripcion: 'x' } });
    expect(rev.body).toEqual({ alertas: [] });
    expect(h.generar.mock.calls[1][0].model).toBe('gemini-2.0-flash-lite');
    const tope = await llamar('../../api/gemini/review-expense', { nuevoGasto: { monto: 1000, descripcion: 'y' } });
    expect(tope.code).toBe(429);
    expect(tope.body.grupo).toBe('auxiliares');
  });

  it('recommend-goal y recommend-custom-products también cuentan en el cupo auxiliar', async () => {
    h.cupos.auxiliares = 1;
    h.generar.mockResolvedValue(respuestaGemini({ sufficientInfo: true, recommendedMeta: 1, recommendedMonthlyAhorro: 1, explanation: '', bullets: [] }));
    expect((await llamar('../../api/gemini/recommend-goal', { totalActivos: 1 })).code).toBe(0);
    expect((await llamar('../../api/gemini/recommend-custom-products', { query: 'tarjeta' })).code).toBe(429);
  });

  it('sin token no se llega al cupo (401) y sigue vigente el límite por 10 minutos de la guardia', async () => {
    h.usuario = null;
    expect((await llamar('../../api/gemini/chat', { message: 'hola' })).code).toBe(401);
    expect(h.generar).not.toHaveBeenCalled();
  });
});
