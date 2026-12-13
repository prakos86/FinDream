import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DreamSavingsInsights } from '../../src/components/DreamSavingsInsights';
import type { Sueno } from '../../src/types';

const raiz = resolve(__dirname, '../../src');
const src = (...p: string[]) => readFileSync(resolve(raiz, ...p), 'utf8');
const api = (p: string) => readFileSync(resolve(__dirname, '../../', p), 'utf8');

const sueno = (extra: Partial<Sueno> = {}): Sueno => ({
  id: 's1', nombre: 'Viaje', meta: 1_000_000, ahorroManual: 200_000, ahorroAcumulado: 1_000_000, usarReal: false, ...extra,
});

describe('el celular no se envía a Gemini', () => {
  it('no está en el contexto del chat ni en la línea Celular del prompt', () => {
    expect(src('components/ChatPanel.tsx')).not.toContain('celular: userProfile.celular');
    expect(api('api/gemini/chat.ts')).not.toContain('Celular:');
    expect(api('server.ts')).not.toContain('Celular:');
    expect(src('components/ProfileModal.tsx')).toContain('Opcional. Solo se guarda en tu perfil.');
  });
});

describe('el error del celular se recalcula al cambiar de país', () => {
  it('hay un efecto que depende del país y del idioma', () => {
    const p = src('components/ProfileModal.tsx');
    expect(p).toContain('}, [selectedCountry, selectedLanguage]);');
    expect(p).toContain("return errorTelefono(valor, selectedCountry, selectedLanguage === 'EN' ? 'EN' : 'ES');");
  });
});

describe('saludo sin undefined', () => {
  it('usa el nombre, si no el prefijo del correo, y si no omite el nombre', () => {
    const s = src('components/SplashIntro.tsx');
    expect(s).toContain('const nombreSaludo');
    expect(s).toContain('¡Bienvenido de vuelta! Perfil sincronizado.');
    expect(s).toContain("'Welcome back! Profile synced.'");
    expect(s).toContain("'¡Registro exitoso! Te enviamos un correo para verificar tu cuenta.'");
    expect(s).not.toContain('Bienvenido, ${prof.nombre}');
    expect(s).not.toContain('Bienvenido de vuelta, ${prof.nombre}');
  });
});

describe('sueño cumplido', () => {
  it('no dice 0 meses y muestra el estado cumplido en ES y EN', () => {
    const es = renderToStaticMarkup(h(DreamSavingsInsights, { dream: sueno(), transacciones: [], selectedLanguage: 'ES', ahorroPotencial: 500_000, ahorroPlan: 200_000 }));
    expect(es).toContain('¡Sueño cumplido!');
    expect(es).not.toContain('0 meses');
    expect(es).not.toContain('En aprox.');
    const en = renderToStaticMarkup(h(DreamSavingsInsights, { dream: sueno(), transacciones: [], selectedLanguage: 'EN', ahorroPotencial: 500_000, ahorroPlan: 200_000 }));
    expect(en).toContain('Dream achieved!');
    expect(en).not.toContain('0 months');
    expect(en).not.toContain('In approx.');
  });
  it('un sueño no cumplido sigue mostrando los meses', () => {
    const html = renderToStaticMarkup(h(DreamSavingsInsights, { dream: sueno({ ahorroAcumulado: 0 }), transacciones: [], selectedLanguage: 'ES', ahorroPotencial: 500_000, ahorroPlan: 200_000 }));
    expect(html).toContain('En aprox. 5 meses');
    expect(html).not.toContain('¡Sueño cumplido!');
  });
  it('el aviso bajo la curva también muestra el estado cumplido', () => {
    const c = src('components/DreamComplianceChart.tsx');
    expect(c).toContain("esp ? '¡Sueño cumplido!' : 'Dream achieved!'");
  });
});
