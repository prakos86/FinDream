import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Guardas simples sobre el código fuente para que no vuelvan dos regresiones:
// 1) pdfjs-dist importado de forma estática (rompe la carga diferida del chunk vendor-pdf)
// 2) copias locales de normalizarMonto en los componentes
const raiz = join(__dirname, '..', '..', 'src');
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap(f => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });

describe('código fuente', () => {
  it('pdfjs-dist solo se importa de forma dinámica y únicamente desde documentParsing.ts', () => {
    for (const f of archivos(raiz)) {
      const src = readFileSync(f, 'utf8');
      const estatico = /^\s*import[^'"\n]*from\s*['"]pdfjs-dist[^'"]*['"]/m.test(src) || /^\s*import\s*['"]pdfjs-dist/m.test(src);
      expect(estatico, `${f} importa pdfjs-dist de forma estática`).toBe(false);
      if (/import\(\s*['"]pdfjs-dist/.test(src)) {
        expect(f.endsWith('documentParsing.ts'), `${f} no debería cargar pdfjs-dist`).toBe(true);
      }
    }
  });

  it('ChatPanel usa normalizarMonto compartido y no una copia local', () => {
    const src = readFileSync(join(raiz, 'components', 'ChatPanel.tsx'), 'utf8');
    expect(src).not.toMatch(/normalizarMontoLocal/);
    expect(src).toMatch(/normalizarMonto\b/);
  });
});
