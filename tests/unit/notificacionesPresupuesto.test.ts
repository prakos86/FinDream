import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import {
  activarNotificaciones,
  clavePreferencia,
  construirNotificacion,
  debeNotificarSistema,
  guardarPreferencia,
  leerPreferencia,
  limpiarParametroAbrir,
  mostrarNotificacion,
  notificacionDePrueba,
  pideAbrirBalance,
  soporteNotificaciones,
  entornoDelNavegador,
  RUTA_ABRIR_BALANCE,
  type EntornoNotificaciones,
} from '../../src/notificacionesPresupuesto';
import { avanzarAlertas, type Presupuesto } from '../../src/presupuestos';
import { Presupuestos, PanelNotificaciones } from '../../src/components/Presupuestos';
import type { Transaccion } from '../../src/types';

const h = React.createElement;
const HOY = new Date(2026, 11, 3, 10, 0, 0);
const pre = (categoria: string | null, limite: number): Presupuesto => ({ id: `p-${categoria}`, moneda: 'COP', categoria, limite, creadoEn: '' });
const gasto = (monto: number, categoria = 'Alimentación', id = `g${monto}`): Transaccion =>
  ({ id, tipo: 'Gasto', monto, categoria, fecha: '2026-12-02', descripcion: id });

const entorno = (o: Partial<EntornoNotificaciones> = {}): EntornoNotificaciones => ({
  permiso: 'default',
  pedirPermiso: vi.fn(async () => 'granted' as const),
  tieneServiceWorker: true,
  registro: async () => null,
  esIOS: false,
  instalada: false,
  visibilidad: 'hidden',
  ...o,
});

describe('soporteNotificaciones', () => {
  it('escritorio / Android con la API: disponible', () => {
    expect(soporteNotificaciones(entorno())).toBe('disponible');
  });
  it('navegador sin Notification o sin service worker: no soportado', () => {
    expect(soporteNotificaciones(entorno({ permiso: null }))).toBe('no-soportado');
    expect(soporteNotificaciones(entorno({ tieneServiceWorker: false }))).toBe('no-soportado');
  });
  it('iPhone/iPad en Safari normal: pide instalar la app; ya instalada: disponible', () => {
    expect(soporteNotificaciones(entorno({ esIOS: true, instalada: false, permiso: null }))).toBe('ios-instalar');
    expect(soporteNotificaciones(entorno({ esIOS: true, instalada: true }))).toBe('disponible');
  });
  it('iOS instalado pero anterior a 16.4 (sin API): no soportado', () => {
    expect(soporteNotificaciones(entorno({ esIOS: true, instalada: true, permiso: null }))).toBe('no-soportado');
  });
  it('en Node (sin window/navigator) el entorno real es "no soportado" y no lanza', () => {
    const e = entornoDelNavegador();
    expect(e.permiso).toBeNull();
    expect(soporteNotificaciones(e)).toBe('no-soportado');
  });
});

describe('preferencia por usuario y dispositivo', () => {
  const almacen = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };
  it('empieza desactivada, se activa y se desactiva', () => {
    const a = almacen();
    expect(leerPreferencia(a, 'u1')).toBe(false);
    guardarPreferencia(a, 'u1', true);
    expect(leerPreferencia(a, 'u1')).toBe(true);
    guardarPreferencia(a, 'u1', false);
    expect(leerPreferencia(a, 'u1')).toBe(false);
    expect(a.m.size).toBe(0);
  });
  it('es independiente por usuario', () => {
    const a = almacen();
    guardarPreferencia(a, 'u1', true);
    expect(leerPreferencia(a, 'u2')).toBe(false);
    expect(clavePreferencia('u1')).not.toBe(clavePreferencia('u2'));
    expect(clavePreferencia(null)).toBe(clavePreferencia(undefined));
  });
  it('no lanza si el almacenamiento falla o no existe', () => {
    const roto = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(leerPreferencia(roto, 'u1')).toBe(false);
    expect(() => guardarPreferencia(roto, 'u1', true)).not.toThrow();
    expect(leerPreferencia(null, 'u1')).toBe(false);
    expect(() => guardarPreferencia(null, 'u1', true)).not.toThrow();
  });
});

describe('debeNotificarSistema', () => {
  it('solo si está activada, con permiso y la app no está a la vista', () => {
    expect(debeNotificarSistema(true, 'granted', 'hidden')).toBe(true);
    expect(debeNotificarSistema(true, 'granted', 'visible')).toBe(false); // ya sale el aviso interno
    expect(debeNotificarSistema(false, 'granted', 'hidden')).toBe(false);
    expect(debeNotificarSistema(true, 'default', 'hidden')).toBe(false);
    expect(debeNotificarSistema(true, 'denied', 'hidden')).toBe(false);
    expect(debeNotificarSistema(true, null, 'hidden')).toBe(false);
  });
});

describe('construirNotificacion', () => {
  const alerta80 = avanzarAlertas(true, [pre('Alimentación', 1_000_000)], [gasto(850_000)], 'COP', [], HOY).mostrar[0];
  const alerta100 = avanzarAlertas(true, [pre('Alimentación', 1_000_000)], [gasto(1_200_000)], 'COP', [], HOY).mostrar[0];

  it('usa el mismo texto que el aviso interno (80%)', () => {
    const n = construirNotificacion(alerta80, 'ES', { nombreCategoria: 'Alimentación' });
    expect(n.titulo).toBe('Presupuesto al 85%');
    expect(n.opciones.body).toMatch(/850\.000/);
    expect(n.opciones.body).toMatch(/Alimentación/);
    expect(n.opciones.lang).toBe('es');
  });
  it('excedido (100%) y en inglés', () => {
    const n = construirNotificacion(alerta100, 'EN');
    expect(n.titulo).toBe('Budget exceeded');
    expect(n.opciones.lang).toBe('en');
  });
  it('oculta los montos si los saldos están ocultos', () => {
    const n = construirNotificacion(alerta80, 'ES', { ocultar: true });
    expect(n.opciones.body).not.toMatch(/\d{3}\.\d{3}/);
    expect(n.opciones.body).toContain('******');
  });
  it('lleva a Balance y usa una etiqueta única por alerta (sin duplicados)', () => {
    const n = construirNotificacion(alerta80, 'ES');
    expect(n.opciones.data.url).toBe(RUTA_ABRIR_BALANCE);
    expect(n.opciones.tag).toBe(`findream-presupuesto-${alerta80.clave}`);
    expect(construirNotificacion(alerta100, 'ES').opciones.tag).not.toBe(n.opciones.tag);
  });
  it('la notificación de prueba tiene texto en ES y EN', () => {
    expect(notificacionDePrueba('ES').titulo).toMatch(/notificaciones/i);
    expect(notificacionDePrueba('EN').titulo).toMatch(/notifications/i);
  });
});

describe('una notificación por umbral y mes (con avanzarAlertas)', () => {
  it('cada umbral genera una sola notificación; repetir el cálculo no genera otra', () => {
    const lista = [pre('Alimentación', 1_000_000)];
    const base = avanzarAlertas(false, lista, [], 'COP', [], HOY);
    const t80 = [gasto(850_000)];
    const p1 = avanzarAlertas(true, lista, t80, 'COP', base.guardadas, HOY);
    expect(p1.mostrar.map(a => a.umbral)).toEqual([80]);
    const p1b = avanzarAlertas(true, lista, t80, 'COP', p1.guardadas, HOY);
    expect(p1b.mostrar).toEqual([]);
    const t100 = [...t80, gasto(200_000, 'Alimentación', 'g2')];
    const p2 = avanzarAlertas(true, lista, t100, 'COP', p1.guardadas, HOY);
    expect(p2.mostrar.map(a => a.umbral)).toEqual([100]);
    expect(avanzarAlertas(true, lista, t100, 'COP', p2.guardadas, HOY).mostrar).toEqual([]);
  });
  it('al mes siguiente vuelve a avisar', () => {
    const lista = [pre('Alimentación', 1_000_000)];
    const dic = avanzarAlertas(true, lista, [gasto(850_000)], 'COP', [], HOY);
    const enero = new Date(2027, 0, 10);
    const t = { ...gasto(900_000), fecha: '2027-01-05', id: 'ene' };
    const base = avanzarAlertas(false, lista, [], 'COP', dic.guardadas, enero);
    expect(avanzarAlertas(true, lista, [t], 'COP', base.guardadas, enero).mostrar.map(a => a.umbral)).toEqual([80]);
  });
});

describe('activarNotificaciones', () => {
  it('pide el permiso y queda activada si lo conceden', async () => {
    const e = entorno();
    const r = await activarNotificaciones(e);
    expect(e.pedirPermiso).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ activada: true, permiso: 'granted' });
  });
  it('si ya estaba concedido no vuelve a preguntar', async () => {
    const e = entorno({ permiso: 'granted' });
    expect((await activarNotificaciones(e)).activada).toBe(true);
    expect(e.pedirPermiso).not.toHaveBeenCalled();
  });
  it('si lo rechazan en el diálogo, no se activa', async () => {
    const e = entorno({ pedirPermiso: vi.fn(async () => 'denied' as const) });
    expect(await activarNotificaciones(e)).toEqual({ activada: false, permiso: 'denied', motivo: 'permiso-denegado' });
  });
  it('si cierran el diálogo sin decidir, queda pendiente', async () => {
    const e = entorno({ pedirPermiso: vi.fn(async () => 'default' as const) });
    expect((await activarNotificaciones(e)).motivo).toBe('permiso-pendiente');
  });
  it('si el permiso ya estaba bloqueado, no pregunta y lo explica', async () => {
    const e = entorno({ permiso: 'denied' });
    expect(await activarNotificaciones(e)).toEqual({ activada: false, permiso: 'denied', motivo: 'permiso-denegado' });
    expect(e.pedirPermiso).not.toHaveBeenCalled();
  });
  it('iOS sin instalar y navegador sin soporte: no pide permiso', async () => {
    const ios = entorno({ esIOS: true, permiso: null });
    expect((await activarNotificaciones(ios)).motivo).toBe('ios-instalar');
    const viejo = entorno({ permiso: null });
    expect((await activarNotificaciones(viejo)).motivo).toBe('no-soportado');
    expect(ios.pedirPermiso).not.toHaveBeenCalled();
    expect(viejo.pedirPermiso).not.toHaveBeenCalled();
  });
});

describe('mostrarNotificacion', () => {
  const datos = notificacionDePrueba('ES');
  it('usa registration.showNotification del service worker', async () => {
    const showNotification = vi.fn(async () => {});
    expect(await mostrarNotificacion({ registro: async () => ({ showNotification }) }, datos)).toBe(true);
    expect(showNotification).toHaveBeenCalledWith(datos.titulo, datos.opciones);
  });
  it('sin service worker o si falla devuelve false sin lanzar', async () => {
    expect(await mostrarNotificacion({ registro: async () => null }, datos)).toBe(false);
    expect(await mostrarNotificacion({ registro: async () => ({ showNotification: async () => { throw new Error('x'); } }) }, datos)).toBe(false);
    expect(await mostrarNotificacion({ registro: async () => { throw new Error('x'); } }, datos)).toBe(false);
  });
});

describe('deep link', () => {
  it('detecta y limpia ?abrir=balance', () => {
    expect(pideAbrirBalance('?abrir=balance')).toBe(true);
    expect(pideAbrirBalance('?x=1&abrir=balance')).toBe(true);
    expect(pideAbrirBalance('')).toBe(false);
    expect(pideAbrirBalance('?abrir=otra')).toBe(false);
    expect(limpiarParametroAbrir('?abrir=balance')).toBe('');
    expect(limpiarParametroAbrir('?x=1&abrir=balance')).toBe('?x=1');
  });
});

describe('service worker (public/sw.js)', () => {
  const sw = readFileSync(join(__dirname, '..', '..', 'public', 'sw.js'), 'utf8');
  it('maneja el toque de la notificación: cierra, enfoca la app abierta o abre /?abrir=balance', () => {
    expect(sw).toMatch(/addEventListener\('notificationclick'/);
    expect(sw).toMatch(/event\.notification\.close\(\)/);
    expect(sw).toMatch(/clients\.matchAll/);
    expect(sw).toMatch(/findream:abrir-balance/);
    expect(sw).toMatch(/openWindow/);
    expect(sw).toMatch(/\/\?abrir=balance/);
  });
  it('el mensaje al abrir coincide con el que escucha la app', async () => {
    const { MENSAJE_ABRIR_BALANCE } = await import('../../src/notificacionesPresupuesto');
    expect(sw).toContain(MENSAJE_ABRIR_BALANCE);
  });
  // Ejecuta sw.js con un `self` simulado y dispara el evento notificationclick.
  const tocar = async (clientes: any[], data: any) => {
    const handlers: Record<string, (ev: any) => void> = {};
    const openWindow = vi.fn(async () => ({}));
    const self = { addEventListener: (n: string, f: any) => { handlers[n] = f; }, clients: { matchAll: async () => clientes, openWindow, claim: async () => {} }, skipWaiting: () => {} };
    vm.runInNewContext(sw, { self, caches: {}, fetch: async () => ({}) });
    let promesa: Promise<unknown> = Promise.resolve();
    const close = vi.fn();
    handlers.notificationclick({ notification: { close, data }, waitUntil: (p: Promise<unknown>) => { promesa = p; } });
    await promesa;
    return { close, openWindow };
  };
  it('comportamiento: con la app abierta la enfoca y le pide ir a Balance', async () => {
    const postMessage = vi.fn();
    const cliente: any = { focus: vi.fn(async () => cliente), postMessage };
    const r = await tocar([cliente], { url: '/?abrir=balance' });
    expect(r.close).toHaveBeenCalled();
    expect(cliente.focus).toHaveBeenCalled();
    expect(postMessage).toHaveBeenCalledWith({ type: 'findream:abrir-balance' });
    expect(r.openWindow).not.toHaveBeenCalled();
  });
  it('comportamiento: con la app cerrada abre /?abrir=balance; ignora URLs externas', async () => {
    expect((await tocar([], { url: '/?abrir=balance' })).openWindow).toHaveBeenCalledWith('/?abrir=balance');
    expect((await tocar([], { url: 'https://evil.example' })).openWindow).toHaveBeenCalledWith('/?abrir=balance');
    expect((await tocar([], undefined)).openWindow).toHaveBeenCalledWith('/?abrir=balance');
  });
  it('el código del cliente no pide permiso al cargar (solo desde un clic)', () => {
    const app = readFileSync(join(__dirname, '..', '..', 'src', 'App.tsx'), 'utf8');
    expect(app).not.toMatch(/requestPermission/);
  });
});

describe('PanelNotificaciones (interfaz)', () => {
  const acciones = { onActivar: () => {}, onDesactivar: () => {}, onProbar: () => {} };
  const panel = (p: Partial<React.ComponentProps<typeof PanelNotificaciones>>) =>
    renderToStaticMarkup(h(PanelNotificaciones, { soporte: 'disponible', activa: false, mensaje: null, idioma: 'ES', ...acciones, ...p }));

  it('desactivadas: muestra "Activar notificaciones" y la explicación', () => {
    const html = panel({});
    expect(html).toContain('data-testid="notif-activar"');
    expect(html).toContain('Activar notificaciones');
    expect(html).toContain('data-activa="no"');
    expect(html).not.toContain('notif-probar');
  });
  it('activadas: muestra probar y desactivar', () => {
    const html = panel({ activa: true });
    expect(html).toContain('data-testid="notif-probar"');
    expect(html).toContain('data-testid="notif-desactivar"');
    expect(html).not.toContain('data-testid="notif-activar"');
    expect(html).toContain('Activadas en este dispositivo');
  });
  it('navegador sin soporte: botón deshabilitado y mensaje de que siguen los avisos internos', () => {
    const html = panel({ soporte: 'no-soportado' });
    expect(html).toMatch(/data-testid="notif-activar"[^>]*disabled/);
    expect(html).toContain('seguirás viendo los avisos dentro de la app');
  });
  it('iPhone sin instalar: explica cómo instalar; permiso bloqueado: explica cómo desbloquear', () => {
    expect(panel({ soporte: 'ios-instalar' })).toContain('pantalla de inicio');
    expect(panel({ mensaje: 'notifBloqueadas' })).toContain('bloqueadas');
  });
  it('en inglés', () => {
    expect(panel({ idioma: 'EN' })).toContain('Turn on notifications');
  });
  it('la tarjeta de presupuestos solo muestra el panel si se le pasa `notificaciones`', () => {
    const base = { presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [], moneda: 'COP' as const, categorias: ['Alimentación'], idioma: 'ES' as const, hideBalances: false, traducirCategoria: (c: string) => c, onGuardar: () => {}, onEliminar: () => {} };
    expect(renderToStaticMarkup(h(Presupuestos, base))).not.toContain('notificaciones-presupuesto');
    expect(renderToStaticMarkup(h(Presupuestos, { ...base, notificaciones: { soporte: 'disponible', activa: false, mensaje: null, ...acciones } }))).toContain('notificaciones-presupuesto');
  });
});
