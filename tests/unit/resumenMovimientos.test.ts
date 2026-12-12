import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PESTANA_INICIO, PESTANAS_PRINCIPALES, pestanaActivaPrincipal } from '../../src/navegacion';

// Dic 12: «Sueña» y «Logra» se unen en Mi Ruta, y al entrar se abre Movimientos.
const leer = (...r: string[]) => readFileSync(join(__dirname, '..', '..', ...r), 'utf8');
const ruta = leer('src', 'components', 'RutaFinanciera.tsx');
const app = leer('src', 'App.tsx');

describe('Mi Ruta: «Sueña» y «Logra» en un solo bloque', () => {
  it('ya no hay dos etapas separadas «3. Sueña» y «5. Logra»', () => {
    expect(ruta).not.toContain("'3. Sueña' : '3. Dream'");
    expect(ruta).not.toContain("'5. Logra' : '5. Achieve'");
    expect(ruta).toContain("'3. Sueña y logra' : '3. Dream and achieve'");
  });

  it('conserva lo que mostraba cada una: sueños creados, cumplidos y la insignia de logrados', () => {
    expect(ruta).toContain("'sueño creado' : 'sueños creados'");
    expect(ruta).toContain("'dream created' : 'dreams created'");
    expect(ruta).toContain("'sueño cumplido' : 'sueños cumplidos'");
    expect(ruta).toContain("'dream achieved' : 'dreams achieved'");
    expect(ruta).toContain("s.ahorroAcumulado >= s.meta");
    expect(ruta).toContain("'logrado' : 'logrados'");
    expect(ruta).toContain('data-etapa="suena-logra"');
  });

  it('el bloque unido sigue llevando a Sueños, igual que las dos etapas', () => {
    const i = ruta.indexOf('data-etapa="suena-logra"');
    expect(ruta.slice(i, i + 400)).toContain("setActiveTab('cloud')");
    expect((ruta.match(/setActiveTab\('cloud'\)/g) || []).length).toBe(1);
  });

  it('quedan cuatro etapas numeradas en orden', () => {
    const titulos = [...ruta.matchAll(/'(\d)\. [^']+' : '\d\. /g)].map(m => m[1]);
    expect(titulos).toEqual(['1', '2', '3', '4']);
  });
});

describe('al entrar se abre Movimientos', () => {
  it('la pestaña inicial es Movimientos (finance)', () => {
    expect(PESTANA_INICIO).toBe('finance');
    expect(pestanaActivaPrincipal(PESTANA_INICIO)).toBe('finance');
    expect(app).toContain('useState<Pestana>(PESTANA_INICIO)');
    expect(app).toContain("useState<'movimientos' | 'recurrentes' | 'cuotas'>('movimientos')");
  });

  it('Mi Ruta sigue en la barra y el enlace de presupuestos sigue abriendo Balance', () => {
    expect(PESTANAS_PRINCIPALES.map(p => p.id)).toContain('ruta');
    expect(app).toContain('if (pideAbrirBalance(window.location.search))');
  });

  it('la PWA abre en «/», sin pestaña fijada', () => {
    expect(JSON.parse(leer('public', 'manifest.json')).start_url).toBe('/');
  });
});
