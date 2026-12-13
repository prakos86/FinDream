import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Gmf4x1000 } from '../../src/components/Gmf4x1000';
import { traducirFormaPago } from '../../src/etiquetas';

const src = (...p: string[]) => readFileSync(resolve(__dirname, '../../src', ...p), 'utf8');

describe('ronda 3 de QA sobre #22: inglés y detalles', () => {
  it('Consejos IA: el contenido sale en el idioma activo', () => {
    const app = src('components', 'InsightsPanel.tsx');
    expect(app).toContain("'Personalized recommendations'");
    expect(app).toContain("selectedLanguage === 'ES' ? 'del total' : 'of total'");
    expect(app).toContain("selectedLanguage === 'ES' ? 'con' : 'with'");
    expect(app).not.toContain('>Recomendaciones personalizadas</p>');
  });
  it('«Tarjeta de Crédito» se traduce en la confirmación de importación', () => {
    expect(traducirFormaPago('Tarjeta de Crédito', 'EN')).toBe('Credit Card');
    expect(src('App.tsx')).toContain('{traducirFormaPago(o, selectedLanguage)}');
  });
  it('el 4x1000 usa punto decimal en inglés (0.4%) y coma en español (0,4%)', () => {
    const render = (idioma: 'ES' | 'EN') =>
      renderToStaticMarkup(h(Gmf4x1000, { transaccionesPeriodo: [], periodoLabel: 'x', hideBalances: false, idioma }));
    expect(render('EN')).toContain('0.4%');
    expect(render('EN')).not.toContain('0,4%');
    expect(render('ES')).toContain('0,4%');
  });
  it('el eje del gráfico del sueño abrevia con el idioma ("$1.5M" en inglés)', () => {
    expect(src('components/DreamComplianceChart.tsx')).toContain("toLocaleString(selectedLanguage === 'ES' ? 'es-CO' : 'en-US', { notation: 'compact'");
    expect((1_500_000).toLocaleString('en-US', { notation: 'compact', compactDisplay: 'short' })).toBe('1.5M');
  });
  it('el efectivo lleva 💵 y las demás formas 💳 en la lista de movimientos', () => {
    expect(src('components', 'ResumenPanel.tsx')).toContain("/^efectivo/i.test(t.formaPago) ? '💵' : '💳'");
  });
  it('el modal de gasto recurrente no es más ancho que el marco del teléfono', () => {
    const t = src('components/GastosRecurrentes.tsx');
    expect(t).toContain('rounded-t-[36px] w-full max-w-md');
    expect(t).not.toContain('max-w-lg');
  });
  it('el encabezado deja aire entre el título con bandera y el chip de país', () => {
    const app = src('App.tsx');
    expect(app).toContain('sticky top-0 z-20 shadow-xs">\n        <div className="flex items-center gap-2.5 min-w-0">');
    // el chip de país salió del encabezado (país e idioma se cambian desde Mi Cuenta);
    // la bandera queda junto al título sin encogerse
    expect(app).toContain('<span className="shrink-0">{effectiveCountry === \'CO\' ? \'🇨🇴\' : \'🇨🇱\'}</span>');
  });
  it('el toast de gasto lleva check y está en minúscula', () => {
    const t = src('components/TransactionForm.tsx');
    expect(t).toContain('true // éxito');
    expect(t).toContain('"¡Gasto registrado!"');
    expect(src('App.tsx')).not.toMatch(/"Gasto Registrado"|'Gasto Registrado'/);
  });
});
