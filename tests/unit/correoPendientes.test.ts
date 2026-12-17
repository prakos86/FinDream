// Bandeja «Por confirmar»: modelo y utilidades. Datos sintéticos.
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  pendienteDesdeDoc,
  pendienteDesdeMovimiento,
  ordenarPendientes,
  confirmacionInicial,
  confirmacionValida,
  transaccionDesdePendiente,
  marcasConDuplicado,
  cargaCorreoActiva,
  type PendienteCorreo,
} from '../../src/correoPendientes';
import { leerCorreoBancario } from '../../src/correoBancos';
import { BandejaPorConfirmar, SeccionCargaCorreo, textosCargaCorreo, type EstadoCargaCorreo } from '../../src/components/CargaCorreo';
import type { Transaccion } from '../../src/types';

const estado = (extra: Partial<EstadoCargaCorreo> = {}): EstadoCargaCorreo => ({
  activa: false,
  cargandoAjustes: false,
  cambiarActiva: async () => true,
  pendientes: [],
  cargandoPendientes: false,
  errorPendientes: false,
  recargar: async () => {},
  quitar: async () => {},
  ...extra,
});

const compra = pendienteDesdeDoc('a1', {
  reconocido: true, pais: 'CO', recibidoEn: '2026-03-05T19:20:00Z', banco: 'Bancolombia', tipo: 'Gasto', subtipo: 'compra',
  monto: 12340, moneda: 'COP', descripcion: 'TIENDA EJEMPLO', fecha: '2026-03-05', marcas: [],
})!;
const pagoTarjeta = pendienteDesdeDoc('a2', {
  reconocido: true, pais: 'CO', recibidoEn: '2026-03-06T10:00:00Z', banco: 'BBVA', tipo: 'Gasto', subtipo: 'pago_tarjeta',
  monto: 150000, moneda: 'COP', descripcion: 'Pago tarjeta de crédito', fecha: '2026-03-06', marcas: ['pago_tarjeta'],
})!;
const noReconocido = pendienteDesdeDoc('a3', {
  reconocido: false, pais: 'CO', recibidoEn: '2026-03-07T10:00:00Z', remitenteDominio: 'banco-ejemplo.com', marcas: [],
})!;

describe('modelo de pendientes', () => {
  it('lee un documento válido', () => {
    expect(compra).toMatchObject({ id: 'a1', reconocido: true, monto: 12340, descripcion: 'TIENDA EJEMPLO' });
  });
  it('un documento sin monto o tipo queda como no reconocido', () => {
    expect(noReconocido.reconocido).toBe(false);
    expect(pendienteDesdeDoc('x', { reconocido: true, pais: 'CO' })!.reconocido).toBe(false);
    expect(pendienteDesdeDoc('x', { pais: 'XX' })).toBeNull();
  });
  it('descarta marcas desconocidas', () => {
    expect(pendienteDesdeDoc('x', { pais: 'CL', marcas: ['pago_tarjeta', 'otra'] })!.marcas).toEqual(['pago_tarjeta']);
  });
  it('crea el pendiente desde lo que leyó el parser', () => {
    const r = leerCorreoBancario({
      remitente: 'Bancolombia <alertasynotificaciones@an.notificacionesbancolombia.com>',
      cuerpo: 'Bancolombia: Compraste COP12,340.00 en TIENDA EJEMPLO con tu T.Cred *1234, el 05/03/26 a las 14:20.',
    });
    if (r.estado !== 'reconocido') throw new Error('no reconocido');
    const p = pendienteDesdeMovimiento(r.movimiento, '2026-03-05T19:20:00Z', 'an.notificacionesbancolombia.com');
    expect(p).toMatchObject({ reconocido: true, pais: 'CO', monto: 12340, plantilla: 'bancolombia_compra', ultimos4: '1234' });
  });
  it('ordena del más reciente al más antiguo', () => {
    expect(ordenarPendientes([compra, noReconocido, pagoTarjeta]).map(p => p.id)).toEqual(['a3', 'a2', 'a1']);
  });
  it('la activación está apagada si no hay ajustes', () => {
    expect(cargaCorreoActiva(undefined)).toBe(false);
    expect(cargaCorreoActiva({})).toBe(false);
    expect(cargaCorreoActiva({ activa: 'true' })).toBe(false);
    expect(cargaCorreoActiva({ activa: true })).toBe(true);
  });
});

describe('confirmar un pendiente', () => {
  it('propone los datos leídos y una categoría', () => {
    const c = confirmacionInicial(compra);
    expect(c).toMatchObject({ tipo: 'Gasto', monto: 12340, fecha: '2026-03-05', descripcion: 'TIENDA EJEMPLO' });
    expect(typeof c.categoria).toBe('string');
  });
  it('si el monto está en otra moneda, pide el monto en la moneda del país', () => {
    const usd = pendienteDesdeDoc('u', {
      reconocido: true, pais: 'CL', recibidoEn: '2026-03-27T10:00:00Z', tipo: 'Gasto', subtipo: 'pago_tarjeta',
      monto: 25.5, moneda: 'USD', descripcion: 'Pago tarjeta de crédito en dólares', fecha: '2026-03-27',
      marcas: ['pago_tarjeta', 'monto_en_otra_moneda'],
    })!;
    expect(confirmacionInicial(usd).monto).toBe(0);
  });
  it('valida monto, fecha y descripción', () => {
    expect(confirmacionValida(confirmacionInicial(compra))).toBe(true);
    expect(confirmacionValida({ tipo: 'Gasto', monto: 0, fecha: '2026-03-05', descripcion: 'x' })).toBe(false);
    expect(confirmacionValida({ tipo: 'Gasto', monto: 10, fecha: '05/03/2026', descripcion: 'x' })).toBe(false);
    expect(confirmacionValida({ tipo: 'Gasto', monto: 10, fecha: '2026-03-05', descripcion: '  ' })).toBe(false);
  });
  it('crea el movimiento con la moneda del país', () => {
    const t = transaccionDesdePendiente(pagoTarjeta, { ...confirmacionInicial(pagoTarjeta), descripcion: ' Pago TC ' });
    expect(t).toMatchObject({ id: 'correo-a2', tipo: 'Gasto', monto: 150000, descripcion: 'Pago TC', paisMoneda: 'COP', formaPago: 'Tarjeta de Crédito' });
  });
  it('marca posibles duplicados', () => {
    const existentes: Transaccion[] = [{ id: 'e1', tipo: 'Gasto', monto: 12340, fecha: '2026-03-05', descripcion: 'TIENDA EJEMPLO', paisMoneda: 'COP' }];
    expect(marcasConDuplicado(compra, existentes)).toContain('posible_duplicado');
    expect(marcasConDuplicado(compra, [])).toEqual([]);
  });
});

describe('interfaz', () => {
  it('el interruptor muestra «Beta», la nota y arranca apagado', () => {
    const html = renderToStaticMarkup(React.createElement(SeccionCargaCorreo, { idioma: 'ES', conSesion: true, estado: estado(), onAbrirBandeja: () => {} }));
    expect(html).toContain('Beta');
    expect(html).toContain('cada movimiento se confirma antes de guardarse');
    expect(html).toContain('aria-checked="false"');
    expect(html).not.toContain('abrir-por-confirmar');
  });
  it('encendido muestra el acceso a «Por confirmar»', () => {
    const html = renderToStaticMarkup(React.createElement(SeccionCargaCorreo, { idioma: 'ES', conSesion: true, estado: estado({ activa: true, pendientes: [compra] }), onAbrirBandeja: () => {} }));
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('abrir-por-confirmar');
  });
  it('sin sesión el interruptor está deshabilitado', () => {
    const html = renderToStaticMarkup(React.createElement(SeccionCargaCorreo, { idioma: 'EN', conSesion: false, estado: estado({ activa: true }), onAbrirBandeja: () => {} }));
    expect(html).toContain('disabled');
    expect(html).toContain('Sign in to use this feature.');
  });
  it('la bandeja cerrada no dibuja nada', () => {
    const html = renderToStaticMarkup(React.createElement(BandejaPorConfirmar, {
      abierta: false, onCerrar: () => {}, idioma: 'ES', pais: 'CO', estado: estado({ activa: true }), transacciones: [], categorias: [], onGuardarTransacciones: () => true,
    }));
    expect(html).toBe('');
  });
  it('textos en español e inglés', () => {
    expect(textosCargaCorreo('ES').bandeja).toBe('Por confirmar');
    expect(textosCargaCorreo('EN').bandeja).toBe('To confirm');
    expect(textosCargaCorreo('ES').noReconocido).toBe('No reconocido');
  });
});

describe('bandeja abierta', () => {
  const abrir = (pendientes: PendienteCorreo[], idioma: 'ES' | 'EN' = 'ES', transacciones: Transaccion[] = []) =>
    renderToStaticMarkup(React.createElement(BandejaPorConfirmar, {
      abierta: true, onCerrar: () => {}, idioma, pais: 'CO', estado: estado({ activa: true, pendientes }), transacciones,
      categorias: ['Compras', 'Otros'], onGuardarTransacciones: () => true,
    }));
  it('vacía muestra el mensaje', () => {
    expect(abrir([])).toContain('No tienes movimientos por confirmar.');
  });
  it('muestra reconocidos, pagos de tarjeta marcados y «no reconocido»', () => {
    const html = abrir([compra, pagoTarjeta, noReconocido]);
    expect(html).toContain('TIENDA EJEMPLO');
    expect(html).toContain('marca-pago_tarjeta');
    expect(html).toContain('pendiente-no-reconocido');
    expect(html).toContain('No reconocido');
    expect(html).toContain('banco-ejemplo.com');
    expect(html).toContain('Ingresar a mano');
  });
  it('en inglés', () => {
    expect(abrir([noReconocido], 'EN')).toContain('Not recognized');
  });
  it('solo muestra los pendientes del país activo', () => {
    const cl = pendienteDesdeDoc('cl1', { reconocido: true, pais: 'CL', recibidoEn: '2026-03-05T10:00:00Z', tipo: 'Ingreso', monto: 5000, moneda: 'CLP', descripcion: 'ABONO CHILE EJEMPLO' })!;
    expect(abrir([cl])).toContain('No tienes movimientos por confirmar.');
  });
});
