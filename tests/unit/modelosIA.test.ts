import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

// Modelos de Gemini: centralizados y compatibles con la clave gratuita de AI Studio.
const h = vi.hoisted(() => ({ llamadas: [] as any[] }));

vi.mock('@google/genai', async importOriginal => {
  const real = await importOriginal<typeof import('@google/genai')>();
  class GoogleGenAI {
    models = {
      generateContent: async (params: any) => {
        h.llamadas.push(params);
        return {
          text: JSON.stringify({ text: 'ok', actions: [], category: 'Otros', alertas: [], transacciones: [], products: [] }),
          candidates: [],
        };
      },
    };
  }
  return { ...real, GoogleGenAI };
});
vi.mock('../../api/_lib/security.js', () => ({
  guardRequest: async () => ({ uid: 'u1' }),
}));

const raiz = join(__dirname, '..', '..');
const ENV = ['GEMINI_MODEL', 'GEMINI_MODEL_LITE'];
const guardado: Record<string, string | undefined> = {};

const resFalsa = () => {
  const r: any = { code: 200, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = () => r;
  r.end = () => r;
  return r;
};

// PNG 1x1 transparente (solo para que el endpoint arme la parte inlineData)
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhMgAZc0DJQ/gEOFQDm/YBREwOHeQ==';

const casos: Array<{ ruta: string; body: any; esperado: 'principal' | 'lite' }> = [
  { ruta: 'chat', body: { message: 'Hola', history: [], context: {} }, esperado: 'principal' },
  { ruta: 'extract-document', body: { fileBase64: PNG, mimeType: 'image/png' }, esperado: 'principal' },
  { ruta: 'extract-video', body: { frames: [PNG], country: 'CO' }, esperado: 'principal' },
  { ruta: 'categorize', body: { description: 'Uber', categories: ['Transporte', 'Otros'] }, esperado: 'lite' },
  { ruta: 'review-expense', body: { nuevoGasto: { monto: 1000, descripcion: 'Uber' } }, esperado: 'lite' },
  { ruta: 'recommend-goal', body: { dreamName: 'Viaje', totalActivos: 100, totalPasivos: 50 }, esperado: 'lite' },
  { ruta: 'recommend-custom-products', body: { query: 'cuenta de ahorro' }, esperado: 'lite' },
];

describe('modelos de Gemini', () => {
  beforeEach(() => { for (const k of ENV) { guardado[k] = process.env[k]; delete process.env[k]; } h.llamadas.length = 0; });
  afterEach(() => { for (const k of ENV) { if (guardado[k] === undefined) delete process.env[k]; else process.env[k] = guardado[k]; } });

  it('por defecto usa gemini-3.5-flash y gemini-3.5-flash-lite', async () => {
    const m = await import('../../api/_lib/modelos');
    expect(m.modeloPrincipal()).toBe('gemini-3.5-flash');
    expect(m.modeloLite()).toBe('gemini-3.5-flash-lite');
  });

  it('GEMINI_MODEL y GEMINI_MODEL_LITE cambian el modelo; vacíos se ignoran', async () => {
    const m = await import('../../api/_lib/modelos');
    process.env.GEMINI_MODEL = ' gemini-otro ';
    process.env.GEMINI_MODEL_LITE = 'gemini-otro-lite';
    expect(m.modeloPrincipal()).toBe('gemini-otro');
    expect(m.modeloLite()).toBe('gemini-otro-lite');
    process.env.GEMINI_MODEL = '   ';
    expect(m.modeloPrincipal()).toBe('gemini-3.5-flash');
  });

  for (const c of casos) {
    it(c.ruta + ' llama al modelo ' + c.esperado + ' con razonamiento mínimo', async () => {
      const { default: handler } = await import('../../api/gemini/' + c.ruta + '.ts');
      const res = resFalsa();
      await handler({ method: 'POST', headers: {}, body: c.body } as any, res);
      expect(h.llamadas.length).toBeGreaterThan(0);
      const esperado = c.esperado === 'principal' ? 'gemini-3.5-flash' : 'gemini-3.5-flash-lite';
      for (const l of h.llamadas) {
        expect(l.model).toBe(esperado);
        expect(l.config?.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
      }
    });
  }

  it('ningún endpoint fija el modelo a mano ni usa modelos 2.5 / 2.0', () => {
    const archivos = [
      ...readdirSync(join(raiz, 'api', 'gemini')).map(f => join('api', 'gemini', f)),
      'server.ts',
    ];
    for (const f of archivos) {
      const src = readFileSync(join(raiz, f), 'utf8');
      expect(src, f).not.toMatch(/gemini-2\.[05]-flash/);
      expect(src, f).not.toMatch(/model:\s*['"]gemini-/);
    }
  });
});
