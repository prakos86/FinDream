import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { hoyLocal, fechaCorta, fechaLegible, leerFechaLocal } from '../../src/fechas';
import { fechaLocalISO } from '../../src/recurrentes';
import { traducirFrecuencia, traducirCategoria } from '../../src/etiquetas';
import { formatearDinero } from '../../src/formatoMoneda';
import { formatoMoneda, textoPresupuesto } from '../../src/presupuestosTextos';

const raiz = resolve(__dirname, '../../src');
const src = (...p: string[]) => readFileSync(resolve(raiz, ...p), 'utf8');
const archivos = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? archivos(join(dir, e.name)) : [join(dir, e.name)]);

describe('fechas en hora local (QA ronda 2: «4 dic» el 3 dic)', () => {
  it('hoyLocal coincide con la fecha local, no con la UTC', () => {
    expect(hoyLocal()).toBe(fechaLocalISO(new Date()));
  });
  it('una fecha YYYY-MM-DD no se corre un día', () => {
    const d = leerFechaLocal('2026-12-03');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 3]);
    expect(leerFechaLocal('2026-12-03T23:30:00.000Z').getDate()).toBe(3);
  });
  it('sigue el idioma de la app', () => {
    expect(fechaCorta('2026-12-03', 'ES')).toBe('3 dic');
    expect(fechaCorta('2026-12-03', 'EN')).toBe('Dec 3');
    expect(fechaLegible('2026-12-03', 'ES')).toContain('2026');
    expect(fechaLegible('2026-12-03', 'EN')).toBe('Dec 3, 2026');
  });
  it('ya no se usa toISOString para fechas de movimientos', () => {
    const malos = archivos(raiz)
      .filter(f => /\.(ts|tsx)$/.test(f) && !f.endsWith('importacion.ts'))
      .filter(f => /toISOString\(\)\.(substring\(0, ?10\)|split\('T'\)\[0\]|slice\(0, ?10\))/.test(readFileSync(f, 'utf8')));
    expect(malos.map(f => f.replace(raiz, ''))).toEqual([]);
  });
});

describe('montos sin espacio tras el $ (QA ronda 2)', () => {
  it('Compromiso mensual: «$0» y «$1.200.000»', () => {
    expect(formatearDinero(0)).toBe('$0');
    expect(formatearDinero(1200000)).toBe('$1.200.000');
    expect(formatearDinero(1200000)).not.toMatch(/\s/);
  });
  it('presupuestos y tendencia usan el mismo formato', () => {
    expect(formatoMoneda(800000, 'COP')).toBe('$800.000');
    expect(formatoMoneda(-45990, 'CLP')).toBe('-$45.990');
    expect(textoPresupuesto('EN', 'limitePlaceholder')).toBe('E.g. 800.000');
  });
});

describe('inglés (QA ronda 2)', () => {
  it('frecuencias y categorías de gastos fijos', () => {
    expect(traducirFrecuencia('Mensual', 'EN')).toBe('Monthly');
    expect(traducirFrecuencia('Mensual', 'ES')).toBe('Mensual');
    expect(traducirCategoria('Servicios', 'EN')).toBe('Utilities');
  });
  it('pantallas sin texto en español fijo', () => {
    // App.tsx más las pestañas que salieron a su propio componente
    const app = ['App.tsx', 'components/ResumenPanel.tsx', 'components/ProductosPanel.tsx', 'components/InsightsPanel.tsx']
      .map(f => src(f)).join('\n');
    for (const frag of [
      "'Percentage breakdown by category'", "'Used / Debt'", "'💡 Tips'", "'New Transaction'",
      "'Type Manually'", "'Dictate by Voice'", "'Connect Google Sheets'", "'Close'", "'Confirm'",
    ]) expect(app).toContain(frag);
    expect(src('components', 'TransactionForm.tsx')).toContain("'Save Transaction'");
    expect(src('components', 'GastosRecurrentes.tsx')).toContain("isES ? 'Días' : 'Days'");
    expect(src('components', 'DreamComplianceChart.tsx')).toContain("esp ? 'Cuesta' : 'Costs'");
  });
  it('los gráficos de categorías usan la categoría traducida', () => {
    expect(src('components', 'ResumenPanel.tsx')).toContain('${translateCategory(payload.nombre)}');
  });
});

describe('otros detalles de la ronda 2', () => {
  it('el formulario de sueño no parece precargado (placeholders descriptivos)', () => {
    const dcc = src('components', 'DreamComplianceChart.tsx');
    expect(dcc).not.toContain('"Ej: 5.000.000"');
    expect(dcc).not.toContain('"Ej: 300.000"');
  });
  it('los ejemplos de monto llevan separador de miles', () => {
    expect(src('App.tsx')).not.toContain('placeholder="Ej: 10000000"');
    expect(src('components', 'ProfileModal.tsx')).not.toContain('"Ej: 5000000"');
  });
  it('«Agregar manual» abre directo el formulario (UX 1, M1; antes abría el menú)', () => {
    const app = src('components', 'ResumenPanel.tsx');
    const bloque = app.slice(app.indexOf("'+ Agregar manual'") - 400, app.indexOf("'+ Agregar manual'"));
    expect(bloque).toContain("setPopupInitialChoice('form')");
  });
  it('la confirmación de importación muestra fechas legibles', () => {
    expect(src('App.tsx')).toContain('fechaLegible(t.fecha, selectedLanguage)');
  });
});
