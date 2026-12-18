// Pruebas del worker de correo. Todos los datos son sintéticos (nombres, montos y números inventados).
import { describe, it, expect, beforeEach } from 'vitest';
import { procesarCorreo, extraerVerificacionGmail, pareceAvisoFinanciero, type CorreoRecibido } from '../src/procesar';
import { leerMime, decodificarQuotedPrintable, decodificarPalabras } from '../src/mime';
import { evaluarAutenticacion, leerAuthenticationResults } from '../src/autenticacion';
import { anonimizarFormato } from '../src/anonimizar';
import { aCampos, deCampos } from '../src/firestore';
import type { AlmacenFirestore } from '../src/firestore';
import { tokenDesdeDireccion } from '../../../src/correoPendientes';

const TOKEN = 'abcdefghijkmnpqrstuv';
const UID = 'uid-sintetico';
const AHORA = new Date('2026-03-20T15:00:00Z');

class AlmacenMemoria implements AlmacenFirestore {
  docs = new Map<string, Record<string, unknown>>();
  async leer(ruta: string) { return this.docs.has(ruta) ? { ...this.docs.get(ruta)! } : null; }
  async crearSiNoExiste(ruta: string, datos: Record<string, unknown>) {
    if (this.docs.has(ruta)) return false;
    this.docs.set(ruta, { ...datos });
    return true;
  }
  async actualizarCampos(ruta: string, datos: Record<string, unknown>) {
    this.docs.set(ruta, { ...(this.docs.get(ruta) ?? {}), ...datos });
  }
  pendientes() { return [...this.docs.entries()].filter(([k]) => k.startsWith('users/' + UID + '/correoPendientes/')); }
  formatos() { return [...this.docs.entries()].filter(([k]) => k.startsWith('correoFormatos/')); }
}

let almacen: AlmacenMemoria;
beforeEach(() => {
  almacen = new AlmacenMemoria();
  almacen.docs.set('correoTokens/' + TOKEN, { uid: UID });
  almacen.docs.set('users/' + UID + '/correoConfig/ajustes', { activa: true, token: TOKEN });
});

interface OpcionesCorreo {
  de: string;
  asunto: string;
  cuerpo: string;
  auth?: string | null;
  messageId?: string | null;
  html?: boolean;
  para?: string;
  extra?: string[];
}

const qp = (s: string) => [...new TextEncoder().encode(s)].map(b => (b >= 0x20 && b <= 0x7e && b !== 0x3d) ? String.fromCharCode(b) : '=' + b.toString(16).toUpperCase().padStart(2, '0')).join('');

const armar = (o: OpcionesCorreo): CorreoRecibido => {
  const dominio = o.de.split('@')[1].replace('>', '');
  const auth = o.auth === null ? null : (o.auth ?? 'mx.cloudflare.net; dkim=pass header.d=' + dominio + '; spf=fail smtp.mailfrom=reenvio@ejemplo.com; dmarc=pass header.from=' + dominio);
  const lineas = [
    'From: ' + o.de,
    'To: u-' + TOKEN + '@findream.app',
    'Subject: ' + o.asunto,
    'Date: Thu, 19 Mar 2026 10:00:00 -0500',
    ...(o.messageId === null ? [] : ['Message-ID: ' + (o.messageId ?? '<sintetico-1@' + dominio + '>')]),
    ...(auth ? ['Authentication-Results: ' + auth] : []),
    ...(o.extra ?? []),
    'MIME-Version: 1.0',
    'Content-Type: ' + (o.html ? 'text/html' : 'text/plain') + '; charset=utf-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    qp(o.cuerpo),
  ];
  return { para: o.para ?? 'u-' + TOKEN + '@findream.app', de: o.de, raw: lineas.join('\r\n') };
};

const BANCOLOMBIA = 'Alertas y Notificaciones <alertasynotificaciones@an.notificacionesbancolombia.com>';
const COMPRA = 'Bancolombia: Compraste COP12,340.00 en TIENDA EJEMPLO con tu T.Cred *1234, el 05/03/26 a las 14:20.';

describe('dirección y usuario', () => {
  it('lee el token de la dirección', () => {
    expect(tokenDesdeDireccion('U-' + TOKEN.toUpperCase() + '@FinDream.app')).toBe(TOKEN);
    expect(tokenDesdeDireccion('otra@findream.app')).toBeNull();
    expect(tokenDesdeDireccion('u-' + TOKEN + '@otro.app')).toBeNull();
  });
  it('descarta direcciones sin formato, desconocidas, con la función apagada o reemplazadas', async () => {
    expect(await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA, para: 'hola@findream.app' }), almacen, AHORA)).toEqual({ accion: 'descartado', motivo: 'direccion_invalida' });
    expect(await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA, para: 'u-zzzzzzzzzzzzzzzzzzzz@findream.app' }), almacen, AHORA)).toMatchObject({ motivo: 'direccion_desconocida' });
    almacen.docs.set('users/' + UID + '/correoConfig/ajustes', { activa: false, token: TOKEN });
    expect(await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA }), almacen, AHORA)).toMatchObject({ motivo: 'funcion_apagada' });
    almacen.docs.set('users/' + UID + '/correoConfig/ajustes', { activa: true, token: 'zzzzzzzzzzzzzzzzzzzz' });
    expect(await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA }), almacen, AHORA)).toMatchObject({ motivo: 'direccion_reemplazada' });
    expect(almacen.pendientes()).toHaveLength(0);
  });
  it('descarta correos demasiado grandes', async () => {
    const c = armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA });
    expect(await procesarCorreo({ ...c, tamano: 2 * 1024 * 1024 }, almacen, AHORA)).toMatchObject({ motivo: 'muy_grande' });
  });
});

describe('autenticación del remitente', () => {
  it('lee Authentication-Results', () => {
    const p = leerAuthenticationResults('mx.cloudflare.net; dkim=pass (2048-bit key) header.d=bancolombia.com.co; spf=fail smtp.mailfrom=x@y.z; dmarc=none');
    expect(p.map(x => x.metodo + '=' + x.resultado)).toEqual(['dkim=pass', 'spf=fail', 'dmarc=none']);
    expect(p[0].props['header.d']).toBe('bancolombia.com.co');
  });
  it('acepta DMARC pass o DKIM alineado aunque SPF falle por el reenvío', () => {
    expect(evaluarAutenticacion(['mx; dkim=pass header.d=x.cl; spf=fail; dmarc=pass'], [], 'Banco <a@x.cl>').motivo).toBe('dmarc_pass');
    expect(evaluarAutenticacion(['mx; dkim=pass header.d=an.notificacionesbancolombia.com; spf=fail; dmarc=none'], [], BANCOLOMBIA).motivo).toBe('dkim_alineado');
  });
  it('rechaza sin cabecera, sin autenticación o con fallo', () => {
    expect(evaluarAutenticacion([], [], 'a@x.cl').motivo).toBe('sin_cabecera');
    expect(evaluarAutenticacion(['mx; dkim=pass header.d=otro.com; spf=pass smtp.mailfrom=otro.com'], [], 'a@x.cl').ok).toBe(false);
    expect(evaluarAutenticacion(['mx; dkim=fail header.d=x.cl; dmarc=fail'], [], 'a@x.cl').motivo).toBe('fallo_explicito');
  });
  it('usa ARC si no hay Authentication-Results', () => {
    expect(evaluarAutenticacion([], ['mx; dmarc=pass header.from=x.cl'], 'a@x.cl').ok).toBe(true);
  });
  it('un aviso con remitente no autenticado no crea pendientes', async () => {
    const r = await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA, auth: 'mx; dkim=fail header.d=an.notificacionesbancolombia.com; dmarc=fail' }), almacen, AHORA);
    expect(r).toMatchObject({ accion: 'descartado' });
    expect((r as any).motivo).toMatch(/^remitente_no_autenticado/);
    expect(await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA, auth: null }), almacen, AHORA)).toMatchObject({ motivo: 'remitente_no_autenticado:sin_cabecera' });
    expect(almacen.pendientes()).toHaveLength(0);
  });
});

describe('MIME', () => {
  it('decodifica quoted-printable y palabras codificadas', () => {
    expect(decodificarQuotedPrintable('Notificaci=C3=B3n=20ok')).toBe('Notificación ok');
    expect(decodificarPalabras('=?UTF-8?B?QWxlcnRhcyB5IE5vdGlmaWNhY2lvbmVz?=')).toBe('Alertas y Notificaciones');
    expect(decodificarPalabras('=?utf-8?Q?Confirmaci=C3=B3n?=')).toBe('Confirmación');
  });
  it('lee multipart con texto y HTML', () => {
    const raw = ['From: a@b.c', 'Content-Type: multipart/alternative; boundary="LIM"', '', '--LIM', 'Content-Type: text/plain; charset=utf-8', '', 'Texto plano', '--LIM', 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', btoa('<p>HTML</p>'), '--LIM--', ''].join('\r\n');
    const m = leerMime(raw);
    expect(m.textoPlano?.trim()).toBe('Texto plano');
    expect(m.html?.trim()).toBe('<p>HTML</p>');
    expect(m.cuerpo.trim()).toBe('Texto plano');
  });
  it('lee un aviso HTML de Bancolombia', async () => {
    const r = await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas y Notificaciones', cuerpo: '<html><body><p>' + COMPRA + '</p></body></html>', html: true }), almacen, AHORA);
    expect(r).toMatchObject({ accion: 'pendiente', reconocido: true });
  });
});

describe('pendientes', () => {
  it('guarda una compra reconocida con vencimiento a 30 días', async () => {
    const r = await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas y Notificaciones', cuerpo: COMPRA }), almacen, AHORA);
    expect(r).toMatchObject({ accion: 'pendiente', reconocido: true, duplicado: false });
    const [[ruta, d]] = almacen.pendientes();
    expect(ruta).toMatch(new RegExp('^users/' + UID + '/correoPendientes/m-[0-9a-f]{32}$'));
    expect(d).toMatchObject({ reconocido: true, pais: 'CO', banco: 'Bancolombia', tipo: 'Gasto', subtipo: 'compra', monto: 12340, moneda: 'COP', descripcion: 'TIENDA EJEMPLO', fecha: '2026-03-05', ultimos4: '1234' });
    expect((d.expiraEn as Date).toISOString()).toBe('2026-04-19T15:00:00.000Z');
    expect(JSON.stringify(d)).not.toContain('Compraste');
    expect(almacen.docs.get('users/' + UID + '/correoConfig/ajustes')!.ultimoCorreoEn).toBe(AHORA);
  });
  it('un reenvío repetido no duplica el pendiente', async () => {
    await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA }), almacen, AHORA);
    const r = await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA }), almacen, new Date('2026-03-21T15:00:00Z'));
    expect(r).toMatchObject({ accion: 'pendiente', duplicado: true });
    expect(almacen.pendientes()).toHaveLength(1);
  });
  it('sin Message-ID usa la huella del contenido', async () => {
    await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA, messageId: null }), almacen, AHORA);
    await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: COMPRA, messageId: null }), almacen, AHORA);
    expect(almacen.pendientes()).toHaveLength(1);
  });
  it('marca pagos de tarjeta y transferencias', async () => {
    await procesarCorreo(armar({ de: 'BBVA <BBVA@bbvanet.com.co>', asunto: 'Pago', cuerpo: 'nuestro sistema detectó un pago de Tarjeta de Crédito No. XXXX1234 realizado el día 2026-03-20 a las 10:05 horas por un valor de $ 150,000.00 .', messageId: '<a@bbva>' }), almacen, AHORA);
    await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: 'Bancolombia: Transferiste $80,000.00 desde tu cuenta *5678 a la cuenta *9012 el 07/03/26 a las 18:00.', messageId: '<b@bancolombia>' }), almacen, AHORA);
    const marcas = almacen.pendientes().map(([, d]) => d.marcas);
    expect(marcas).toContainEqual(['pago_tarjeta']);
    expect(marcas).toContainEqual(['posible_cuenta_propia']);
  });
  it('marca el pago en dólares de Santander como otra moneda', async () => {
    await procesarCorreo(armar({ de: 'Santander <mensajeria@santander.cl>', asunto: 'Comprobante', cuerpo: 'Comprobante Pago de la deuda facturada en dólares con fecha 27-03-2026 a las 10:20:30 hrs. Monto pagado (abono) USD 25,50 Origen Tipo de cuenta Cuenta Corriente' }), almacen, AHORA);
    expect(almacen.pendientes()[0][1]).toMatchObject({ pais: 'CL', moneda: 'USD', marcas: ['pago_tarjeta', 'monto_en_otra_moneda'] });
  });
  it('ignora avisos que no son movimientos', async () => {
    const r = await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: 'Bancolombia: Te identificaste en la Sucursal Virtual.' }), almacen, AHORA);
    expect(r).toEqual({ accion: 'descartado', motivo: 'aviso_sin_movimiento' });
    expect(almacen.pendientes()).toHaveLength(0);
  });
});

describe('no reconocido y formatos candidatos', () => {
  it('banco conocido con formato nuevo: pendiente «no reconocido» y candidato anonimizado', async () => {
    const cuerpo = 'Hola PERSONA EJEMPLO, hiciste un pago PSE por $ 45,600.00 a COMERCIO el 18/03/2026 desde la cuenta 12345678901. Gracias.';
    const r = await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas y Notificaciones', cuerpo }), almacen, AHORA);
    expect(r).toMatchObject({ accion: 'pendiente', reconocido: false, candidato: true });
    const d = almacen.pendientes()[0][1];
    expect(d).toMatchObject({ reconocido: false, pais: 'CO', banco: 'Bancolombia', remitenteDominio: 'an.notificacionesbancolombia.com' });
    expect(d.monto).toBeUndefined();
    const f = almacen.formatos()[0][1];
    expect(f).toMatchObject({ dominio: 'an.notificacionesbancolombia.com', veces: 1, estado: 'pendiente_revision' });
    const e = f.esqueleto as string;
    expect(e).not.toMatch(/PERSONA|45,600|12345678901|18\/03\/2026/);
    expect(e).toContain('<MONTO>');
    expect(e).toContain('<NOMBRE>');
  });
  it('banco sin plantilla: también queda «no reconocido»', async () => {
    const r = await procesarCorreo(armar({ de: 'Nequi <avisos@nequi-ejemplo.com>', asunto: 'Enviaste plata', cuerpo: 'Enviaste $ 20,000 a otra persona el 18/03/2026.' }), almacen, AHORA);
    expect(r).toMatchObject({ accion: 'pendiente', reconocido: false });
    expect(almacen.formatos()).toHaveLength(1);
  });
  it('correo cualquiera que no parece financiero se descarta', async () => {
    const r = await procesarCorreo(armar({ de: 'Boletin <boletin@tienda-ejemplo.com>', asunto: 'Novedades', cuerpo: 'Mira nuestras novedades de la semana.' }), almacen, AHORA);
    expect(r).toEqual({ accion: 'descartado', motivo: 'no_es_aviso_financiero' });
    expect(almacen.pendientes()).toHaveLength(0);
    expect(pareceAvisoFinanciero('tienda-ejemplo.com', 'Mira nuestras novedades')).toBe(false);
  });
  it('el mismo formato repetido suma el contador sin duplicar el candidato', async () => {
    const cuerpo = 'Hola PERSONA EJEMPLO, hiciste un pago PSE por $ 45,600.00 el 18/03/2026.';
    await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo, messageId: '<x1@b>' }), almacen, AHORA);
    await procesarCorreo(armar({ de: BANCOLOMBIA, asunto: 'Alertas', cuerpo: cuerpo.replace('45,600.00', '99,000.00'), messageId: '<x2@b>' }), almacen, AHORA);
    expect(almacen.pendientes()).toHaveLength(2);
    expect(almacen.formatos()).toHaveLength(1);
    expect(almacen.formatos()[0][1].veces).toBe(2);
  });
});

describe('anonimización', () => {
  it('quita montos, fechas, horas, cuentas, correos, enlaces y nombres', () => {
    const e = anonimizarFormato('Estimado(a) PERSONA EJEMPLO: transferencia de $ 1.234.567 el 05/03/2026 a las 14:20 desde cuenta 000123456789 a correo persona@ejemplo.cl RUT 12.345.678-9 tarjeta **** 4321 https://ejemplo.cl/x');
    for (const dato of ['PERSONA', '1.234.567', '05/03/2026', '14:20', '000123456789', 'persona@ejemplo', '12.345.678', '4321', 'https://']) expect(e).not.toContain(dato);
  });
});

describe('verificación de reenvío de Gmail', () => {
  const cuerpo = 'u-' + TOKEN + '@findream.app ha solicitado reenviar correo automáticamente a tu dirección. Código de confirmación: 123456789 Para permitirlo, visita el enlace: https://mail.google.com/mail/vf-%5BANGjd%5D-abc123';
  it('extrae código y enlace', () => {
    expect(extraerVerificacionGmail('Confirmación de reenvío de Gmail: recibe correo de x', cuerpo)).toEqual({ codigo: '123456789', enlace: 'https://mail.google.com/mail/vf-%5BANGjd%5D-abc123' });
  });
  it('guarda la verificación en los ajustes sin crear pendientes', async () => {
    const r = await procesarCorreo(armar({ de: 'Gmail Team <forwarding-noreply@google.com>', asunto: '(Gmail Forwarding Confirmation - Receive Mail from x', cuerpo }), almacen, AHORA);
    expect(r).toEqual({ accion: 'verificacion', uid: UID });
    const a = almacen.docs.get('users/' + UID + '/correoConfig/ajustes')!;
    expect(a.verificacion).toMatchObject({ proveedor: 'gmail', codigo: '123456789' });
    expect(a.activa).toBe(true);
    expect(almacen.pendientes()).toHaveLength(0);
  });
});

describe('conversión a Firestore', () => {
  it('ida y vuelta de valores', () => {
    const o = { a: 'x', b: 10, c: 2.5, d: true, e: ['pago_tarjeta'], f: new Date('2026-03-20T15:00:00Z'), g: { h: 'y' } };
    expect(deCampos(aCampos(o))).toEqual({ ...o, f: '2026-03-20T15:00:00.000Z' });
  });
});
