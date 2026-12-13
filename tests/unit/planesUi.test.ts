import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { BannerPlan, PlanesPantalla, TarjetaPlan } from '../../src/components/PlanesUi';
import { CodigoCanje } from '../../src/components/CodigoCanje';
import { estadoDelPlan } from '../../src/planes';
import { textosPlanes } from '../../src/planesTextos';
import {
  ErrorCupoDiario,
  MENSAJE_CUPO_DIARIO_EN,
  MENSAJE_CUPO_DIARIO_ES,
  esErrorCupoDiario,
  esRespuestaCupoDiario,
  mensajeCupoDiario,
} from '../../src/cupoDiarioIA';
import { interpretarRespuestaChat } from '../../src/chatErrores';

const h = React.createElement;
const ahora = new Date('2026-12-13T12:00:00Z');
const prueba = (hasta: string, solo = false) => estadoDelPlan({ plan: 'prueba', planHasta: hasta }, ahora, solo);
const canjear = async () => ({ ok: false as const, error: 'NO_DISPONIBLE' as const });

describe('pantalla de planes', () => {
  const html = (pais: 'CO' | 'CL', idioma: 'ES' | 'EN' = 'ES') =>
    renderToStaticMarkup(h(PlanesPantalla, {
      abierto: true, onCerrar: () => {}, pais, idioma, estado: prueba('2027-01-13T12:00:00Z'), provisional: false,
      codigoCanjeado: null, onCanjear: canjear,
    }));

  it('Colombia: precios de lista, equivalente por mes y ahorro (−16 % y −30 %)', () => {
    const s = html('CO');
    for (const txt of ['COP 11.900', 'COP 29.900', 'COP 99.900', '≈ COP 9.967 al mes', '≈ COP 8.325 al mes', 'COP 11.900 al mes', 'Ahorras 16 %', 'Ahorras 30 %', 'COP 5.800', 'COP 42.900']) {
      expect(s, txt).toContain(txt);
    }
    expect(s).not.toContain('CLP');
  });

  it('Chile: precios de lista, equivalente por mes y ahorro (−14 % y −28 %)', () => {
    const s = html('CL');
    for (const txt of ['CLP 3.490', 'CLP 8.990', 'CLP 29.990', '≈ CLP 2.997 al mes', '≈ CLP 2.499 al mes', 'Ahorras 14 %', 'Ahorras 28 %', 'CLP 1.480', 'CLP 11.890']) {
      expect(s, txt).toContain(txt);
    }
    expect(s).not.toContain('COP');
  });

  it('en inglés usa los mismos montos con textos en inglés y tiene el campo de código', () => {
    const s = html('CO', 'EN');
    expect(s).toContain('FinDream plans');
    expect(s).toContain('Save 16%');
    expect(s).toContain('Have a code?');
    expect(s).toContain('Pay');
  });

  it('tres planes, un botón «Pagar» por plan y el campo «¿Tienes un código?»', () => {
    const s = html('CO');
    expect(s.match(/data-plan="/g)).toHaveLength(3);
    expect(s.match(/>Pagar</g)).toHaveLength(3);
    expect(s).toContain('¿Tienes un código?');
    expect(s).toContain('Prueba');
    expect(s).toContain('Te quedan 31 días');
  });

  it('cerrada no pinta nada', () => {
    expect(renderToStaticMarkup(h(PlanesPantalla, {
      abierto: false, onCerrar: () => {}, pais: 'CO', idioma: 'ES', estado: prueba('2027-01-13T12:00:00Z'), provisional: false, codigoCanjeado: null, onCanjear: canjear,
    }))).toBe('');
  });

  it('la nota de solo lectura solo aparece con el interruptor encendido', () => {
    const base = { abierto: true, onCerrar: () => {}, pais: 'CO' as const, idioma: 'ES' as const, provisional: false, codigoCanjeado: null, onCanjear: canjear };
    const t = textosPlanes('ES').notaSoloLectura;
    expect(renderToStaticMarkup(h(PlanesPantalla, { ...base, estado: prueba('2027-01-13T12:00:00Z', false) }))).not.toContain(t);
    expect(renderToStaticMarkup(h(PlanesPantalla, { ...base, estado: prueba('2027-01-13T12:00:00Z', true) }))).toContain(t);
  });
});

describe('Mi plan y código', () => {
  it('Mi Cuenta muestra la cuenta regresiva, «Ver planes» y el campo del código', () => {
    const s = renderToStaticMarkup(h(TarjetaPlan, {
      idioma: 'ES', estado: prueba('2027-01-13T12:00:00Z'), provisional: false, codigoCanjeado: null, onCanjear: canjear, onVerPlanes: () => {},
    }));
    expect(s).toContain('Mi plan');
    expect(s).toContain('Te quedan 31 días');
    expect(s).toContain('Termina el 13 ene 2027');
    expect(s).toContain('Ver planes');
    expect(s).toContain('¿Tienes un código?');
    expect(s).toContain('Canjear');
  });

  it('plan vencido: «Tu plan terminó»; con código canjeado se muestra cuál', () => {
    const s = renderToStaticMarkup(h(TarjetaPlan, {
      idioma: 'ES', estado: prueba('2026-12-01T12:00:00Z'), provisional: false, codigoCanjeado: 'FAMILIA3', onCanjear: canjear, onVerPlanes: () => {},
    }));
    expect(s).toContain('Tu plan terminó');
    expect(s).toContain('Código canjeado: FAMILIA3');
    expect(s).not.toContain('placeholder=');
  });

  it('sin plan leído todavía: «Revisando tu plan…»; con fecha aproximada lo avisa', () => {
    const vacio = estadoDelPlan(null, ahora);
    expect(renderToStaticMarkup(h(CodigoCanje, { idioma: 'EN', idBase: 'x', codigoCanjeado: null, onCanjear: canjear }))).toContain('Have a code?');
    const s = renderToStaticMarkup(h(TarjetaPlan, { idioma: 'ES', estado: vacio, provisional: false, codigoCanjeado: null, onCanjear: canjear, onVerPlanes: () => {} }));
    expect(s).toContain('Revisando tu plan…');
    const aprox = renderToStaticMarkup(h(TarjetaPlan, { idioma: 'ES', estado: prueba('2027-01-13T12:00:00Z'), provisional: true, codigoCanjeado: null, onCanjear: canjear, onVerPlanes: () => {} }));
    expect(aprox).toContain('Fecha aproximada');
  });
});

describe('banner de plan', () => {
  const banner = (estado: ReturnType<typeof prueba>, idioma: 'ES' | 'EN' = 'ES') =>
    renderToStaticMarkup(h(BannerPlan, { idioma, estado, onVerPlanes: () => {} }));

  it('plan vencido con solo lectura encendido: banner fijo con «Ver planes»', () => {
    const s = banner(prueba('2026-12-01T12:00:00Z', true));
    expect(s).toContain('Tu plan terminó');
    expect(s).toContain('no agregar ni editar movimientos, recurrentes o sueños');
    expect(s).toContain('Ver planes');
    expect(s).toContain('role="alert"');
    expect(banner(prueba('2026-12-01T12:00:00Z', true), 'EN')).toContain('See plans');
  });

  it('plan vencido con el interruptor APAGADO: no hay banner ni bloqueo', () => {
    expect(banner(prueba('2026-12-01T12:00:00Z', false))).toBe('');
    expect(prueba('2026-12-01T12:00:00Z', false).bloqueaEscritura).toBe(false);
  });

  it('últimos 7 días: aviso suave; antes, nada', () => {
    expect(banner(prueba('2026-12-18T12:00:00Z'))).toContain('Tu prueba termina en 5 días');
    expect(banner(prueba('2027-01-13T12:00:00Z'))).toBe('');
  });
});

describe('cupo diario de IA en la app', () => {
  it('mensajes ES/EN', () => {
    expect(MENSAJE_CUPO_DIARIO_ES).toBe('Llegaste al límite de Finn por hoy, vuelve mañana.');
    expect(mensajeCupoDiario('EN')).toBe(MENSAJE_CUPO_DIARIO_EN);
    expect(mensajeCupoDiario('ES')).toBe(MENSAJE_CUPO_DIARIO_ES);
  });

  it('reconoce el 429 cupo_diario sin consumir el cuerpo y no confunde otros 429', async () => {
    const diario = new Response(JSON.stringify({ code: 'cupo_diario' }), { status: 429, headers: { 'content-type': 'application/json' } });
    expect(await esRespuestaCupoDiario(diario)).toBe(true);
    expect((await diario.json()).code).toBe('cupo_diario');
    const gemini = new Response(JSON.stringify({ code: 'cupo_agotado' }), { status: 429, headers: { 'content-type': 'application/json' } });
    expect(await esRespuestaCupoDiario(gemini)).toBe(false);
    expect(await esRespuestaCupoDiario(new Response('x', { status: 500 }))).toBe(false);
    expect(await esRespuestaCupoDiario(new Response('no json', { status: 429 }))).toBe(false);
  });

  it('ErrorCupoDiario lleva el mensaje en el idioma', () => {
    const e = new ErrorCupoDiario('EN');
    expect(esErrorCupoDiario(e)).toBe(true);
    expect(e.message).toBe(MENSAJE_CUPO_DIARIO_EN);
    expect(esErrorCupoDiario(new Error('x'))).toBe(false);
  });

  it('el chat de Finn muestra el aviso en el idioma de la app', async () => {
    const mk = () => new Response(JSON.stringify({ code: 'cupo_diario', error: 'x' }), { status: 429, headers: { 'content-type': 'application/json' } });
    expect(await interpretarRespuestaChat(mk(), 'ES')).toEqual({ ok: false, message: MENSAJE_CUPO_DIARIO_ES });
    expect(await interpretarRespuestaChat(mk(), 'EN')).toEqual({ ok: false, message: MENSAJE_CUPO_DIARIO_EN });
  });
});

describe('código fuente', () => {
  const raiz = join(__dirname, '../..');
  const leer = (p: string) => readFileSync(join(raiz, p), 'utf8');

  it('el cliente nunca escribe plan, planHasta ni codigoCanjeado', () => {
    const archivos = [
      ...readdirSync(join(raiz, 'src')).filter(f => /\.tsx?$/.test(f)).map(f => 'src/' + f),
      ...readdirSync(join(raiz, 'src/hooks')).map(f => 'src/hooks/' + f),
      ...readdirSync(join(raiz, 'src/components')).map(f => 'src/components/' + f),
    ];
    const escritura = /(setDoc|updateDoc)\([^)]*\{[^}]*\b(plan|planHasta|codigoCanjeado)\s*[:,}]/;
    for (const f of archivos) expect(escritura.test(leer(f)), f).toBe(false);
  });

  it('App bloquea agregar y editar con la guarda de plan en los tres puntos de guardado y en el registro automático', () => {
    const app = leer('src/App.tsx');
    for (const fn of ['saveSuenosList', 'saveGastosRecurrentes', 'saveTransacciones']) {
      const i = app.indexOf(`const ${fn} = `);
      expect(i, fn).toBeGreaterThan(0);
      expect(app.slice(i, i + 200), fn).toContain('if (!puedeEditarDatos()) return;');
    }
    expect(app).toContain('plan.estado.bloqueaEscritura) return;');
    expect(app).toContain('<BannerPlan');
    expect(app).toContain('seccionPlan=');
  });

  it('el copy nuevo no usa «gratis»', () => {
    for (const f of ['src/planesTextos.ts', 'src/cupoDiarioIA.ts', 'src/components/PlanesUi.tsx', 'src/components/CodigoCanje.tsx']) {
      expect(leer(f).toLowerCase(), f).not.toContain('gratis');
    }
    expect(leer('src/planesTextos.ts')).not.toMatch(/\bfree\b/i);
  });

  it('el asistente se llama Finn en los textos nuevos', () => {
    expect(leer('src/cupoDiarioIA.ts')).toContain('Finn');
    expect(leer('src/cupoDiarioIA.ts')).not.toContain('Prako');
  });
});
