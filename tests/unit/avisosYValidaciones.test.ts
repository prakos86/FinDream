import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { errorActivoPortafolio, errorMontoMovimiento } from '../../src/validaciones';
import { MarkdownSeguro, bloquesMarkdown } from '../../src/components/MarkdownSeguro';
import { agregarToastsPresupuesto, MAX_TOASTS_PRESUPUESTO, PanelNotificaciones, SEGUNDOS_TOAST_PRESUPUESTO } from '../../src/components/Presupuestos';

const h = React.createElement;
const src = (...p: string[]) => readFileSync(join(__dirname, '..', '..', 'src', ...p), 'utf8');

describe('validaciones con mensaje (QA M2)', () => {
  it('monto del movimiento: vacío, 0, negativo y texto', () => {
    expect(errorMontoMovimiento('', 'ES')).toBe('Escribe el monto del movimiento.');
    expect(errorMontoMovimiento('0', 'ES')).toBe('El monto debe ser mayor que 0.');
    expect(errorMontoMovimiento('-5', 'ES')).toBe('El monto debe ser mayor que 0.');
    expect(errorMontoMovimiento('abc', 'ES')).toBe('El monto no es un número válido.');
    expect(errorMontoMovimiento('45000', 'ES')).toBeNull();
    expect(errorMontoMovimiento('', 'EN')).toBe('Enter the amount.');
  });
  it('activo del portafolio: dice qué falta y valida el valor con miles', () => {
    expect(errorActivoPortafolio({ nombre: '', valor: '', plataforma: '' }, 'ES')).toBe('Completa: nombre, valor, plataforma.');
    expect(errorActivoPortafolio({ nombre: 'CDT', valor: '0', plataforma: 'Banco' }, 'ES')).toMatch(/mayor que 0/);
    expect(errorActivoPortafolio({ nombre: 'CDT', valor: '1.500.000', plataforma: 'Banco' }, 'ES')).toBeNull();
  });
  it('los formularios usan noValidate para mostrar el mensaje propio', () => {
    expect(src('components', 'TransactionForm.tsx')).toMatch(/onSubmit=\{handleGuardarMovimiento\} noValidate/);
    expect(src('components', 'PortafolioPanel.tsx')).toMatch(/onSubmit=\{handleAddPortafolio\} noValidate/);
  });
});

describe('Markdown seguro de Finn (QA M4)', () => {
  const html = (t: string) => renderToStaticMarkup(h(MarkdownSeguro, { texto: t }));
  it('títulos, listas y negritas sin marcas crudas', () => {
    const out = html('### Plan de ahorro\n* **Arriendo**: $900.000\n* Mercado\n\n1. Uno\n2. Dos');
    expect(out).not.toContain('###');
    expect(out).not.toMatch(/\*\s/);
    expect(out).toContain('role="heading"');
    expect(out).toContain('<strong');
    expect(out).toContain('<ul');
    expect(out).toContain('<ol');
  });
  it('tablas con barras', () => {
    const out = html('| Mes | Ahorro |\n|---|---:|\n| Enero | $100.000 |\n| Febrero | $120.000 |');
    expect(out).toContain('<table');
    expect(out).toContain('<th');
    expect(out).toContain('Febrero');
    expect(bloquesMarkdown('| a | b |\n|--|--|\n| 1 | 2 |')[0]).toMatchObject({ tipo: 'tabla', filas: [['1', '2']] });
  });
  it('no inyecta HTML ni enlaces inseguros', () => {
    const out = html('<img src=x onerror=alert(1)> [clic](javascript:alert(1)) [ok](https://findream.app)');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
    expect(out).not.toContain('javascript:');
    expect(out).toContain('href="https://findream.app"');
    expect(out).toContain('rel="noopener noreferrer"');
  });
  it('ChatPanel usa MarkdownSeguro', () => {
    expect(src('components', 'ChatPanel.tsx')).toContain('<MarkdownSeguro');
  });
});

describe('avisos de presupuesto (QA M6)', () => {
  const t = (id: string, clave: string) => ({ id, clave });
  it('no duplica la misma alerta y deja solo las más recientes', () => {
    const r = agregarToastsPresupuesto([t('a@1', 'a'), t('b@1', 'b')], [t('a@2', 'a'), t('c@2', 'c')]);
    expect(r.map(x => x.id)).toEqual(['a@2', 'c@2'].slice(-MAX_TOASTS_PRESUPUESTO));
    expect(r.length).toBeLessThanOrEqual(MAX_TOASTS_PRESUPUESTO);
  });
  it('se cierran solos en pocos segundos', () => {
    expect(SEGUNDOS_TOAST_PRESUPUESTO).toBeLessThanOrEqual(8);
  });
  it('App cierra los avisos con su propio temporizador y lee las alertas ya mostradas antes de evaluar', () => {
    const app = src('App.tsx');
    expect(app).toContain('timersToastsRef');
    const sync = app.indexOf('useEffect(() => { alertasPresupuestoRef.current = alertasPresupuesto; }, [alertasPresupuesto]);');
    const efectoAlertas = app.indexOf('const paso = avanzarAlertas(');
    expect(sync).toBeGreaterThan(0);
    expect(sync).toBeLessThan(efectoAlertas);
  });
  it('la capa de avisos deja libres las esquinas de la cabecera', () => {
    expect(src('components', 'AvisoGlobal.tsx')).toContain('px-12 pointer-events-none');
  });
});

describe('"Enviar prueba" con feedback (QA M5)', () => {
  const props = { soporte: 'disponible' as const, activa: true, onActivar: () => {}, onDesactivar: () => {}, onProbar: () => {}, idioma: 'ES' as const };
  it('muestra la confirmación en verde', () => {
    const out = renderToStaticMarkup(h(PanelNotificaciones, { ...props, mensaje: 'notifPruebaEnviada' }));
    expect(out).toContain('Prueba enviada');
    expect(out).toContain('data-ok="si"');
    expect(out).toContain('text-emerald-700');
  });
  it('los errores siguen en ámbar', () => {
    const out = renderToStaticMarkup(h(PanelNotificaciones, { ...props, mensaje: 'notifError' }));
    expect(out).toContain('data-ok="no"');
  });
  it('el hook avisa al enviar y al desactivar', () => {
    const hook = src('hooks', 'useNotificacionesPresupuesto.ts');
    expect(hook).toContain("setMensaje(ok ? 'notifPruebaEnviada' : 'notifError')");
    expect(hook).toContain("setMensaje('notifDesactivadas')");
  });
});

describe('sin falso "Modo Local" al recargar (QA M1)', () => {
  it('espera a que Firebase restaure la sesión antes de decidir', () => {
    const hook = src('hooks', 'useFirestore.ts');
    expect(hook).toContain('auth.authStateReady()');
    expect(hook).not.toContain('syncWithFirestore(auth.currentUser || null)');
  });
});
