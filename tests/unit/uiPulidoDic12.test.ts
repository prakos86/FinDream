import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import vm from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { debeIniciarDictado } from '../../src/formularioMovimiento';
import { cerrarSesionOrdenado } from '../../src/cerrarSesion';
import { diasAlCambiarFrecuencia, DIAS_INGRESO_DEFECTO, factorMensual } from '../../src/recurrentes';
import { mostrarTableroConPortada } from '../../src/navegacion';
import { camposAuthVacios } from '../../src/validacionesAuth';
import { EsqueletoSueno } from '../../src/components/EsqueletoSueno';
import { GastosRecurrentes } from '../../src/components/GastosRecurrentes';
import { DreamComplianceChart } from '../../src/components/DreamComplianceChart';
import { textosPortada } from '../../src/portadaTextos';
import type { GastoRecurrente } from '../../src/types';

const raiz = join(__dirname, '..', '..');
const leer = (...p: string[]) => readFileSync(join(raiz, ...p), 'utf8');
const h = React.createElement;

describe('UI pulido (12 dic): «+» con pulsación larga abre el formulario con voz', () => {
  it('el dictado arranca una sola vez cuando llega la señal', () => {
    expect(debeIniciarDictado(true, false, false)).toBe(true);
    expect(debeIniciarDictado(false, false, false)).toBe(false);
    expect(debeIniciarDictado(true, true, false)).toBe(false); // ya se inició en esta apertura
    expect(debeIniciarDictado(true, false, true)).toBe(false); // ya está escuchando
  });
  it('TransactionForm recibe y usa startWithVoice (antes se pasaba pero nadie lo leía)', () => {
    const f = leer('src', 'components', 'TransactionForm.tsx');
    expect(f).toContain('startWithVoice?: boolean');
    expect(f).toMatch(/startWithVoice = false/);
    expect(f).toContain('debeIniciarDictado(startWithVoice');
    expect(f).toMatch(/\[startWithVoice\]/);
  });
  it('la señal de voz se apaga al cerrar el formulario (no arranca solo la próxima vez)', () => {
    expect(leer('src', 'App.tsx')).toMatch(/if \(!isAddingOpen\) setStartVoiceOnAdd\(false\)/);
  });
});

describe('UI pulido: cerrar sesión sin destello del sueño', () => {
  it('primero cierra Mi Cuenta y pone la portada, después cierra Firebase y al final borra el perfil local', async () => {
    const orden: string[] = [];
    await cerrarSesionOrdenado({
      cerrarCuenta: () => orden.push('cuenta'),
      mostrarPortada: () => orden.push('portada'),
      cerrarSesionFirebase: async () => { orden.push('firebase'); },
      borrarPerfilLocal: () => orden.push('perfil'),
      avisar: () => orden.push('aviso'),
    });
    expect(orden).toEqual(['cuenta', 'portada', 'firebase', 'perfil', 'aviso']);
  });
  it('si Firebase falla igual termina de salir', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const orden: string[] = [];
    await cerrarSesionOrdenado({
      cerrarCuenta: () => orden.push('cuenta'),
      mostrarPortada: () => orden.push('portada'),
      cerrarSesionFirebase: async () => { throw new Error('red'); },
      borrarPerfilLocal: () => orden.push('perfil'),
      avisar: () => orden.push('aviso'),
    });
    expect(orden).toEqual(['cuenta', 'portada', 'perfil', 'aviso']);
  });
  it('Mi Cuenta usa ese orden', () => {
    const p = leer('src', 'components', 'ProfileModal.tsx');
    expect(p).toContain('cerrarSesionOrdenado({');
    expect(p).toContain('mostrarPortada: () => setShowSplash(true)');
  });
});

describe('UI pulido: tablero detrás de la portada', () => {
  it('con la portada visible no se pinta el tablero (ni lo lee el lector de pantalla)', () => {
    expect(mostrarTableroConPortada(true)).toBe(false);
    expect(mostrarTableroConPortada(false)).toBe(true);
    const app = leer('src', 'App.tsx');
    expect(app).toContain('mostrarTableroConPortada(showSplash) ? renderAppContent() : null');
    expect(app).toContain('aria-hidden={showSplash || undefined} inert={showSplash || undefined}');
  });
});

describe('UI pulido: recurrentes', () => {
  const sueldo: GastoRecurrente = {
    id: 's1', tipo: 'Ingreso', nombre: 'Sueldo', monto: 3_000_000, categoria: 'Ingresos',
    metodoPago: 'Transferencia Bancaria', frecuencia: 'Mensual', diasPago: [30], paisMoneda: 'COP',
    activo: true, autoRegistrar: true, notificacionActiva: false, avisoPrevio: false, fechaCreacion: '2026-01-01',
  };
  const props = { gastosRecurrentes: [sueldo], onSave: () => {}, todosLosGastos: [sueldo], transacciones: [], selectedLanguage: 'ES' as const, effectiveCountry: 'CO' as const };

  it('tiene su «+» flotante con menú (Gasto fijo / Ingreso fijo)', () => {
    const html = renderToStaticMarkup(h(GastosRecurrentes, props));
    expect(html).toContain('id="btn-recurrentes-plus"');
    expect(html).toContain('aria-label="Agregar gasto o ingreso fijo"');
    const en = renderToStaticMarkup(h(GastosRecurrentes, { ...props, selectedLanguage: 'EN' as const }));
    expect(en).toContain('aria-label="Add fixed expense or income"');
  });
  it('el monto no muestra «0»: usa un ejemplo con puntos de miles y el campo con formato', () => {
    const src = leer('src', 'components', 'GastosRecurrentes.tsx');
    expect(src).not.toContain('placeholder="0"');
    expect(src).toContain('ejemploMonto(effectiveCountry');
    expect(src).toContain('<InputMiles');
  });
  it('Quincenal → Mensual conserva el día elegido (antes 30 pasaba a 15)', () => {
    // Sin dato previo, de 15 y 30 se queda el 30 (fin de mes)
    expect(diasAlCambiarFrecuencia('Mensual', [15, 30])).toEqual([30]);
    // Con el día que tenía en Mensual antes de pasar a Quincenal
    expect(diasAlCambiarFrecuencia('Mensual', [15, 30], 5)).toEqual([5]);
    expect(diasAlCambiarFrecuencia('Mensual', [15, 30], 30)).toEqual([30]);
    // Si en Quincenal eligió otros días, no se usa un día viejo que ya no está
    expect(diasAlCambiarFrecuencia('Mensual', [10, 25], 5)).toEqual([10]);
    expect(diasAlCambiarFrecuencia('Mensual', [10, 25], 25)).toEqual([25]);
    // Un solo día se respeta tal cual
    expect(diasAlCambiarFrecuencia('Mensual', [20])).toEqual([20]);
    expect(diasAlCambiarFrecuencia('Mensual', [])).toEqual(DIAS_INGRESO_DEFECTO);
    expect(factorMensual('Mensual', diasAlCambiarFrecuencia('Mensual', [15, 30]))).toBe(1);
  });
  it('el formulario recuerda el día de Mensual al pasar por Quincenal', () => {
    const src = leer('src', 'components', 'GastosRecurrentes.tsx');
    expect(src).toContain('diasAlCambiarFrecuencia(freq, form.diasPago, diaMensualRef.current)');
  });
});

describe('UI pulido: sueño cargando', () => {
  it('el esqueleto es accesible y está en ES y EN', () => {
    const es = renderToStaticMarkup(h(EsqueletoSueno, { idioma: 'ES' }));
    expect(es).toContain('role="status"');
    expect(es).toContain('aria-busy="true"');
    expect(es).toContain('Cargando tu sueño');
    expect(renderToStaticMarkup(h(EsqueletoSueno, { idioma: 'EN' }))).toContain('Loading your dream');
  });
  const base: any = {
    suenos: [], activeSuenoId: '', realAhorroNeto: 0, totalActivos: 0, totalPasivos: 0, selectedCountry: 'CO',
    selectedLanguage: 'ES', onSelectSueno: () => {}, onAddSueno: () => {}, onUpdateSueno: () => {}, onDeleteSueno: () => {},
    transacciones: [],
  };
  it('mientras carga no aparece «Registrar tu Primer Sueño»; ya cargado y sin sueños, sí', () => {
    const cargando = renderToStaticMarkup(h(DreamComplianceChart, { ...base, cargando: true }));
    expect(cargando).toContain('id="sueno-cargando"');
    expect(cargando).not.toContain('Registrar tu Primer Sueño');
    const vacio = renderToStaticMarkup(h(DreamComplianceChart, { ...base, cargando: false }));
    expect(vacio).toContain('Registrar tu Primer Sueño');
    expect(vacio).not.toContain('sueno-cargando');
  });
  it('la pestaña recibe la señal de carga desde los datos de la nube (con tope de 10 s)', () => {
    const app = leer('src', 'App.tsx');
    expect(app).toContain('cargando={!datosCargados && isLocalMode !== true && !esperaDatosAgotada}');
    expect(app).toContain('setTimeout(() => setEsperaDatosAgotada(true), 10000)');
  });
});

describe('UI pulido: portada y registro', () => {
  const splash = leer('src', 'components', 'SplashIntro.tsx');
  it('el sello «Free · Colombia and Chile» va después de los beneficios y el logo se reduce en pantallas bajas (revisión UX ronda 2)', () => {
    expect(textosPortada('EN').sello).toBe('Free · Colombia and Chile');
    const iSello = splash.indexOf('id="portada-sello"');
    const iLista = splash.indexOf('tp.beneficios.map');
    expect(iSello).toBeGreaterThan(0);
    expect(iSello).toBeGreaterThan(iLista);
    expect(splash).toContain('[@media(max-height:740px)]:[zoom:0.72]');
  });
  it('el menú del «+» de Recurrentes va en una fila y la lista tiene margen inferior para el «+»', () => {
    const g = leer('src', 'components', 'GastosRecurrentes.tsx');
    expect(g).toContain('flex flex-row gap-2 mb-[5.75rem] p-1.5 rounded-full bg-white/95');
    expect(g).toContain('bg-slate-50 p-4 pb-28 space-y-6');
  });
  it('el ejemplo del teléfono vuelve a mencionar Chile y sigue siendo corto', () => {
    expect(splash).toContain("'Ej: +57 310… / +56 9…'");
    expect(splash).toContain("'e.g. +57 310… / +56 9…'");
    // la portada se desplaza desde arriba cuando no cabe (justify-center cortaba el contenido)
    expect(splash).toContain('<div className="my-auto w-full flex flex-col items-center">');
  });
  it('la contraseña deja sitio al ojo y los ejemplos son cortos', () => {
    const conOjo = splash.match(/py-2 pl-9 pr-12 text-xs/g) || [];
    expect(conOjo.length).toBe(2); // registro y login
    expect(splash).toContain("'Mínimo 6 caracteres' : 'At least 6 characters'");
    expect(splash).not.toContain('+56 9 1234 5678');
  });
  it('registro y login se abren vacíos: el correo de uno no pasa al otro', () => {
    expect(camposAuthVacios()).toEqual({ nombre: '', correo: '', celular: '', contrasena: '' });
    expect(splash).toMatch(/camposAuthVacios\(\);[\s\S]{0,200}setRegEmail\(v\.correo\)[\s\S]{0,400}\[authMode\]/);
  });
  it('los ejemplos de los formularios caben a 384 px (sueño y recurrente)', () => {
    const dc = leer('src', 'components', 'DreamComplianceChart.tsx');
    expect(dc).toContain("'Ej. Viaje a Cartagena'");
    expect(dc).toContain("'E.g. Trip to Cartagena'");
    expect(dc).not.toContain('Ej. Viaje a Cartagena, Mi primer carro, Maestría');
    expect(dc).toContain('placeholder={ejemploMonto(esChile ? 150000 : 300000');
    expect(leer('src', 'components', 'GastosRecurrentes.tsx')).toContain('placeholder:text-xs');
  });
  it('el título del encabezado puede pasar a dos líneas en vez de cortarse con «…»', () => {
    const app = leer('src', 'App.tsx');
    expect(app).toContain('<span className="min-w-0 break-words line-clamp-2">{activeTab ===');
  });
});

describe('UI pulido: service worker', () => {
  const sw = leer('public', 'sw.js');
  const correr = async (url: string, red: 'falla' | 'ok') => {
    const handlers: Record<string, (ev: any) => void> = {};
    const self = { location: { origin: 'https://fin-dream.vercel.app' }, addEventListener: (n: string, f: any) => { handlers[n] = f; }, skipWaiting: () => {}, clients: { claim: async () => {} } };
    const caches = { match: async () => undefined, open: async () => ({ put: async () => {}, addAll: async () => {} }), keys: async () => [] };
    const fetchSimulado = async () => { if (red === 'falla') throw new TypeError('Failed to fetch'); return new Response('ok', { status: 200 }); };
    vm.runInNewContext(sw, { self, caches, fetch: fetchSimulado, Response, URL, console });
    let respuesta: Promise<Response> | undefined;
    handlers.fetch({ request: { method: 'GET', url, mode: 'cors' }, respondWith: (p: Promise<Response>) => { respuesta = p; } });
    return respuesta;
  };
  it('una API de terceros (UF de mindicador.cl) no pasa por el service worker', async () => {
    expect(await correr('https://mindicador.cl/api/uf', 'falla')).toBeUndefined();
  });
  it('si falla la red y no hay copia, responde un Response válido (503) y no undefined', async () => {
    const p = await correr('https://fin-dream.vercel.app/assets/x.js', 'falla');
    expect(p).toBeDefined();
    const r = await p!;
    expect(r).toBeInstanceOf(Response);
    expect(r.status).toBe(503);
  });
  it('con red responde normal', async () => {
    const r = await (await correr('https://fin-dream.vercel.app/assets/x.js', 'ok'))!;
    expect(r.status).toBe(200);
  });
  it('sube la versión de la caché para que los dispositivos tomen el service worker nuevo', () => {
    expect(sw).toContain("findream-cache-v8");
  });
});

describe('QA PR #48: detalles de Sueños, Recurrentes y Balance', () => {
  it('Sueños deja espacio inferior para que el «+» no tape el contenido', () => {
    expect(leer('src', 'components', 'SuenosPanel.tsx')).toContain('pb-[calc(7rem+env(safe-area-inset-bottom,0px))]');
  });
  it('el medio de pago del recurrente ocupa todo el ancho (no se corta «Tarjeta de Crédito»)', () => {
    const g = leer('src', 'components', 'GastosRecurrentes.tsx');
    expect(g).toContain('<div className="grid gap-4 grid-cols-1">');
  });
  it('el ojo de Balance tiene etiqueta en inglés cuando el idioma es EN', () => {
    const r = leer('src', 'components', 'ResumenPanel.tsx');
    expect(r).toContain('"Hide balance"');
    expect(r).toContain('"Show balance"');
    expect((r.match(/aria-label=\{hideBalances/g) || []).length).toBe(3);
  });
  it('el nombre del sueño no se parte en dos líneas si cabe', () => {
    const dc = leer('src', 'components', 'DreamComplianceChart.tsx');
    // nombres cortos en una línea; los largos se ajustan hasta dos líneas sin empujar el costo fuera de la tarjeta
    expect(dc).toContain('font-extrabold text-sm min-w-0 line-clamp-2 break-words');
    expect(dc).toContain('min-w-[min-content] [flex:1_1_min-content] max-w-full');
    expect(dc).toContain('data-apilado=');
    expect(dc).toContain("aria-label={selectedLanguage === 'ES' ? 'Eliminar sueño' : 'Delete dream'}");
    expect(dc).toContain('flex items-center gap-1.5 text-xs font-black shrink-0');
  });
  it('«ANALYSIS OF:» va en mayúsculas como «ANÁLISIS DE:»', () => {
    expect(leer('src', 'components', 'DreamSavingsInsights.tsx')).toContain('ANALYSIS OF:');
  });
});
