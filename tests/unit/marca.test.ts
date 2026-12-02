import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// La marca es FinDream. "Finanza Insight" era el nombre del prototipo y no debe volver a aparecer.
const raiz = join(__dirname, '..', '..');
const leer = (...ruta: string[]) => readFileSync(join(raiz, ...ruta), 'utf8');
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap(f => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });

describe('marca FinDream', () => {
  it('metadata.json, manifest e index.html usan FinDream', () => {
    expect(JSON.parse(leer('metadata.json')).name).toBe('FinDream');
    const manifest = JSON.parse(leer('public', 'manifest.json'));
    expect(manifest.short_name).toBe('FinDream');
    expect(manifest.name).toMatch(/^FinDream/);
    const html = leer('index.html');
    expect(html).toMatch(/<title>FinDream/);
    expect(html).toMatch(/apple-mobile-web-app-title" content="FinDream"/);
  });

  it('ningún archivo de código, API o configuración menciona "Finanza Insight"', () => {
    const rutas = [
      ...archivos(join(raiz, 'src')),
      ...archivos(join(raiz, 'api')),
      ...archivos(join(raiz, 'public')).filter(f => /\.(json|html|js)$/.test(f)),
      join(raiz, 'index.html'),
      join(raiz, 'metadata.json'),
      join(raiz, 'server.ts'),
      join(raiz, 'README.md'),
    ];
    for (const f of rutas) {
      expect(/finanza[\s_-]*insight/i.test(readFileSync(f, 'utf8')), `${f} menciona Finanza Insight`).toBe(false);
    }
  });
});
