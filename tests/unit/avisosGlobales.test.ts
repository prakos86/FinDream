import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AvisoGlobal, CapaAvisos, DURACION_AVISO_MS, DURACION_AVISO_LOCAL_MS } from '../../src/components/AvisoGlobal';
import { ToastsPresupuesto } from '../../src/components/Presupuestos';
import { evaluarAlertasPresupuesto, type Presupuesto } from '../../src/presupuestos';
import type { Transaccion } from '../../src/types';

const h = React.createElement;
const raizSrc = join(__dirname, '..', '..', 'src');

describe('AvisoGlobal', () => {
  it('sin aviso no renderiza nada', () => {
    expect(renderToStaticMarkup(h(AvisoGlobal, { aviso: null }))).toBe('');
  });

  it('aviso positivo: texto, subtítulo, aria-live polite y data-positivo', () => {
    const html = renderToStaticMarkup(h(AvisoGlobal, {
      aviso: { text: 'Gasto Registrado', subtext: 'Monto: $10.000', isPositive: true },
      onCerrar: () => {},
      etiquetaCerrar: 'Cerrar',
    }));
    expect(html).toContain('data-testid="aviso-global"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-atomic="true"');
    expect(html).toContain('role="status"');
    expect(html).toContain('data-positivo="si"');
    expect(html).toContain('Gasto Registrado');
    expect(html).toContain('Monto: $10.000');
    expect(html).toContain('aria-label="Cerrar"');
    expect(html).toContain('bg-slate-900/95');
    expect(html).toContain('border-teal-400/40');
  });

  it('aviso negativo usa el acento rosa y data-positivo="no"', () => {
    const html = renderToStaticMarkup(h(AvisoGlobal, {
      aviso: { text: 'Error', subtext: 'Valor inválido', isPositive: false },
    }));
    expect(html).toContain('data-positivo="no"');
    expect(html).toContain('Error');
    expect(html).toContain('Valor inválido');
    expect(html).toContain('border-rose-400/40');
    expect(html).not.toContain('aria-label="Cerrar"');
  });
});

describe('CapaAvisos', () => {
  it('vacía no renderiza nada', () => {
    expect(renderToStaticMarkup(h(CapaAvisos, { aviso: null, onCerrarAviso: () => {} }))).toBe('');
  });

  it('apila el aviso global encima de los toasts de presupuesto, sin una segunda capa absoluta', () => {
    const hoy = new Date();
    const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
    const pre: Presupuesto = { id: 'p1', moneda: 'COP', categoria: 'Alimentación', limite: 1_000_000, creadoEn: '' };
    const tx: Transaccion = { id: 't1', tipo: 'Gasto', monto: 1_100_000, categoria: 'Alimentación', fecha: iso, descripcion: 'x' };
    const alerta = evaluarAlertasPresupuesto([pre], [tx], 'COP', [], hoy).alertas[0];

    const html = renderToStaticMarkup(h(CapaAvisos, {
      aviso: { text: 'Gasto Registrado', subtext: 'Monto: $1.100.000', isPositive: true },
      onCerrarAviso: () => {},
      etiquetaCerrar: 'Cerrar',
    }, h(ToastsPresupuesto, {
      alertas: [{ ...alerta, id: 'toast-1' }],
      idioma: 'ES',
      hideBalances: false,
      traducirCategoria: (c: string) => c,
      onCerrar: () => {},
      embebido: true,
    })));

    expect(html).toContain('data-testid="capa-avisos"');
    expect(html).toContain('data-testid="aviso-global"');
    expect(html).toContain('Gasto Registrado');
    expect(html).toContain('data-testid="toast-presupuesto"');
    expect(html).toContain('Presupuesto excedido');
    expect(html).toContain('Alimentación');
    // Una sola capa de posicionamiento absoluto (la de CapaAvisos), no otra de ToastsPresupuesto.
    expect(html.split('absolute top-[calc(4.75rem').length - 1).toBe(1);
    expect(html.indexOf('aviso-global')).toBeLessThan(html.indexOf('toast-presupuesto'));
  });
});

describe('duraciones y cableado en App', () => {
  it('conserva 4,5 s para avisos normales y 8 s para modo local', () => {
    expect(DURACION_AVISO_MS).toBe(4500);
    expect(DURACION_AVISO_LOCAL_MS).toBe(8000);
  });

  it('App pinta CapaAvisos con notchAlert (ya no deja el estado sin JSX)', () => {
    const src = readFileSync(join(raizSrc, 'App.tsx'), 'utf8');
    expect(src).toMatch(/<CapaAvisos[\s\S]*aviso=\{notchAlert\}/);
    expect(src).toMatch(/useAvisoGlobal\(/);
    expect(src).toMatch(/triggerDynamicIsland/);
    expect(src).not.toMatch(/let notchTimeout:\s*any/);
  });

  it('useFirestore usa triggerDynamicIsland con la duración de modo local', () => {
    const src = readFileSync(join(raizSrc, 'hooks', 'useFirestore.ts'), 'utf8');
    expect(src).toMatch(/DURACION_AVISO_LOCAL_MS/);
    expect(src).toMatch(/triggerDynamicIsland\(/);
    expect(src).not.toMatch(/setNotchAlert/);
  });
});
