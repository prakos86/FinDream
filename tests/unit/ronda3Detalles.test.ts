import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DreamSavingsInsights } from '../../src/components/DreamSavingsInsights';
import { mesesParaMeta } from '../../src/suenos';
import { formasDePagoPorDefecto, formasDePagoRecurrentes } from '../../src/pais';
import { formatearDinero } from '../../src/formatoMoneda';
import type { Sueno } from '../../src/types';

const raiz = resolve(__dirname, '../../src');
const src = (...p: string[]) => readFileSync(resolve(raiz, ...p), 'utf8');
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap(n => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? archivos(f) : [f];
  });

describe('ronda 3 de QA sobre #23: contraste en modo oscuro', () => {
  it('ninguna clase de Tailwind usa un tono inexistente (no generan CSS y el texto queda gris claro sobre blanco)', () => {
    const invalido = /\b(?:text|placeholder|fill|stroke|bg|border|ring|from|to|via|divide)-[a-z]+-(?:150|250|350|450|550|650|750|850|905|805|755|505|705|605|955|205|155|105)(?![0-9])/;
    const malos = archivos(raiz)
      .filter(f => f.endsWith('.tsx'))
      .filter(f => invalido.test(readFileSync(f, 'utf8')));
    expect(malos).toEqual([]);
  });
  it('las superficies blancas traen texto oscuro por defecto (el body es claro)', () => {
    expect(src('index.css')).toMatch(/\.bg-white\s*\{\s*color:\s*#0f172a/);
  });
  it('el subtítulo de «Registrar tu Primer Sueño» usa un gris legible', () => {
    const t = src('components/DreamComplianceChart.tsx');
    expect(t).not.toContain('text-slate-505');
    expect(t).toMatch(/text-slate-[67]00[^"]*"[^>]*>\s*\{esp \? 'Comienza ingresando/);
  });
});

describe('ronda 3 de QA sobre #23: análisis del sueño con el plan', () => {
  const sueno: Sueno = { id: 's1', nombre: 'Viaje QA', meta: 5_000_000, ahorroManual: 300_000, usarReal: false, ahorroAcumulado: 0 };
  const html = (ahorroPotencial: number, ahorroPlan: number, s: Sueno = sueno) =>
    renderToStaticMarkup(h(DreamSavingsInsights, { dream: s, transacciones: [], selectedLanguage: 'ES', ahorroPotencial, ahorroPlan }));

  it('sin historial usa el plan: «$300.000/mes», 17 meses y en buen camino (igual que la curva)', () => {
    expect(mesesParaMeta(5_000_000, 300_000)).toBe(17);
    const out = html(0, 300_000);
    expect(out).toContain('$300.000');
    expect(out).toContain('/mes</span>');
    expect(out).toContain('En aprox. 17 meses');
    expect(out).toContain('✅ Vas en buen camino');
    expect(out).not.toContain('Indefinida');
    expect(out).not.toContain('Necesita');
    expect(out).not.toContain('No útil');
  });
  it('sin plan ni historial queda «Indefinida» sin el subtítulo «Ahorro requerido»', () => {
    const out = html(0, 0, { ...sueno, ahorroManual: 0 });
    expect(out).toContain('Indefinida');
    expect(out).not.toContain('Ahorro requerido');
    expect(out).toContain('⚠️');
  });
  it('si el plan pide más de lo que te sobra, avisa', () => {
    expect(html(100_000, 300_000)).toContain('Tu plan pide más de lo que en promedio te sobra');
  });
  it('el gráfico pasa el plan del sueño a la tarjeta de análisis', () => {
    expect(src('components/DreamComplianceChart.tsx')).toMatch(/<DreamSavingsInsights[\s\S]*?ahorroPlan=\{sAhorro\}/);
  });
  it('los textos pequeños de la tarjeta tienen contraste AA (slate-600 o más oscuro)', () => {
    const t = src('components/DreamSavingsInsights.tsx');
    expect(t).not.toMatch(/text-slate-(?:300|400|500)/);
  });
});

describe('ronda 3 de QA sobre #23: Chile, montos y suscripciones', () => {
  it('Chile no ofrece «PSE / Débito»; Colombia sí', () => {
    expect(formasDePagoPorDefecto('CL').join('|')).not.toContain('PSE');
    expect(formasDePagoPorDefecto('CO')).toContain('PSE / Débito');
    expect(formasDePagoRecurrentes('CL').join('|')).not.toContain('PSE');
    expect(formasDePagoRecurrentes('CL')).toContain('Webpay');
    expect(src('App.tsx')).toContain('formasDePagoPorDefecto(effectiveCountry)');
  });
  it('el toast de gasto usa el formato de pesos (7.000, no 7000) y la comilla de éxito', () => {
    expect(formatearDinero(-7000)).toBe('-$7.000');
    const t = src('components/TransactionForm.tsx');
    expect(t).toContain('formatearNumero(num)');
    expect(t).not.toContain("toLocaleString('es-ES')");
    expect(src('App.tsx')).not.toContain('"Gasto Registrado"');
  });
  it('los montos en pesos no usan es-ES (no agrupa 4 cifras)', () => {
    const app = src('App.tsx');
    expect(app).not.toMatch(/\.toLocaleString\('es-ES'(?:, \{ (?:minimumFractionDigits|maximumFractionDigits): 0 \})?\)/);
  });
  it('Suscripciones: placeholders en formato de pesos, «Ej.» con mayúscula y botón dentro del marco', () => {
    const t = src('components/SuscripcionesPanel.tsx');
    expect(t).not.toContain('placeholder="0.00"');
    expect(t).toContain("'Ej. 15.000'");
    expect(t).toContain('Ej. Netflix, Spotify, iCloud');
    expect(t).not.toContain('"ej. Netflix');
    expect(t).not.toMatch(/className="fixed bottom-24 right-6/);
    expect(t).toContain("getElementById('ios-app-container')");
    // ronda UX 1 (#28): el botón flotante se quitó (había tres botones de agregar); el modal va dentro del marco
    expect(t).not.toContain('absolute bottom-24 right-5');
  });
});
