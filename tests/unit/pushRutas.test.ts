import { describe, it, expect, vi, beforeEach } from 'vitest';

// api/push/[accion].ts: /subscribe y /unsubscribe llegan cada una a su manejador (sin cambios) y otra acción da 404.
const h = vi.hoisted(() => ({ llamadas: [] as string[] }));
vi.mock('../../api/_lib/push/subscribe.js', () => ({ default: async (_req: any, res: any) => { h.llamadas.push('subscribe'); return res.status(200).json({ de: 'subscribe' }); } }));
vi.mock('../../api/_lib/push/unsubscribe.js', () => ({ default: async (_req: any, res: any) => { h.llamadas.push('unsubscribe'); return res.status(200).json({ de: 'unsubscribe' }); } }));

const resFalsa = () => {
  const r: any = { code: 0, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  return r;
};
const llamar = async (query: any) => {
  const f = (await import('../../api/push/[accion]')).default;
  const r = resFalsa();
  await f({ method: 'POST', headers: {}, query, body: {} } as any, r);
  return r;
};

describe('ruta dinámica /api/push/[accion]', () => {
  beforeEach(() => { h.llamadas.length = 0; });
  it('subscribe va al manejador de subscribe', async () => {
    expect((await llamar({ accion: 'subscribe' })).body).toEqual({ de: 'subscribe' });
    expect(h.llamadas).toEqual(['subscribe']);
  });
  it('unsubscribe va al manejador de unsubscribe', async () => {
    expect((await llamar({ accion: 'unsubscribe' })).body).toEqual({ de: 'unsubscribe' });
    expect(h.llamadas).toEqual(['unsubscribe']);
  });
  it('acepta el parámetro como arreglo (así puede llegar de Vercel)', async () => {
    expect((await llamar({ accion: ['unsubscribe'] })).body).toEqual({ de: 'unsubscribe' });
  });
  it('una acción desconocida, vacía o «cron» responde 404 sin llamar a nadie (el cron tiene su propio archivo)', async () => {
    for (const q of [{ accion: 'otra' }, {}, { accion: 'cron' }, { accion: 'Subscribe' }]) {
      const r = await llamar(q);
      expect(r.code).toBe(404);
    }
    expect(h.llamadas).toEqual([]);
  });
});
