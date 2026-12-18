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
  pendienteVencido,
  filtrarPendientesVigentes,
  diasParaVencer,
  generarTokenCorreo,
  tokenValido,
  direccionReenvio,
  tokenDesdeDireccion,
  ajustesDesdeDoc,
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
  generandoDireccion: false,
  regenerarDireccion: async () => true,
  recargarAjustes: async () => {},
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

describe('vencimiento a los 30 días', () => {
  const ahora = Date.parse('2026-04-10T12:00:00Z');
  it('usa expiraEn si viene', () => {
    expect(pendienteVencido({ recibidoEn: '2026-04-01T00:00:00Z', expiraEn: '2026-04-09T00:00:00Z' }, ahora)).toBe(true);
    expect(pendienteVencido({ recibidoEn: '2026-03-01T00:00:00Z', expiraEn: '2026-04-11T00:00:00Z' }, ahora)).toBe(false);
  });
  it('si no viene expiraEn, cuenta 30 días desde recibidoEn', () => {
    expect(pendienteVencido({ recibidoEn: '2026-03-10T00:00:00Z' }, ahora)).toBe(true);
    expect(pendienteVencido({ recibidoEn: '2026-03-12T00:00:00Z' }, ahora)).toBe(false);
  });
  it('filtra los vencidos y calcula los días restantes', () => {
    const lista = [
      { id: 'viejo', recibidoEn: '2026-03-01T00:00:00Z' },
      { id: 'nuevo', recibidoEn: '2026-04-08T00:00:00Z' },
    ];
    expect(filtrarPendientesVigentes(lista, ahora).map(p => p.id)).toEqual(['nuevo']);
    expect(diasParaVencer({ recibidoEn: '2026-04-08T00:00:00Z' }, ahora)).toBe(28);
  });
  it('lee expiraEn de un Timestamp', () => {
    const p = pendienteDesdeDoc('t', { pais: 'CO', recibidoEn: '2026-03-05T00:00:00Z', expiraEn: { toDate: () => new Date('2026-04-04T00:00:00Z') } });
    expect(p!.expiraEn).toBe('2026-04-04T00:00:00.000Z');
  });
  it('la bandeja avisa que los avisos se borran a los 30 días', () => {
    const html = renderToStaticMarkup(React.createElement(BandejaPorConfirmar, {
      abierta: true, onCerrar: () => {}, idioma: 'ES', pais: 'CO', estado: estado({ activa: true, pendientes: [compra] }), transacciones: [], categorias: [], onGuardarTransacciones: () => true,
    }));
    expect(html).toContain('Los avisos sin revisar se borran a los 30 días.');
    expect(html).not.toContain('Confirmar todos');
  });
});

describe('dirección de reenvío', () => {
  it('genera tokens con el formato esperado', () => {
    const tk = generarTokenCorreo();
    expect(tokenValido(tk)).toBe(true);
    expect(tokenValido('corto')).toBe(false);
    expect(tokenValido('llllllllllllllllllll')).toBe(false);
  });
  it('arma la dirección y lee el token', () => {
    expect(direccionReenvio('abcdefghijkmnpqrstuv')).toBe('u-abcdefghijkmnpqrstuv@findream.app');
    expect(tokenDesdeDireccion('FinDream <u-abcdefghijkmnpqrstuv@findream.app>')).toBe('abcdefghijkmnpqrstuv');
    expect(tokenDesdeDireccion('u-abc@findream.app')).toBeNull();
  });
  it('lee los ajustes, incluida la verificación de Gmail', () => {
    const a = ajustesDesdeDoc({ activa: true, token: 'abcdefghijkmnpqrstuv', verificacion: { proveedor: 'gmail', codigo: '123456789', enlace: 'https://mail.google.com/mail/vf-abc' } });
    expect(a).toMatchObject({ activa: true, token: 'abcdefghijkmnpqrstuv', verificacion: { codigo: '123456789', enlace: 'https://mail.google.com/mail/vf-abc' } });
    expect(ajustesDesdeDoc({ activa: true, verificacion: { enlace: 'https://malo.example/x' } }).verificacion).toBeUndefined();
    expect(ajustesDesdeDoc({ activa: true, token: 'malo' }).token).toBeUndefined();
  });
  it('activada, muestra la dirección, copiar, regenerar y los pasos', () => {
    const html = renderToStaticMarkup(React.createElement(SeccionCargaCorreo, {
      idioma: 'ES', conSesion: true, estado: estado({ activa: true, token: 'abcdefghijkmnpqrstuv' }), onAbrirBandeja: () => {},
    }));
    // B1: la dirección va en dos tramos que no se parten (antes y desde «@»), separados por <wbr>.
    expect(html.replace(/<[^>]+>/g, '')).toContain('u-abcdefghijkmnpqrstuv@findream.app');
    expect(html).toContain('<wbr/>');
    expect(html).toContain('privacidad-correo');
    expect(html).toContain('El correo completo no se guarda.');
    expect(html).toContain('copiar-direccion');
    expect(html).toContain('Generar otra dirección');
    expect(html).toContain('Cómo configurar el reenvío');
    expect(html).toContain('Función en pruebas: cada movimiento se confirma antes de guardarse');
    expect(html).not.toContain('todavía no está disponible');
  });
  it('muestra la verificación de Gmail con código y enlace', () => {
    const html = renderToStaticMarkup(React.createElement(SeccionCargaCorreo, {
      idioma: 'EN', conSesion: true,
      estado: estado({ activa: true, token: 'abcdefghijkmnpqrstuv', verificacion: { proveedor: 'gmail', codigo: '123456789', enlace: 'https://mail.google.com/mail/vf-abc' } }),
      onAbrirBandeja: () => {},
    }));
    expect(html).toContain('Gmail sent you a verification');
    expect(html).toContain('123456789');
    expect(html).toContain('Confirm forwarding');
    expect(html).toContain('Copy code');
    expect(html).toContain('enter this code where Gmail asks for it');
  });
});
