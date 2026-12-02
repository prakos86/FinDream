import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Presupuestos, BannerPresupuestos, ToastsPresupuesto } from '../../src/components/Presupuestos';
import {
  CLAVES_TEXTO_PRESUPUESTO,
  TEXTOS_PRESUPUESTO,
  formatoMoneda,
  mensajeAlerta,
  textoPresupuesto,
} from '../../src/presupuestosTextos';
import { evaluarAlertasPresupuesto, type Presupuesto } from '../../src/presupuestos';
import type { Transaccion } from '../../src/types';

const h = React.createElement;
const hoy = new Date();
const iso = (d: number) => `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const gasto = (id: string, monto: number, categoria: string): Transaccion => ({ id, tipo: 'Gasto', monto, categoria, fecha: iso(1), descripcion: id });
const pre = (categoria: string | null, limite: number): Presupuesto => ({ id: `p-${categoria}`, moneda: 'COP', categoria, limite, creadoEn: '' });
const base = { moneda: 'COP' as const, categorias: ['Alimentación', 'Transporte'], idioma: 'ES' as const, hideBalances: false, traducirCategoria: (c: string) => c, onGuardar: () => {}, onEliminar: () => {} };

describe('textos de presupuestos', () => {
  it('ES y EN tienen exactamente las mismas claves y ninguna vacía', () => {
    expect(Object.keys(TEXTOS_PRESUPUESTO.EN).sort()).toEqual(Object.keys(TEXTOS_PRESUPUESTO.ES).sort());
    for (const c of CLAVES_TEXTO_PRESUPUESTO) {
      expect(TEXTOS_PRESUPUESTO.ES[c].length).toBeGreaterThan(0);
      expect(TEXTOS_PRESUPUESTO.EN[c].length).toBeGreaterThan(0);
    }
  });
  it('las variables {x} son las mismas en ES y EN', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) || []).sort();
    for (const c of CLAVES_TEXTO_PRESUPUESTO) expect(vars(TEXTOS_PRESUPUESTO.EN[c]), c).toEqual(vars(TEXTOS_PRESUPUESTO.ES[c]));
  });
  it('llena variables y formatea dinero por moneda', () => {
    expect(textoPresupuesto('ES', 'diasRestantes', { n: 5 })).toBe('5 días restantes');
    expect(textoPresupuesto('EN', 'diasRestantes', { n: 5 })).toBe('5 days left');
    expect(formatoMoneda(1_500_000, 'COP')).toMatch(/1\.500\.000/);
    expect(formatoMoneda(1_500_000, 'CLP')).toMatch(/1\.500\.000/);
    expect(formatoMoneda(1, 'COP', true)).toBe('******');
  });
  it('mensajes de alerta en español (riesgo y excedido) y con montos ocultos', () => {
    const lista = [pre('Alimentación', 1_000_000)];
    const riesgo = evaluarAlertasPresupuesto(lista, [gasto('a', 850_000, 'Alimentación')], 'COP', [], hoy).alertas[0];
    const m = mensajeAlerta(riesgo, 'ES');
    expect(m.titulo).toBe('Presupuesto al 85%');
    expect(m.detalle).toContain('Alimentación');
    expect(m.detalle).toMatch(/850\.000/);
    const excedido = evaluarAlertasPresupuesto(lista, [gasto('a', 1_200_000, 'Alimentación')], 'COP', [], hoy).alertas[0];
    expect(mensajeAlerta(excedido, 'ES').titulo).toBe('Presupuesto excedido');
    expect(mensajeAlerta(excedido, 'ES').detalle).toMatch(/200\.000/);
    expect(mensajeAlerta(excedido, 'EN').titulo).toBe('Budget exceeded');
    expect(mensajeAlerta(excedido, 'ES', { ocultar: true }).detalle).not.toMatch(/\d{3}\.\d{3}/);
  });
});

describe('<Presupuestos />', () => {
  it('sin presupuestos muestra el estado vacío y el botón para crear', () => {
    const html = renderToStaticMarkup(h(Presupuestos, { ...base, presupuestos: [], transacciones: [] }));
    expect(html).toContain('Presupuestos del mes');
    expect(html).toContain('Aún no tienes presupuestos');
    expect(html).toContain('Nuevo presupuesto');
  });
  it('barras: verde <80%, ámbar 80-99%, roja >=100%', () => {
    const html = renderToStaticMarkup(h(Presupuestos, {
      ...base,
      presupuestos: [pre('Alimentación', 1_000_000), pre('Transporte', 1_000_000), pre('Compras', 1_000_000)],
      transacciones: [gasto('a', 500_000, 'Alimentación'), gasto('b', 900_000, 'Transporte'), gasto('c', 1_000_000, 'Compras')],
    }));
    expect(html).toMatch(/data-nivel="ok"[^>]*role="progressbar"|role="progressbar"[^>]*data-nivel="ok"/);
    expect(html).toContain('bg-emerald-500');
    expect(html).toContain('bg-amber-500');
    expect(html).toContain('bg-red-500');
    expect(html).toContain('50% · Vas bien');
    expect(html).toContain('90% · En riesgo');
    expect(html).toContain('100% · Excedido');
  });
  it('muestra gastado, límite, restante y días restantes', () => {
    const html = renderToStaticMarkup(h(Presupuestos, {
      ...base, presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [gasto('a', 250_000, 'Alimentación')],
    }));
    expect(html).toMatch(/250\.000/);
    expect(html).toMatch(/Quedan[^<]*750\.000/);
    expect(html).toMatch(/(días restantes|1 día restante)/);
  });
  it('excedido: muestra cuánto se pasó; ingresos no suman', () => {
    const txs: Transaccion[] = [gasto('a', 1_300_000, 'Alimentación'), { id: 'i', tipo: 'Ingreso', monto: 9_000_000, fecha: iso(1), descripcion: 'x' }];
    const html = renderToStaticMarkup(h(Presupuestos, { ...base, presupuestos: [pre('Alimentación', 1_000_000)], transacciones: txs }));
    expect(html).toMatch(/Te pasaste por[^<]*300\.000/);
    expect(html).toContain('130%');
  });
  it('oculta los montos cuando se ocultan los balances, pero no el porcentaje', () => {
    const html = renderToStaticMarkup(h(Presupuestos, {
      ...base, hideBalances: true, presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [gasto('a', 850_000, 'Alimentación')],
    }));
    expect(html).toContain('******');
    expect(html).not.toMatch(/850\.000/);
    expect(html).toContain('85%');
  });
  it('en inglés', () => {
    const html = renderToStaticMarkup(h(Presupuestos, { ...base, idioma: 'EN', presupuestos: [], transacciones: [] }));
    expect(html).toContain('Monthly budgets');
    expect(html).toContain('New budget');
  });
  it('ignora presupuestos de otra moneda', () => {
    const html = renderToStaticMarkup(h(Presupuestos, {
      ...base, presupuestos: [{ ...pre('Alimentación', 1000), moneda: 'CLP' }], transacciones: [],
    }));
    expect(html).toContain('Aún no tienes presupuestos');
  });
});

describe('<BannerPresupuestos />', () => {
  const props = { moneda: 'COP' as const, idioma: 'ES' as const, onVer: () => {} };
  it('no aparece si todo va bien o no hay presupuestos', () => {
    expect(renderToStaticMarkup(h(BannerPresupuestos, { ...props, presupuestos: [], transacciones: [] }))).toBe('');
    expect(renderToStaticMarkup(h(BannerPresupuestos, { ...props, presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [gasto('a', 100_000, 'Alimentación')] }))).toBe('');
  });
  it('resume excedidos y en riesgo', () => {
    const html = renderToStaticMarkup(h(BannerPresupuestos, {
      ...props,
      presupuestos: [pre('Alimentación', 100_000), pre('Transporte', 1_000_000), pre('Compras', 1_000_000)],
      transacciones: [gasto('a', 150_000, 'Alimentación'), gasto('b', 850_000, 'Transporte'), gasto('c', 10, 'Compras')],
    }));
    expect(html).toContain('1 presupuesto excedido');
    expect(html).toContain('1 en riesgo');
    expect(html).toContain('data-nivel="excedido"');
  });
  it('plural y solo en riesgo (ámbar)', () => {
    const html = renderToStaticMarkup(h(BannerPresupuestos, {
      ...props, presupuestos: [pre('Alimentación', 100_000)], transacciones: [gasto('a', 90_000, 'Alimentación')],
    }));
    expect(html).toContain('1 en riesgo');
    expect(html).toContain('data-nivel="riesgo"');
    const dos = renderToStaticMarkup(h(BannerPresupuestos, {
      ...props, presupuestos: [pre('Alimentación', 10), pre('Transporte', 10)], transacciones: [gasto('a', 50, 'Alimentación'), gasto('b', 50, 'Transporte')],
    }));
    expect(dos).toContain('2 presupuestos excedidos');
  });
});

describe('<ToastsPresupuesto />', () => {
  it('muestra el aviso en español con role="alert"; vacío no renderiza nada', () => {
    const a = evaluarAlertasPresupuesto([pre('Alimentación', 1_000_000)], [gasto('a', 1_100_000, 'Alimentación')], 'COP', [], hoy).alertas[0];
    const html = renderToStaticMarkup(h(ToastsPresupuesto, { alertas: [{ ...a, id: 't1' }], idioma: 'ES', hideBalances: false, traducirCategoria: c => c, onCerrar: () => {} }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('Presupuesto excedido');
    expect(html).toContain('Alimentación');
    expect(renderToStaticMarkup(h(ToastsPresupuesto, { alertas: [], idioma: 'ES', hideBalances: false, traducirCategoria: c => c, onCerrar: () => {} }))).toBe('');
  });
});
