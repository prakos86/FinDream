import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { BarraLateral } from '../../src/components/BarraLateral';
import { FinDreamLogo } from '../../src/components/FinDreamLogo';
import { CapaAvisos } from '../../src/components/AvisoGlobal';
import { GastosRecurrentes } from '../../src/components/GastosRecurrentes';
import { pedirNuevoRecurrente, tomarPedidoRecurrente } from '../../src/pedidoRecurrente';

// Escritorio, fase 1 (JAR-29, ux-escritorio.md): todo va detrás de lg:/xl:; móvil y el marco 768–1023 no cambian.
const h = React.createElement;
const nada = () => {};
const barra = (extra: Record<string, unknown> = {}) => renderToStaticMarkup(h(BarraLateral, {
  idioma: 'ES', pestanaActiva: 'finance', onPestana: nada, onAgregar: nada, onNuevoRecurrente: nada,
  onMiCuenta: nada, etiquetaMiCuenta: 'Mi Cuenta', inicialUsuario: 'Q', ...extra,
} as any));
const fuente = (f: string) => fs.readFileSync(path.resolve(__dirname, '../../src', f), 'utf8');

describe('BarraLateral (escritorio)', () => {
  it('solo existe desde lg: 72 px en lg y 240 px en xl', () => {
    const html = barra();
    expect(html).toMatch(/class="hidden lg:flex[^"]*w-\[72px\] xl:w-60/);
  });

  it('tiene el «+» principal, la entrada de Recurrentes, las 4 pestañas y Mi Cuenta', () => {
    const html = barra();
    expect(html).toContain('aria-label="Agregar movimiento"');
    expect(html).toContain('aria-label="Agregar gasto o ingreso fijo"');
    for (const t of ['Inicio', 'Movimientos', 'Sueños', 'Finn']) expect(html).toContain('aria-label="' + t + '"');
    expect(html).toContain('data-testid="barra-mi-cuenta"');
    // El orden pedido: + principal, Recurrentes debajo, pestañas, Mi Cuenta al final
    const orden = ['barra-agregar', 'barra-recurrente', 'barra-tab-ruta', 'barra-tab-insights', 'barra-mi-cuenta'].map(s => html.indexOf(s));
    expect(orden.every(i => i >= 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
  });

  it('marca la pestaña activa y muestra las etiquetas solo en xl', () => {
    const html = barra({ pestanaActiva: 'cloud' });
    expect(html).toMatch(/id="barra-tab-cloud"[^>]*aria-current="page"/);
    expect(html).not.toMatch(/id="barra-tab-ruta"[^>]*aria-current/);
    expect(html).toContain('<span class="hidden xl:inline text-sm whitespace-nowrap font-black" lang="es">Sueños</span>');
  });

  it('la entrada de Recurrentes usa el icono de repetir (no un «+») y la etiqueta corta (UX PR #57, M2/B1)', () => {
    const html = barra();
    const i = html.indexOf('id="barra-recurrente"');
    const boton = html.slice(i, html.indexOf('</button>', i));
    expect(boton).toContain('lucide-repeat');
    expect(boton).not.toContain('lucide-plus');
    expect(boton).toContain('>Gasto o ingreso fijo</span>');
    expect(boton).toContain('aria-label="Agregar gasto o ingreso fijo"');
    expect(barra({ idioma: 'EN' })).toContain('>Fixed expense or income</span>');
  });

  it('en inglés usa las etiquetas en inglés', () => {
    const html = barra({ idioma: 'EN', etiquetaMiCuenta: 'My Account' });
    expect(html).toContain('aria-label="Add transaction"');
    expect(html).toContain('aria-label="Add fixed expense or income"');
    expect(html).toContain('aria-label="Activity"');
  });

  it('la sugerencia de extracto va debajo del «+», dentro de la barra (xl), y como marca en el «+» en lg (UX PR #57, M1)', () => {
    expect(barra()).not.toContain('barra-sugerencia');
    const html = barra({ sugerencia: { texto: '✨ ¡Prueba importar tu extracto bancario!', etiquetaCerrar: 'Cerrar sugerencia', onCerrar: nada } });
    expect(html).toContain('data-testid="barra-sugerencia"');
    expect(html).not.toContain('left-full');
    expect(html).toContain('data-testid="barra-sugerencia" class="hidden xl:block"');
    expect(html).toContain('data-testid="barra-sugerencia-marca"');
    // la tarjeta va después del «+» y antes de la entrada de Recurrentes
    expect(html.indexOf('data-testid="barra-sugerencia"')).toBeGreaterThan(html.indexOf('id="barra-agregar"'));
    expect(html.indexOf('data-testid="barra-sugerencia"')).toBeLessThan(html.indexOf('id="barra-recurrente"'));
    expect(html).toContain('aria-label="Cerrar sugerencia"');
  });

  it('el logo de la barra usa sus propios id (no rompe los degradados del logo de la cabecera)', () => {
    const html = barra();
    expect(html).toContain('id="fd-barra-gold-gradient"');
    expect(html).not.toContain('id="fd-gold-gradient"');
  });
});

describe('FinDreamLogo: id del SVG', () => {
  it('por defecto conserva los id de siempre (cabecera móvil sin cambios)', () => {
    const html = renderToStaticMarkup(h(FinDreamLogo, { size: 'sm', variant: 'icon-only', animated: false }));
    expect(html).toContain('id="fd-gold-gradient"');
    expect(html).toContain('url(#fd-soft-shadow)');
  });
  it('con idPrefijo cambia id y referencias juntos', () => {
    const html = renderToStaticMarkup(h(FinDreamLogo, { size: 'sm', variant: 'icon-only', animated: false, idPrefijo: 'x1' }));
    expect(html).toContain('id="x1-gold-gradient"');
    expect(html).toContain('url(#x1-soft-shadow)');
    expect(html).not.toMatch(/"fd-|#fd-/);
  });
});

describe('pedido de nuevo recurrente desde la barra', () => {
  it('queda pendiente hasta que Recurrentes lo toma, y se atiende una sola vez', () => {
    expect(tomarPedidoRecurrente()).toBeNull();
    pedirNuevoRecurrente('Ingreso');
    expect(tomarPedidoRecurrente()).toBe('Ingreso');
    expect(tomarPedidoRecurrente()).toBeNull();
  });
});

describe('solo clases lg:/xl: sobre lo que ya había (móvil idéntico)', () => {
  const app = fuente('App.tsx');
  it('el marco de teléfono conserva sus clases y se quita desde lg', () => {
    expect(app).toContain('w-full max-w-md h-[100dvh] md:min-h-0 md:h-[840px] md:max-h-[92vh] bg-[#f4f5f9] md:rounded-[40px] overflow-hidden shadow-2xl relative md:border md:border-slate-800/60 flex flex-col lg:max-w-none lg:h-[100dvh] lg:max-h-none lg:rounded-none lg:border-0 lg:shadow-none"');
  });
  it('barra inferior, «+» flotante y sugerencia flotante se ocultan desde lg', () => {
    expect(app).toMatch(/<nav id="bottom-nav-scroll"[^>]*px-1 overflow-hidden lg:hidden"/);
    expect(app).toContain('"absolute left-1/2 -translate-x-1/2 z-40 lg:hidden"');
    expect(app).toContain('"absolute left-1/2 -translate-x-1/2 z-50 lg:hidden"');
  });
  it('el área de contenido quita el margen inferior y centra un ancho máximo desde lg', () => {
    expect(app).toContain('pb-6 mb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] relative lg:mb-0"');
    expect(app).toContain('className="contents lg:block lg:max-w-6xl xl:max-w-7xl lg:mx-auto lg:w-full lg:px-8"');
    expect(app).toContain('id="ios-app-container" className="flex flex-col h-full bg-[#f4f5f9] text-gray-950 overflow-hidden relative lg:pl-[72px] xl:pl-60"');
  });
  it('avisos arriba a la derecha desde lg', () => {
    const html = renderToStaticMarkup(h(CapaAvisos, { aviso: null, onCerrarAviso: nada, etiquetaCerrar: 'Cerrar' }, h('span', null, 'x')));
    expect(html).toContain('absolute top-[calc(4.75rem+env(safe-area-inset-top,0px))] inset-x-0 z-[10000] flex flex-col items-center gap-2 px-12 pointer-events-none lg:inset-x-auto lg:right-6 lg:top-20 lg:w-96 lg:px-0 lg:items-end');
  });
  it('el «+» flotante de Recurrentes se oculta desde lg (lo reemplaza la barra)', () => {
    const html = renderToStaticMarkup(h(GastosRecurrentes, {
      gastosRecurrentes: [], onSave: nada, todosLosGastos: [], transacciones: [], selectedLanguage: 'ES', effectiveCountry: 'CO',
    } as any));
    expect(html).toMatch(/id="recurrentes-fab" class="[^"]*lg:hidden"/);
  });
  it('la sugerencia de la barra usa las mismas condiciones de pantalla que en móvil', () => {
    expect(app).toContain("sugerencia={showPluHint && activeTab !== 'insights' && (activeTab !== 'finance' || activeBalanceSubTab !== 'recurrentes') ? {");
  });
  it('Nuevo Movimiento, Modificar Movimiento y Editar Activo: diálogo centrado desde lg (UX PR #57, M3)', () => {
    for (const id of ['movement-popup-sheet', 'edit-movement-popup-sheet', 'edit-portafolio-popup-sheet']) {
      const i = app.indexOf('id="' + id + '"');
      expect(i, id).toBeGreaterThan(0);
      const cls = app.slice(i, app.indexOf('>', i));
      expect(cls, id).toContain('absolute bottom-0 inset-x-0');
      expect(cls, id).toContain('lg:inset-0 lg:m-auto lg:h-fit lg:w-[calc(100%-2rem)] lg:max-w-lg lg:rounded-[30px]');
    }
  });
  it('Sueños: dos columnas desde lg sin reordenar el DOM en móvil', () => {
    const d = fuente('components/DreamComplianceChart.tsx');
    expect(d).toContain('"space-y-5 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start"');
    const izq = d.indexOf('"contents lg:block lg:col-span-6 xl:col-span-5 space-y-5"');
    const der = d.indexOf('"contents lg:block lg:col-span-6 xl:col-span-7 space-y-5"');
    expect(izq).toBeGreaterThan(0);
    expect(der).toBeGreaterThan(izq);
    expect(d.indexOf('SUEÑOS SELECTOR RAIL')).toBeGreaterThan(izq);
    expect(d.indexOf('NUEVO SUEÑO SECTION')).toBeLessThan(der);
    expect(d.indexOf('CURVA DE CUMPLIMIENTO CHART')).toBeGreaterThan(der);
  });
});
