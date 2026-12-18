// Pruebas del lector de avisos bancarios. TODOS los datos son sintéticos: nombres, montos, comercios y
// números inventados. Solo se copia la estructura de los avisos (ver findream-notes/carga-correo-formatos.md).
import { describe, it, expect } from 'vitest';
import {
  leerCorreoBancario,
  normalizarCuerpo,
  fechaAIso,
  correoRemitente,
  bancosConPlantilla,
  type MovimientoCorreo,
} from '../../src/correoBancos';

const leer = (remitente: string, cuerpo: string, asunto = '', fechaCorreo?: string) =>
  leerCorreoBancario({ remitente, asunto, cuerpo, fechaCorreo });

const mov = (r: ReturnType<typeof leerCorreoBancario>): MovimientoCorreo => {
  if (r.estado !== 'reconocido') throw new Error('esperaba reconocido, fue ' + r.estado);
  return r.movimiento;
};

const BANCOLOMBIA = 'Alertas y Notificaciones <alertasynotificaciones@an.notificacionesbancolombia.com>';
const BANCOLOMBIA_AYN = 'Bancolombia <alertasynotificaciones@ayn.notificacionesbancolombia.com>';
const BANCOLOMBIA_CO = 'Bancolombia <alertasynotificaciones@bancolombia.com.co>';
const DAVIVIENDA = 'Davivienda <BANCO_DAVIVIENDA@davivienda.com>';
const BBVA = 'BBVA <BBVA@bbvanet.com.co>';
const BBVA_BREB = 'BBVA <notificacionesBreB@bbva.com>';
const FALABELLA = 'Banco Falabella <notificaciones@co.bancofalabella.com>';
const SANTANDER = 'Santander <mensajeria@santander.cl>';

const html = (texto: string) =>
  '<html><head><style>.x{color:red}</style></head><body><!-- c --><table><tr><td>' +
  texto.replace(/ /g, '&nbsp;') + '</td></tr></table></body></html>';

describe('normalización', () => {
  it('convierte HTML a texto y decodifica entidades', () => {
    expect(normalizarCuerpo(html('Hola&nbsp;mundo &amp; c&oacute;digo'))).toBe('Hola mundo & código');
    expect(normalizarCuerpo('<p>Uno</p><p>Dos&#160;tres</p>')).toBe('Uno Dos tres');
  });
  it('lee el correo del remitente', () => {
    expect(correoRemitente('Nombre <A@B.COM>')).toBe('a@b.com');
    expect(correoRemitente('x@y.cl')).toBe('x@y.cl');
  });
  it('normaliza fechas', () => {
    expect(fechaAIso('05/03/26')).toBe('2026-03-05');
    expect(fechaAIso('05/03/2026')).toBe('2026-03-05');
    expect(fechaAIso('05-03-2026')).toBe('2026-03-05');
    expect(fechaAIso('2026/03/05')).toBe('2026-03-05');
    expect(fechaAIso('2026-03-05')).toBe('2026-03-05');
    expect(fechaAIso('31/02/2026')).toBeNull();
    expect(fechaAIso('ayer')).toBeNull();
  });
  it('lista los bancos con plantilla', () => {
    expect(bancosConPlantilla().map(b => b.banco)).toEqual([
      'Bancolombia', 'Davivienda', 'BBVA', 'Banco Falabella', 'Santander', 'BCI', 'Banco de Chile', 'Scotiabank',
    ]);
  });
});

describe('Bancolombia', () => {
  it('compra con tarjeta de crédito', () => {
    const m = mov(leer(BANCOLOMBIA, '¡Listo! Todo salió bien con tus movimientos Bancolombia: Compraste COP12,340.00 en TIENDA EJEMPLO con tu T.Cred *1234, el 05/03/26 a las 14:20. Si tienes dudas, encuentranos aqui.', 'Alertas y Notificaciones'));
    expect(m).toMatchObject({
      plantilla: 'bancolombia_compra', pais: 'CO', tipo: 'Gasto', subtipo: 'compra', monto: 12340, moneda: 'COP',
      descripcion: 'TIENDA EJEMPLO', fecha: '2026-03-05', hora: '14:20', producto: 'T.Cred', ultimos4: '1234', marcas: [],
    });
  });
  it('compra internacional (monto en COP) desde HTML', () => {
    const m = mov(leer(BANCOLOMBIA_AYN, html('Bancolombia: Compraste COP45.600,00 en SERVICIO WEB USD-USD COLO, el 06/03/2026 a las 09:05. Esta compra esta asociada a T.Cred *1234.')));
    expect(m).toMatchObject({ subtipo: 'compra', monto: 45600, descripcion: 'SERVICIO WEB', producto: 'T.Cred', ultimos4: '1234', fecha: '2026-03-06' });
  });
  it('transferencia enviada, marcada como posible cuenta propia', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: Transferiste $80,000.00 desde tu cuenta *5678 a la cuenta *9012 el 07/03/26 a las 18:00.'));
    expect(m).toMatchObject({ subtipo: 'transferencia_enviada', tipo: 'Gasto', monto: 80000, ultimos4: '5678', marcas: ['posible_cuenta_propia'] });
  });
  it('transferencia por llave', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: PERSONA EJEMPLO, transferiste $15,000.00 a la llave @llaveejemplo desde tu cuenta *5678 a DESTINO EJEMPLO el 08/03/26 a las 10:11. Con Bre-b es de una y gratis.'));
    expect(m).toMatchObject({ plantilla: 'bancolombia_transferencia_llave', subtipo: 'transferencia_enviada', monto: 15000, descripcion: 'Transferencia a DESTINO EJEMPLO', marcas: ['posible_cuenta_propia'] });
  });
  it('transferencia recibida', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: Recibiste una transferencia por $250,000.00 de ORIGEN EJEMPLO en tu cuenta **5678, el 09/03/26 a las 08:30.'));
    expect(m).toMatchObject({ tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: 250000, descripcion: 'Transferencia de ORIGEN EJEMPLO', ultimos4: '5678' });
  });
  it('recibida por llave', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: PERSONA EJEMPLO, recibiste una transferencia de ORIGEN EJEMPLO por $33,000.00 en tu cuenta *5678 conectada a la llave @llaveejemplo el 10/03/26 a las 12:00.'));
    expect(m).toMatchObject({ plantilla: 'bancolombia_recibida_llave', tipo: 'Ingreso', monto: 33000, descripcion: 'Transferencia de ORIGEN EJEMPLO' });
  });
  it('pago por código QR', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: PERSONA EJEMPLO pagaste $7,500.00 por codigo QR desde tu cuenta *5678 a la llave 000111222 el 11/03/26 a las 13:00.'));
    expect(m).toMatchObject({ subtipo: 'compra', monto: 7500, descripcion: 'Pago con código QR', marcas: [] });
  });
  it('pago a empresa', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: Pagaste $99,900.00 a EMPRESA SERVICIOS desde tu producto *5678 el 12/03/26 16:45.'));
    expect(m).toMatchObject({ subtipo: 'pago_servicio', monto: 99900, descripcion: 'EMPRESA SERVICIOS', hora: '16:45' });
  });
  it('pago de tarjeta de crédito, marcado', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: Pagaste $300,000.00 a la tarjeta de crédito *1234 el 13/03/26 a las 17:00.'));
    expect(m).toMatchObject({ subtipo: 'pago_tarjeta', monto: 300000, ultimos4: '1234', marcas: ['pago_tarjeta'] });
  });
  it('retiro en cajero', () => {
    const m = mov(leer(BANCOLOMBIA, 'Bancolombia: Retiraste $200,000.00 en CAJERO EJEMPLO de tu T.Deb **5678 el 14/03/26 a las 19:00.'));
    expect(m).toMatchObject({ subtipo: 'retiro', monto: 200000, descripcion: 'Retiro CAJERO EJEMPLO' });
  });
  it('factura programada', () => {
    const m = mov(leer(BANCOLOMBIA_CO, html('Notificación Informativa Bancolombia informa pago Factura Programada EMPRESA LUZ Ref 00112233 por $120,000.00 desde TC*1234. 15/03/2026. Inquietudes en la línea.')));
    expect(m).toMatchObject({ plantilla: 'bancolombia_factura_programada', subtipo: 'pago_servicio', monto: 120000, descripcion: 'EMPRESA LUZ', fecha: '2026-03-15', ultimos4: '1234' });
  });
  it('avisos que no son movimientos se ignoran', () => {
    expect(leer(BANCOLOMBIA, 'Bancolombia: Inscripción de Clave Dinámica exitosa.').estado).toBe('ignorado');
    expect(leer(BANCOLOMBIA, 'Bancolombia: Te identificaste en la Sucursal Virtual.').estado).toBe('ignorado');
    expect(leer(BANCOLOMBIA, 'Bancolombia: Ya está disponible tu extracto.').estado).toBe('ignorado');
  });
  it('formato desconocido de un banco conocido: no reconocido', () => {
    expect(leer(BANCOLOMBIA, 'Bancolombia: Tu cupo cambió.')).toEqual({ estado: 'no_reconocido', banco: 'Bancolombia', remitenteConocido: true });
  });
});

describe('Davivienda', () => {
  const cuerpo = (respuesta = 'Aprobado(a)', clase = 'Compra') =>
    html('DAVIVIENDA Apreciado(a) PERSONA EJEMPLO: Le informamos que se ha registrado el siguiente movimiento de su Tarjeta Crédito terminada en ****1234: Fecha: 2026/03/16 Hora: 20:15:00 Valor Transacción: 54,321 Clase de Movimiento: ' + clase + ' . Respuesta: ' + respuesta + ' Lugar de Transacción: COMERCIO EJEMPLO Atentamente, BANCO DAVIVIENDA S.A.');
  it('compra aprobada', () => {
    expect(mov(leer(DAVIVIENDA, cuerpo(), 'DAVIVIENDA'))).toMatchObject({
      plantilla: 'davivienda_movimiento', tipo: 'Gasto', subtipo: 'compra', monto: 54321, descripcion: 'COMERCIO EJEMPLO',
      fecha: '2026-03-16', hora: '20:15', producto: 'Tarjeta Crédito', ultimos4: '1234',
    });
  });
  it('movimiento rechazado se ignora', () => {
    expect(leer(DAVIVIENDA, cuerpo('Rechazada')).estado).toBe('ignorado');
  });
  it('tarjeta registrada en un comercio se ignora', () => {
    expect(leer(DAVIVIENDA, html('Le informamos que su tarjeta fue registrada en COMERCIO EJEMPLO')).estado).toBe('ignorado');
  });
});

describe('BBVA', () => {
  it('compra exitosa', () => {
    const t = html('Hola, PERSONA EJEMPLO Ref:0001 Comprobante de la transacción que realizaste. Detalles de la operación: Tarjeta terminada en: *1234 Fecha de la operación: 2026-03-17 Establecimiento: COMERCIO EJEMPLO Valor: $23,450.00 Hora: 11:30');
    expect(mov(leer(BBVA, t, 'Compra Exitosa'))).toMatchObject({ plantilla: 'bbva_compra', subtipo: 'compra', monto: 23450, descripcion: 'COMERCIO EJEMPLO', fecha: '2026-03-17', hora: '11:30', ultimos4: '1234' });
  });
  it('transferencia enviada', () => {
    const t = html('Resumen de tu transacción. Tipo de transacción: Transferencia de BBVA a BBVA Cuenta terminada en: *5678 Cuenta destino terminada en: *9012 Fecha de la operación: 2026-03-18 Valor: $60,000.00 Hora: 09:10');
    expect(mov(leer(BBVA, t))).toMatchObject({ subtipo: 'transferencia_enviada', monto: 60000, ultimos4: '5678', marcas: ['posible_cuenta_propia'] });
  });
  it('transferencia recibida con p.m.', () => {
    const t = html('Recibiste una transferencia Te enviaron una transferencia desde BANCO ORIGEN. La verás reflejada en tu Cuenta de ahorro terminada en *5678. Detalles de la transferencia Valor $70,000.00 Desde donde se envía BANCO ORIGEN Donde lo recibiste Cuenta de ahorro *5678 Fecha y hora 19/03/2026 03:15 p.m. Referencia 0001');
    expect(mov(leer(BBVA, t))).toMatchObject({ tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: 70000, hora: '15:15', ultimos4: '5678' });
  });
  it('pago de tarjeta, marcado', () => {
    const t = html('Le informamos que nuestro sistema detectó un pago de Tarjeta de Crédito No. XXXX1234 realizado el día 2026-03-20 a las 10:05 horas a través de nuestro servicio de Banca Móvil por un valor de $ 150,000.00 .');
    expect(mov(leer(BBVA, t))).toMatchObject({ subtipo: 'pago_tarjeta', monto: 150000, ultimos4: '1234', marcas: ['pago_tarjeta'] });
  });
  it('Bre-B recibido y enviado', () => {
    const rec = html('PERSONA EJEMPLO, ya está disponible en tu Cuenta BBVA el dinero que ORIGEN EJEMPLO envió a tu llave de celular. Detalles de la operación Fecha y hora 2026/03/21 14:00 Valor recibido $ 12,000.00 Persona que envía ORIGEN EJEMPLO Tipo de llave Celular Cuenta destino *****5678 Código de operación 0001');
    expect(mov(leer(BBVA_BREB, rec, 'Recibiste dinero en tu cuenta a través de Bre-B.'))).toMatchObject({ plantilla: 'bbva_breb_recibido', tipo: 'Ingreso', monto: 12000, descripcion: 'Transferencia de ORIGEN EJEMPLO' });
    const env = html('Detalles de la operación Fecha y hora 2026/03/22 15:00 Valor enviado $ 13,000.00 Persona que recibe DESTINO EJEMPLO Entidad que recibe BANCO DESTINO');
    expect(mov(leer(BBVA_BREB, env, 'Tu envío con llave fue exitoso'))).toMatchObject({ plantilla: 'bbva_breb_enviado', tipo: 'Gasto', monto: 13000, descripcion: 'Transferencia a DESTINO EJEMPLO' });
  });
  it('avisos de llaves se ignoran', () => {
    expect(leer(BBVA_BREB, html('Tu llave ya quedó registrada'), 'Tu llave ya quedó registrada').estado).toBe('ignorado');
  });
});

describe('Banco Falabella Colombia', () => {
  it('pago de tarjeta por PSE, marcado', () => {
    const t = 'PERSONA EJEMPLO, pagaste tu Tarjeta de Crédito Producto pagado: Tarjeta de Crédito Número de producto: *******123 Monto pagado: COP 210,000 Banco emisor: BANCO EMISOR Número de operación: 0001 Fecha: 2026-03-23 Hora: 04:20 PM';
    expect(mov(leer(FALABELLA, t, 'Comprobante de pago de tarjeta crédito por PSE'))).toMatchObject({
      subtipo: 'pago_tarjeta', monto: 210000, fecha: '2026-03-23', hora: '16:20', ultimos4: '123', marcas: ['pago_tarjeta'],
    });
  });
  it('cambio de cuotas se ignora', () => {
    expect(leer(FALABELLA, 'Comprobante de modificacion de cuotas', 'Comprobante de modificacion de cuotas').estado).toBe('ignorado');
  });
});

describe('Santander Chile', () => {
  it('transferencia enviada', () => {
    const t = html('Comprobante Transferencia de fondos Estimado(a) PERSONA EJEMPLO: Te enviamos el detalle de la transferencia realizada el 24/03/2026. Monto transferido $ 45.000 Datos de origen Tipo de cuenta Cuenta Corriente Nº de cuenta 000000000 RUT 0.000.000-0 Nombre PERSONA EJEMPLO Datos de destino Nombre DESTINO EJEMPLO RUT 0.000.000-0 Banco BANCO DESTINO Tipo de cuenta Cuenta Vista Nº de cuenta 000000000 E-mail destino@ejemplo.cl');
    expect(mov(leer(SANTANDER, t, 'Comprobante Transferencia de fondos'))).toMatchObject({
      pais: 'CL', moneda: 'CLP', subtipo: 'transferencia_enviada', monto: 45000, descripcion: 'Transferencia a DESTINO EJEMPLO',
      fecha: '2026-03-24', marcas: ['posible_cuenta_propia'],
    });
  });
  it('transferencia recibida', () => {
    const t = html('PERSONA EJEMPLO, ha recibido una transferencia Le informamos que con Fecha: 25-03-2026 se ha realizado una transferencia de fondos hacia su cuenta del banco Santander nro. 0000005678. Titular cuenta origen ORIGEN EJEMPLO Banco de Origen BANCO ORIGEN Numero de cuenta 000000000 Comentario para el destinatario Pago Monto transferido 25-03-2026 $ 80.000');
    expect(mov(leer(SANTANDER, t, 'Aviso de Transferencia de Fondos'))).toMatchObject({
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: 80000, descripcion: 'Transferencia de ORIGEN EJEMPLO', fecha: '2026-03-25', ultimos4: '5678',
    });
  });
  it('pago de tarjeta nacional, marcado', () => {
    const t = html('Comprobante pago deuda Nacional de Tarjeta de Credito Te enviamos el detalle del pago realizado con fecha 26/03/2026 Monto del pago: 120.000 ORIGEN Tipo de cuenta Cuenta Corriente Nº de Cuenta: 000000000 DESTINO Tarjeta: TARJETA EJEMPLO Nº de Tarjeta: **** **** **** 1234 Tipo de pago: facturado');
    expect(mov(leer(SANTANDER, t, 'Pago Deuda Nacional TCR'))).toMatchObject({ subtipo: 'pago_tarjeta', monto: 120000, moneda: 'CLP', ultimos4: '1234', marcas: ['pago_tarjeta'] });
  });
  it('pago de tarjeta en dólares, marcado en otra moneda', () => {
    const t = html('Comprobante Pago de la deuda facturada en dólares Le informamos que con fecha 27-03-2026 a las 10:20:30 hrs. Monto pagado (abono) USD 25,50 Origen Tipo de cuenta Cuenta Corriente N° de cuenta 000000000');
    expect(mov(leer(SANTANDER, t))).toMatchObject({ subtipo: 'pago_tarjeta', monto: 25.5, moneda: 'USD', hora: '10:20', marcas: ['pago_tarjeta', 'monto_en_otra_moneda'] });
  });
  it('transferencia al extranjero: monto en moneda destino y fecha del correo', () => {
    const t = html('Comprobante abono de Transferencia al extranjero Le informamos que la Transferencia al extranjero a la cuenta de DESTINO EJEMPLO fue abonada con éxito. Detalle de la transferencia Monto transferido COP 150.000 Moneda de origen CLP N° de cuenta 000000000');
    expect(mov(leer(SANTANDER, t, 'Comprobante Transferencia al extranjero', '2026-03-28T12:00:00Z'))).toMatchObject({
      subtipo: 'transferencia_enviada', monto: 150000, moneda: 'COP', fecha: '2026-03-28',
      descripcion: 'Transferencia al extranjero a DESTINO EJEMPLO', marcas: ['monto_en_otra_moneda'],
    });
  });
});

describe('Abonos de bancos chilenos', () => {
  it('BCI', () => {
    const t = html('Hola PERSONA EJEMPLO Has recibido una transferencia de fondos de ORIGEN EJEMPLO hacia tu cuenta del BANCO DESTINO Datos de la transferencia Monto recibido $35.000 Banco de origen BANCO ORIGEN Fecha de la transferencia 29/03/2026 Mensaje Arriendo Número de comprobante 0001');
    expect(mov(leer('BCI <transferencias@bci.cl>', t, 'Aviso de Transferencia de Fondos.'))).toMatchObject({
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: 35000, moneda: 'CLP', fecha: '2026-03-29',
      descripcion: 'Transferencia de ORIGEN EJEMPLO · Arriendo',
    });
  });
  it('Banco de Chile', () => {
    const t = html('Comprobante de transferencia electrónica de fondos Estimado(a): PERSONA EJEMPLO Te informamos que nuestro(a) cliente ORIGEN EJEMPLO ha efectuado una transferencia de fondos a tu cuenta con el siguiente detalle: Datos de cuenta Fecha 30/03/2026 Banco BANCO DESTINO Cuenta destino Cuenta Vista 000000000 Monto $22.500');
    expect(mov(leer('Banco de Chile <serviciodetransferencias@bancochile.cl>', t))).toMatchObject({
      tipo: 'Ingreso', monto: 22500, descripcion: 'Transferencia de ORIGEN EJEMPLO', fecha: '2026-03-30',
    });
  });
  it('Scotiabank', () => {
    const t = html('Transferencia de fondos recibida ¡Hola PERSONA EJEMPLO! Con fecha de hoy 31/03/2026, nuestro cliente el Sr(a) ORIGEN EJEMPLO ha instruido transferencia de fondos a su cuenta N° 000000000. Nombre Destinatario : PERSONA EJEMPLO Número de Cuenta : 000000000 Banco : BANCO DESTINO Monto : 18.000 Mensaje : Gracias');
    expect(mov(leer('Scotiabank <avisos.info@scotiabank.cl>', t, 'Aviso de Transferencia'))).toMatchObject({
      tipo: 'Ingreso', monto: 18000, descripcion: 'Transferencia de ORIGEN EJEMPLO', fecha: '2026-03-31',
    });
  });
});

describe('remitentes', () => {
  it('remitente desconocido: no reconocido', () => {
    expect(leer('Tienda <avisos@tienda-ejemplo.com>', 'Compraste $10.000')).toEqual({ estado: 'no_reconocido', remitenteConocido: false });
  });
  it('un dominio parecido no se confunde', () => {
    expect(leer('Falso <avisos@santander.cl.ejemplo.com>', 'ha recibido una transferencia')).toEqual({ estado: 'no_reconocido', remitenteConocido: false });
  });
  it('una plantilla de otro banco no se aplica', () => {
    expect(leer(DAVIVIENDA, 'Bancolombia: Compraste COP1,000.00 en TIENDA con tu T.Deb *1234, el 01/03/26 a las 10:00.').estado).toBe('no_reconocido');
  });
});
