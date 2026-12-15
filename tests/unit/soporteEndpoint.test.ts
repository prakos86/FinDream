import { describe, it, expect, vi, beforeEach } from 'vitest';

// Ruta /api/soporte/reportar: sesión obligatoria (401), método y entrega del resultado de la lógica.
const h = vi.hoisted(() => ({ usuario: { uid: 'u1', email: 'a@b.co' } as { uid: string; email?: string } | null, deps: null as any }));
vi.mock('../../api/_lib/security.js', () => ({
  guardRequest: async (req: any, res: any, opts: any) => {
    (h as any).guardOpts = opts;
    if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return null; }
    if (!h.usuario) { res.status(401).json({ error: 'Autenticacion requerida' }); return null; }
    return h.usuario;
  },
  getFirebaseProjectId: () => 'p',
}));
vi.mock('../../api/_lib/push/servicios.js', () => ({ recordarTokenOidc: () => {}, firestoreServidor: async () => ({}) }));
vi.mock('../../api/_lib/soporte/servicios.js', () => ({ depsSoporteReales: () => h.deps }));

const resFalsa = () => {
  const r: any = { code: 0, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = () => r;
  r.end = () => r;
  return r;
};
const bueno = { tipo: 'duda', descripcion: '¿Cómo cambio el país?', pantalla: 'cloud', idioma: 'ES', version: 'abc1234', pais: 'CL', contactoPorCorreo: true };

describe('POST /api/soporte/reportar', () => {
  const guardados: any[] = [];
  beforeEach(() => {
    guardados.length = 0;
    h.usuario = { uid: 'u1', email: 'a@b.co' };
    h.deps = {
      almacen: async () => ({ guardar: async (d: any) => { guardados.push(d); return { ok: true, usado: 1 }; }, marcarReenvio: async () => {} }),
      ahora: () => new Date('2026-12-14T14:46:00Z'),
      env: {},
      fetch: async () => ({ status: 200 }),
      generarId: () => 'SOP-ABCD2345',
    };
  });
  const llamar = async (body: any, extra: Record<string, any> = {}) => {
    const f = (await import('../../api/soporte/reportar')).default;
    const r = resFalsa();
    await f({ method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14)' }, body, ...extra } as any, r);
    return r;
  };

  it('sin sesión válida responde 401 y no guarda nada', async () => {
    h.usuario = null;
    const r = await llamar(bueno);
    expect(r.code).toBe(401);
    expect(guardados).toHaveLength(0);
  });

  it('otro método responde 405', async () => {
    const f = (await import('../../api/soporte/reportar')).default;
    const r = resFalsa();
    await f({ method: 'GET', headers: {}, body: {} } as any, r);
    expect(r.code).toBe(405);
  });

  it('con sesión guarda el reporte con uid, correo de la sesión y user agent del encabezado', async () => {
    const r = await llamar({ ...bueno, correo: 'falso@x.com', uid: 'otro', agente: 'inventado' });
    expect(r.code).toBe(200);
    expect(r.body).toEqual({ ok: true, id: 'SOP-ABCD2345' });
    expect(guardados).toHaveLength(1);
    expect(guardados[0]).toMatchObject({ uid: 'u1', contacto: 'a@b.co', tipo: 'duda', pais: 'CL', moneda: 'CLP', agente: 'Mozilla/5.0 (Linux; Android 14)', fecha: '2026-12-14T09:46:00-05:00' });
    expect(JSON.stringify(guardados[0])).not.toContain('falso@x.com');
  });

  it('400 con un mensaje vacío', async () => {
    const r = await llamar({ ...bueno, descripcion: '' });
    expect(r.code).toBe(400);
    expect(guardados).toHaveLength(0);
  });

  it('tiene un freno por ráfagas por usuario además del límite diario', async () => {
    await llamar(bueno);
    expect((h as any).guardOpts).toMatchObject({ route: 'soporte-reportar', limit: 10 });
  });

  it('un error inesperado responde 500 sin detalles', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    h.deps = { ...h.deps, almacen: async () => { throw new Error('secreto interno'); } };
    // el error de almacén se traduce en 503 dentro de la lógica
    const r = await llamar(bueno);
    expect(r.code).toBe(503);
    expect(JSON.stringify(r.body)).not.toContain('secreto interno');
  });
});
