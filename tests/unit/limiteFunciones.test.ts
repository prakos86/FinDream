import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// El plan Hobby de Vercel admite como máximo 12 funciones por despliegue (cada archivo de api/ que no empieza por «_» es una;
// una ruta dinámica como [accion].ts cuenta una sola vez). Si se pasa, el despliegue falla con exceeded_serverless_functions_per_deployment.
const raiz = join(__dirname, '..', '..', 'api');
const funciones = (dir: string): string[] =>
  readdirSync(dir).flatMap(f => {
    if (f.startsWith('_')) return [];
    const p = join(dir, f);
    return statSync(p).isDirectory() ? funciones(p) : /\.(ts|js)$/.test(f) ? [p] : [];
  });

describe('límite de funciones de Vercel (plan Hobby)', () => {
  it('api/ tiene como máximo 12 funciones', () => {
    const lista = funciones(raiz);
    expect(lista.length, lista.join('\n')).toBeLessThanOrEqual(12);
  });

  it('/api/push/subscribe y /unsubscribe siguen resueltos por la ruta dinámica y el cron conserva su archivo', async () => {
    const lista = funciones(raiz).map(f => f.slice(raiz.length + 1));
    expect(lista).toContain(join('push', '[accion].ts'));
    expect(lista).toContain(join('push', 'cron.ts'));
    expect(lista).toContain(join('soporte', 'reportar.ts'));
    const vercel = JSON.parse(readFileSync(join(raiz, '..', 'vercel.json'), 'utf8'));
    expect(vercel.crons).toEqual([{ path: '/api/push/cron', schedule: '0 23 * * *' }]);
  });

  it('el despachador envía cada acción a su manejador y responde 404 a otra', async () => {
    const despachador = (await import('../../api/push/[accion]')).default;
    const res = () => {
      const r: any = { code: 0, body: undefined };
      r.status = (c: number) => { r.code = c; return r; };
      r.json = (b: any) => { r.body = b; return r; };
      r.setHeader = () => r;
      r.end = () => r;
      return r;
    };
    const otra = res();
    await despachador({ method: 'POST', headers: {}, query: { accion: 'otra' }, body: {} } as any, otra);
    expect(otra.code).toBe(404);
    // sin sesión, cada manejador real responde 401 (la guardia corre antes que nada)
    for (const accion of ['subscribe', 'unsubscribe']) {
      const r = res();
      await despachador({ method: 'POST', headers: {}, query: { accion }, body: {} } as any, r);
      expect(r.code, accion).toBe(401);
    }
  });
});
