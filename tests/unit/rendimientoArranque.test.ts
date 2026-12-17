import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(__dirname, '..', '..');
const leer = (...p: string[]) => readFileSync(join(raiz, ...p), 'utf8');

describe('arranque más rápido', () => {
  it('la primera visita no se recarga cuando el service worker toma el control por primera vez', () => {
    const html = leer('index.html');
    expect(html).toContain('const teniaControlador = Boolean(navigator.serviceWorker.controller);');
    expect(html).toMatch(/if \(!teniaControlador\) return;/);
    // la recarga por versión nueva sigue existiendo
    expect(html).toContain('window.location.reload();');
  });

  it('preconnect a las fuentes de Google', () => {
    const html = leer('index.html');
    expect(html).toContain('<link rel="preconnect" href="https://fonts.googleapis.com" />');
    expect(html).toContain('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />');
  });

  it('los archivos con hash se guardan en caché un año (immutable) y sw.js sigue revalidándose', () => {
    const v = JSON.parse(leer('vercel.json'));
    const regla = v.headers.find((h: any) => h.source === '/assets/(.*)');
    expect(regla.headers).toContainEqual({ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' });
    expect(v.headers.some((h: any) => /sw/.test(h.source))).toBe(false);
  });

  it('Movimientos y Sueños se cargan de forma diferida y recharts no está en el arranque', () => {
    const app = leer('src', 'App.tsx');
    expect(app).toContain("React.lazy(() => import('./components/ResumenPanel'))");
    expect(app).toContain("React.lazy(() => import('./components/SuenosPanel'))");
    expect(app).not.toMatch(/^import .*from 'recharts'/m);
    const vite = leer('vite.config.ts');
    expect(vite).toContain("return 'vendor-react'");
  });

  it('el service worker sirve /assets/ desde la caché primero', () => {
    const sw = leer('public', 'sw.js');
    expect(sw).toContain("pathname.startsWith('/assets/')");
    expect(sw.indexOf('esAsset')).toBeLessThan(sw.indexOf('// Network-First with cache fallback strategy'));
  });
});
