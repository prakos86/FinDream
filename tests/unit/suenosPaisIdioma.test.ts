import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ahorroDelPlan, mesesParaMeta, movimientosDeMoneda, restanteSueno, textoDuracion } from '../../src/suenos';
import { etiquetaFiltro, formasDePagoPorDefecto, formasDePagoRecurrentes, formatearSaldo, progresoGasto } from '../../src/pais';
import { DreamSavingsInsights } from '../../src/components/DreamSavingsInsights';
import { TendenciaMensual, abreviar } from '../../src/components/TendenciaMensual';
import type { Sueno, Transaccion } from '../../src/types';

const h = React.createElement;
const sueno: Sueno = { id: 's', nombre: 'Viaje a Cartagena', meta: 6_000_000, ahorroManual: 500_000, ahorroAcumulado: 200_000, usarReal: false };

describe('sueños: una sola regla de proyección (QA M3)', () => {
  it('meses hacia arriba con el ahorro del plan', () => {
    expect(restanteSueno(sueno)).toBe(5_800_000);
    expect(ahorroDelPlan(sueno, 9_999_999)).toBe(500_000);
    expect(ahorroDelPlan({ ...sueno, usarReal: true }, 2_000_000)).toBe(2_000_000);
    expect(ahorroDelPlan({ ...sueno, usarReal: true }, -10)).toBe(0);
    expect(mesesParaMeta(5_800_000, 500_000)).toBe(12); // 11,6 -> 12 (antes la curva decía 12 y otro texto 11)
    expect(mesesParaMeta(0, 500_000)).toBe(0);
    expect(mesesParaMeta(100, 0)).toBeNull();
  });
  it('duración legible', () => {
    expect(textoDuracion(12, 'ES')).toBe('1 año');
    expect(textoDuracion(14, 'ES')).toBe('1 año y 2 meses');
    expect(textoDuracion(3, 'EN')).toBe('3 months');
  });
  it('la tarjeta de análisis usa el plan, no el ahorro potencial', () => {
    const html = renderToStaticMarkup(h(DreamSavingsInsights, { dream: sueno, transacciones: [], selectedLanguage: 'ES', ahorroPotencial: 3_000_000, ahorroPlan: 500_000 }));
    expect(html).toContain('Tu plan');
    expect(html).toMatch(/500\.000/);
    expect(html).toContain('12 meses');
    // Cambiar el plan cambia la proyección
    const otro = renderToStaticMarkup(h(DreamSavingsInsights, { dream: sueno, transacciones: [], selectedLanguage: 'ES', ahorroPotencial: 3_000_000, ahorroPlan: 2_900_000 }));
    expect(otro).toContain('2 meses');
  });
  it('avisa si el plan supera lo que sobra en promedio', () => {
    const html = renderToStaticMarkup(h(DreamSavingsInsights, { dream: sueno, transacciones: [], selectedLanguage: 'ES', ahorroPotencial: 100_000, ahorroPlan: 500_000 }));
    expect(html).toContain('Ajusta tu plan');
  });
  it('la curva y la recomendación usan la misma regla y comparan con el plan', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'DreamComplianceChart.tsx'), 'utf8');
    expect(src).not.toContain('Math.round(mesCumplimientoReal)');
    expect(src).toContain('mesesPlanActivo');
    expect(src).toContain('comparacion-plan');
    expect(src).toContain('ahorroPlan={sAhorro}');
  });
  it('el superávit solo usa movimientos de la moneda del país', () => {
    const tx = (paisMoneda?: 'COP' | 'CLP'): Transaccion => ({ id: Math.random().toString(), tipo: 'Ingreso', monto: 1, fecha: '2026-12-01', descripcion: '', ...(paisMoneda ? { paisMoneda } : {}) });
    expect(movimientosDeMoneda([tx('COP'), tx('CLP'), tx()], 'CLP')).toHaveLength(1);
  });
});

describe('Chile (QA M8)', () => {
  it('sin PSE en Chile; Colombia lo conserva', () => {
    expect(formasDePagoPorDefecto('CL').some(f => /PSE/.test(f))).toBe(false);
    expect(formasDePagoRecurrentes('CL').some(f => /PSE|Nequi|Daviplata/.test(f))).toBe(false);
    expect(formasDePagoPorDefecto('CO')).toContain('PSE / Débito');
    expect(formasDePagoRecurrentes('CO')).toContain('Nequi');
  });
  it('saldo negativo con el signo antes del símbolo y miles locales', () => {
    expect(formatearSaldo(-45990, 'CL')).toBe('-$45.990');
    expect(formatearSaldo(4500, 'CO')).toBe('$4.500');
  });
  it('progreso con gastos y sin ingresos ya no dice 0%', () => {
    expect(progresoGasto(0, 45990, 'ES')).toEqual({ porcentaje: 100, texto: 'Sin ingresos' });
    expect(progresoGasto(0, 0, 'ES')).toEqual({ porcentaje: 0, texto: '0%' });
    expect(progresoGasto(1000, 250, 'ES')).toEqual({ porcentaje: 25, texto: '25%' });
    expect(progresoGasto(1000, 1500, 'ES')).toEqual({ porcentaje: 100, texto: '150%' });
  });
});

describe('inglés (QA M13)', () => {
  it('filtros de tiempo', () => {
    expect(['Día', 'Semana', 'Mes', 'Año', 'Personalizado'].map(f => etiquetaFiltro(f, 'EN'))).toEqual(['Day', 'Week', 'Month', 'Year', 'Range']);
    expect(etiquetaFiltro('Personalizado', 'ES')).toBe('Rango');
  });
  it('tendencia mensual y exportar en inglés', () => {
    const html = renderToStaticMarkup(h(TendenciaMensual, { transacciones: [], moneda: 'COP', hideBalances: false, idioma: 'EN' }));
    expect(html).toContain('Monthly trend');
    expect(html).toContain('6 months');
    expect(html).toMatch(/Export \d{4} to Excel/);
    expect(html).not.toContain('Tendencia mensual');
    expect(abreviar(45000, 'EN')).toBe('45k');
    expect(abreviar(1_500_000, 'EN')).toBe('1.5M');
    expect(abreviar(1_500_000, 'ES')).toBe('1,5 M');
  });
  it('textos del balance traducidos en App', () => {
    // la pestaña Resumen salió de App.tsx a ResumenPanel.tsx
    const app = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'ResumenPanel.tsx'), 'utf8');
    expect(app).toContain("'Transaction history'");
    expect(app).toContain("'Spending progress'");
    expect(app).toContain("'current income'");
    expect(app).toContain('idioma={selectedLanguage}');
  });
});
