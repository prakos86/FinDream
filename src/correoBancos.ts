// Lectura de avisos bancarios que llegan por correo (carga automática desde el correo, Beta).
//
// Módulo puro, sin Firebase ni red: recibe el remitente, el asunto y el cuerpo (texto o HTML) de un correo y
// devuelve el movimiento detectado con una de las plantillas conocidas, o «no reconocido» / «ignorado».
// Las plantillas salen de formatos reales redactados (findream-notes/carga-correo-formatos.md).
// No usa IA: si ninguna plantilla coincide, el aviso queda como «no reconocido» para que el usuario lo ingrese a mano.

import { normalizarMonto } from './documentParsing';

export type PaisCorreo = 'CO' | 'CL';
export type MonedaCorreo = 'COP' | 'CLP' | 'USD';

export type SubtipoCorreo =
  | 'compra'
  | 'transferencia_enviada'
  | 'transferencia_recibida'
  | 'pago_tarjeta'
  | 'pago_servicio'
  | 'retiro';

/** Marcas que se muestran en «Por confirmar»; el usuario decide qué hacer con ellas. */
export type MarcaCorreo =
  | 'pago_tarjeta'           // pago de la tarjeta de crédito: puede duplicar los gastos de la tarjeta
  | 'posible_cuenta_propia'  // transferencia que podría ser entre cuentas del mismo usuario
  | 'monto_en_otra_moneda'   // el monto viene en una moneda distinta a la del país
  | 'posible_duplicado';     // ya hay un movimiento parecido (lo calcula el cliente)

export interface MovimientoCorreo {
  plantilla: string;
  banco: string;
  pais: PaisCorreo;
  tipo: 'Gasto' | 'Ingreso';
  subtipo: SubtipoCorreo;
  monto: number;
  moneda: MonedaCorreo;
  descripcion: string;
  /** YYYY-MM-DD */
  fecha: string;
  /** HH:MM si el aviso la trae */
  hora?: string;
  ultimos4?: string;
  producto?: string;
  marcas: MarcaCorreo[];
}

export type ResultadoCorreo =
  | { estado: 'reconocido'; movimiento: MovimientoCorreo }
  | { estado: 'ignorado'; motivo: string; banco?: string }
  | { estado: 'no_reconocido'; banco?: string; remitenteConocido: boolean };

export interface CorreoEntrada {
  /** Remitente: «Nombre <correo@dominio>» o solo el correo. */
  remitente: string;
  asunto?: string;
  /** Texto plano o HTML. */
  cuerpo: string;
  /** Fecha del correo (ISO), para completar la fecha cuando el aviso no la trae. */
  fechaCorreo?: string;
}

// ---------------------------------------------------------------------------------------------
// Normalización
// ---------------------------------------------------------------------------------------------

const ENTIDADES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", iexcl: '¡', iquest: '¿', bull: '•',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', zwnj: '', zwj: '',
  ndash: '-', mdash: '-', deg: '°', ordf: 'ª', ordm: 'º',
};

export const decodificarEntidades = (s: string): string =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch { return ''; } })
    .replace(/&([a-zA-Z]+);/g, (m, n) => (n in ENTIDADES ? ENTIDADES[n] : m));

/** Convierte HTML a texto: quita comentarios, estilos, scripts y etiquetas. */
export const htmlATexto = (html: string): string =>
  html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|td|th|li|h[1-6]|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

/** Texto normalizado: sin HTML, sin entidades, sin caracteres invisibles y con espacios simples. */
export const normalizarCuerpo = (cuerpo: string): string => {
  const pareceHtml = /<\s*(html|body|table|div|p|br|span|td|tr)\b/i.test(cuerpo);
  let t = pareceHtml ? htmlATexto(cuerpo) : cuerpo;
  t = decodificarEntidades(t);
  return t
    .replace(/\(https?:\/\/[^)]*\)/g, ' ')
    .replace(/\[https?:\/\/[^\]]*\]/g, ' ')
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/** Correo del remitente en minúsculas. */
export const correoRemitente = (remitente: string): string => {
  const m = (remitente || '').match(/<([^>]+)>/);
  return (m ? m[1] : remitente || '').trim().toLowerCase();
};

const dominioDe = (correo: string): string => correo.split('@')[1] || '';
const dominioEs = (dominio: string, base: string): boolean => dominio === base || dominio.endsWith('.' + base);

// ---------------------------------------------------------------------------------------------
// Fechas, horas y montos
// ---------------------------------------------------------------------------------------------

const dosDig = (n: number | string) => String(n).padStart(2, '0');

const fechaValida = (a: number, m: number, d: number): boolean => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
};

/** Fechas de los avisos a YYYY-MM-DD: DD/MM/AAAA, DD/MM/AA, DD-MM-AAAA, AAAA/MM/DD, AAAA-MM-DD. */
export const fechaAIso = (texto: string): string | null => {
  const t = (texto || '').trim();
  let a: number, m: number, d: number;
  let x = t.match(/^(\d{4})[/-](\d{2})[/-](\d{2})$/);
  if (x) { a = +x[1]; m = +x[2]; d = +x[3]; }
  else {
    x = t.match(/^(\d{2})[/-](\d{2})[/-](\d{2}|\d{4})$/);
    if (!x) return null;
    d = +x[1]; m = +x[2];
    a = x[3].length === 2 ? 2000 + +x[3] : +x[3];
  }
  if (!fechaValida(a, m, d)) return null;
  return a + '-' + dosDig(m) + '-' + dosDig(d);
};

const montoDe = (texto: string, moneda: MonedaCorreo): number | null => {
  const n = normalizarMonto(texto, { moneda });
  return isFinite(n) && n > 0 ? n : null;
};

const limpiar = (s: string | undefined): string => (s || '').replace(/\s+/g, ' ').replace(/[.,;:]+$/, '').trim();

const hora24 = (hora: string | undefined, ampm?: string): string | undefined => {
  if (!hora) return undefined;
  const m = hora.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return undefined;
  let h = +m[1];
  if (ampm) {
    const pm = /p/i.test(ampm);
    if (pm && h < 12) h += 12;
    if (!pm && h === 12) h = 0;
  }
  return dosDig(h) + ':' + m[2];
};

// ---------------------------------------------------------------------------------------------
// Plantillas
// ---------------------------------------------------------------------------------------------

interface Plantilla {
  id: string;
  banco: string;
  pais: PaisCorreo;
  dominios: string[];
  /** Si se indica, el correo del remitente debe estar en la lista. */
  remitentes?: string[];
  probar: (texto: string, asunto: string, fechaCorreo?: string) => MovimientoCorreo | 'ignorar' | null;
}

type Base = Pick<MovimientoCorreo, 'plantilla' | 'banco' | 'pais'>;

const armar = (
  b: Base,
  datos: Omit<MovimientoCorreo, keyof Base | 'marcas'> & { marcas?: MarcaCorreo[] },
): MovimientoCorreo | null => {
  if (!datos.fecha || !(datos.monto > 0)) return null;
  const salida: MovimientoCorreo = { ...b, ...datos, marcas: datos.marcas ?? [] };
  if (!salida.hora) delete salida.hora;
  if (!salida.ultimos4) delete salida.ultimos4;
  if (!salida.producto) delete salida.producto;
  return salida;
};

const ignorarBancolombia = /clave din[aá]mica|te identificaste|disponible tu extracto|extracto para el producto|toc-toc|factura que inscribiste/i;

const plantillaBancolombia: Plantilla = {
  id: 'bancolombia',
  banco: 'Bancolombia',
  pais: 'CO',
  dominios: ['notificacionesbancolombia.com', 'bancolombia.com.co'],
  probar: (t, _asunto, _fc) => {
    if (ignorarBancolombia.test(t)) return 'ignorar';
    const b = (id: string): Base => ({ plantilla: id, banco: 'Bancolombia', pais: 'CO' });
    let m: RegExpMatchArray | null;

    // Compra, incluida la internacional («… USD-USD COLO, el … Esta compra esta asociada a T.Cred *NNNN»)
    m = t.match(/Compraste\s+(COP|\$)\s*([\d.,]+)\s+en\s+(.+?)(?:,?\s+con tu\s+(T\.Cred|T\.Deb)\s*\*+(\d{4}))?,?\s+el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) {
      const asoc = t.match(/asociada a\s+(T\.Cred|T\.Deb)\s*\*+(\d{4})/i);
      return armar(b('bancolombia_compra'), {
        tipo: 'Gasto', subtipo: 'compra', monto: montoDe(m[2], 'COP') ?? 0, moneda: 'COP',
        descripcion: limpiar(m[3]).replace(/\s+USD-USD.*$/i, ''), fecha: fechaAIso(m[6]) ?? '', hora: hora24(m[7]),
        producto: m[4] || asoc?.[1], ultimos4: m[5] || asoc?.[2],
      });
    }

    // Transferencia por llave / Bre-B enviada
    m = t.match(/transferiste\s+\$\s*([\d.,]+)\s+a la llave\s+\S+\s+desde tu cuenta\s*\*+(\d{4})\s+a\s+(.+?)\s+el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_transferencia_llave'), {
      tipo: 'Gasto', subtipo: 'transferencia_enviada', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia a ' + limpiar(m[3]), fecha: fechaAIso(m[4]) ?? '', hora: hora24(m[5]),
      producto: 'cuenta', ultimos4: m[2], marcas: ['posible_cuenta_propia'],
    });

    // Transferencia enviada a otra cuenta
    m = t.match(/Transferiste\s+\$\s*([\d.,]+)\s+desde tu cuenta\s*\*+(\d{4})\s+a la cuenta\s+\*+\d+\s+el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_transferencia_enviada'), {
      tipo: 'Gasto', subtipo: 'transferencia_enviada', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia enviada', fecha: fechaAIso(m[3]) ?? '', hora: hora24(m[4]),
      producto: 'cuenta', ultimos4: m[2], marcas: ['posible_cuenta_propia'],
    });

    // Recibida por llave: «NOMBRE, recibiste una transferencia de ORIGEN por $X en tu cuenta …»
    m = t.match(/recibiste una transferencia de\s+(.+?)\s+por\s+\$\s*([\d.,]+)\s+en tu cuenta\s*\*+(\d{4}).*?el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_recibida_llave'), {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[2], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia de ' + limpiar(m[1]), fecha: fechaAIso(m[4]) ?? '', hora: hora24(m[5]),
      producto: 'cuenta', ultimos4: m[3], marcas: ['posible_cuenta_propia'],
    });

    // Recibida: «Recibiste una transferencia por $X de ORIGEN en tu cuenta **NNNN, el …»
    m = t.match(/recibiste una transferencia por\s+\$\s*([\d.,]+)\s+de\s+(.+?)\s+en tu cuenta\s*\*+(\d{4}),?\s+el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_recibida'), {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia de ' + limpiar(m[2]), fecha: fechaAIso(m[4]) ?? '', hora: hora24(m[5]),
      producto: 'cuenta', ultimos4: m[3], marcas: ['posible_cuenta_propia'],
    });

    // Pago por código QR
    m = t.match(/pagaste\s+\$\s*([\d.,]+)\s+por c[oó]digo QR desde tu cuenta\s*\*+(\d{4}).*?el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_qr'), {
      tipo: 'Gasto', subtipo: 'compra', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Pago con código QR', fecha: fechaAIso(m[3]) ?? '', hora: hora24(m[4]),
      producto: 'cuenta', ultimos4: m[2],
    });

    // Pago de la tarjeta de crédito desde la cuenta
    m = t.match(/Pagaste\s+(?:\$|COP)\s*([\d.,]+)\s+(?:en|a) la tarjeta de cr[eé]dito\s*\*+(\d{4})/i);
    if (m) {
      const f = t.match(/el\s+(\d{2}\/\d{2}\/\d{2,4})(?:\s+a las\s+(\d{1,2}:\d{2}))?/i);
      return armar(b('bancolombia_pago_tarjeta'), {
        tipo: 'Gasto', subtipo: 'pago_tarjeta', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
        descripcion: 'Pago tarjeta de crédito', fecha: f ? fechaAIso(f[1]) ?? '' : '', hora: hora24(f?.[2]),
        producto: 'T.Cred', ultimos4: m[2], marcas: ['pago_tarjeta'],
      });
    }

    // Pago a empresa o servicio
    m = t.match(/Pagaste\s+(?:\$|COP)\s*([\d.,]+)\s+a\s+(.+?)\s+desde tu producto\s*\*?(\d{4})\s+el\s+(\d{2}\/\d{2}\/\d{2,4})\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_pago_empresa'), {
      tipo: 'Gasto', subtipo: 'pago_servicio', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: limpiar(m[2]), fecha: fechaAIso(m[4]) ?? '', hora: hora24(m[5]),
      producto: 'producto', ultimos4: m[3],
    });

    // Retiro en cajero
    m = t.match(/Retiraste\s+(?:\$|COP)\s*([\d.,]+)\s+en\s+(.+?)\s+de tu\s+(T\.Deb)\s*\*+(\d{4})\s+el\s+(\d{2}\/\d{2}\/\d{2,4})\s+a las\s+(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bancolombia_retiro'), {
      tipo: 'Gasto', subtipo: 'retiro', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Retiro ' + limpiar(m[2]), fecha: fechaAIso(m[5]) ?? '', hora: hora24(m[6]),
      producto: m[3], ultimos4: m[4],
    });

    // Factura programada
    m = t.match(/pago Factura Programada\s+(.+?)\s+Ref\s+\S+\s+por\s+\$\s*([\d.,]+)\s+desde\s+(\S+?)\*+(\d{3,4})\.\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (m) return armar(b('bancolombia_factura_programada'), {
      tipo: 'Gasto', subtipo: 'pago_servicio', monto: montoDe(m[2], 'COP') ?? 0, moneda: 'COP',
      descripcion: limpiar(m[1]), fecha: fechaAIso(m[5]) ?? '', producto: m[3], ultimos4: m[4],
    });

    return null;
  },
};

const plantillaDavivienda: Plantilla = {
  id: 'davivienda',
  banco: 'Davivienda',
  pais: 'CO',
  dominios: ['davivienda.com'],
  probar: (t) => {
    if (/fue registrada en/i.test(t)) return 'ignorar';
    const m = t.match(/movimiento de su\s+(Tarjeta Cr[eé]dito|Tarjeta D[eé]bito|Cuenta[\w ]*?)\s+terminad[ao] en\s+\*+(\d{4}):\s*Fecha:\s*(\d{4}\/\d{2}\/\d{2})\s*Hora:\s*([\d:]+)\s*Valor Transacci[oó]n:\s*([\d.,]+)\s*Clase de Movimiento:\s*([\wáéíóú ]+?)\s*\.\s*Respuesta:\s*(\w+).*?Lugar de Transacci[oó]n:\s*(.+?)\s*(?:Atentamente|$)/i);
    if (!m) return null;
    if (!/aprobad/i.test(m[7])) return 'ignorar';
    const clase = m[6].toLowerCase();
    const ingreso = /abono|consignaci|dep[oó]sito/.test(clase);
    return armar({ plantilla: 'davivienda_movimiento', banco: 'Davivienda', pais: 'CO' }, {
      tipo: ingreso ? 'Ingreso' : 'Gasto',
      subtipo: /retiro/.test(clase) ? 'retiro' : ingreso ? 'transferencia_recibida' : 'compra',
      monto: montoDe(m[5], 'COP') ?? 0, moneda: 'COP', descripcion: limpiar(m[8]),
      fecha: fechaAIso(m[3]) ?? '', hora: hora24(m[4]), producto: limpiar(m[1]), ultimos4: m[2],
    });
  },
};

const plantillaBbva: Plantilla = {
  id: 'bbva',
  banco: 'BBVA',
  pais: 'CO',
  dominios: ['bbvanet.com.co', 'bbva.com'],
  probar: (t, asunto) => {
    const b = (id: string): Base => ({ plantilla: id, banco: 'BBVA', pais: 'CO' });
    let m: RegExpMatchArray | null;
    if (/llave ya (fue cancelada|qued[oó] registrada)/i.test(asunto + ' ' + t)) return 'ignorar';

    m = t.match(/Tarjeta terminada en:\s*\*+(\d{4})\s*Fecha de la operaci[oó]n:\s*(\d{4}-\d{2}-\d{2})\s*Establecimiento:\s*(.+?)\s*Valor:\s*\$\s*([\d.,]+)\s*Hora:\s*(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bbva_compra'), {
      tipo: 'Gasto', subtipo: 'compra', monto: montoDe(m[4], 'COP') ?? 0, moneda: 'COP', descripcion: limpiar(m[3]),
      fecha: fechaAIso(m[2]) ?? '', hora: hora24(m[5]), producto: 'Tarjeta', ultimos4: m[1],
    });

    m = t.match(/Tipo de transacci[oó]n:\s*(Transferencia.*?)\s*Cuenta terminada en:\s*\*+(\d{4}).*?Fecha de la operaci[oó]n:\s*(\d{4}-\d{2}-\d{2})\s*Valor:\s*\$\s*([\d.,]+)\s*Hora:\s*(\d{1,2}:\d{2})/i);
    if (m) return armar(b('bbva_transferencia_enviada'), {
      tipo: 'Gasto', subtipo: 'transferencia_enviada', monto: montoDe(m[4], 'COP') ?? 0, moneda: 'COP',
      descripcion: limpiar(m[1]), fecha: fechaAIso(m[3]) ?? '', hora: hora24(m[5]), producto: 'cuenta', ultimos4: m[2],
      marcas: ['posible_cuenta_propia'],
    });

    m = t.match(/Recibiste una transferencia.*?Valor\s*\$\s*([\d.,]+)\s*Desde donde se env[ií]a\s*(.+?)\s*Donde lo recibiste\s*(.+?)\s*\*+(\d{4})\s*Fecha y hora\s*(\d{2}\/\d{2}\/\d{4})\s+(\d{1,2}:\d{2})\s*([ap]\.?\s?m\.?)?/i);
    if (m) return armar(b('bbva_recibida'), {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia desde ' + limpiar(m[2]), fecha: fechaAIso(m[5]) ?? '', hora: hora24(m[6], m[7]),
      producto: limpiar(m[3]), ultimos4: m[4], marcas: ['posible_cuenta_propia'],
    });

    m = t.match(/pago de Tarjeta de Cr[eé]dito No\.\s*[X*]+(\d{4})\s*realizado el d[ií]a\s*(\d{4}-\d{2}-\d{2})\s*a las\s*(\d{1,2}:\d{2}).*?por un valor de\s*\$\s*([\d.,]+)/i);
    if (m) return armar(b('bbva_pago_tarjeta'), {
      tipo: 'Gasto', subtipo: 'pago_tarjeta', monto: montoDe(m[4], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Pago tarjeta de crédito', fecha: fechaAIso(m[2]) ?? '', hora: hora24(m[3]),
      producto: 'Tarjeta de Crédito', ultimos4: m[1], marcas: ['pago_tarjeta'],
    });

    m = t.match(/Fecha y hora\s*(\d{4}\/\d{2}\/\d{2})\s+(\d{1,2}:\d{2})\s*Valor recibido\s*\$\s*([\d.,]+)\s*Persona que env[ií]a\s*(.+?)\s*Tipo de llave/i);
    if (m) return armar(b('bbva_breb_recibido'), {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[3], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia de ' + limpiar(m[4]), fecha: fechaAIso(m[1]) ?? '', hora: hora24(m[2]),
      marcas: ['posible_cuenta_propia'],
    });

    m = t.match(/Fecha y hora\s*(\d{4}\/\d{2}\/\d{2})\s+(\d{1,2}:\d{2})\s*Valor enviado\s*\$\s*([\d.,]+)\s*Persona que recibe\s*(.+?)\s*Entidad que recibe/i);
    if (m) return armar(b('bbva_breb_enviado'), {
      tipo: 'Gasto', subtipo: 'transferencia_enviada', monto: montoDe(m[3], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Transferencia a ' + limpiar(m[4]), fecha: fechaAIso(m[1]) ?? '', hora: hora24(m[2]),
      marcas: ['posible_cuenta_propia'],
    });

    return null;
  },
};

const plantillaFalabellaCo: Plantilla = {
  id: 'falabella_co',
  banco: 'Banco Falabella',
  pais: 'CO',
  dominios: ['co.bancofalabella.com'],
  probar: (t, asunto) => {
    if (/modificaci[oó]n de cuotas/i.test(asunto + ' ' + t)) return 'ignorar';
    const m = t.match(/Monto pagado:\s*COP\s*([\d.,]+).*?Fecha:\s*(\d{4}-\d{2}-\d{2})\s*Hora:\s*(\d{1,2}:\d{2})\s*([AP]M)/i);
    if (!m || !/pagaste tu Tarjeta de Cr[eé]dito/i.test(t)) return null;
    const u = t.match(/N[uú]mero de producto:\s*\*+(\d{3,4})/i);
    return armar({ plantilla: 'falabella_co_pago_tarjeta_pse', banco: 'Banco Falabella', pais: 'CO' }, {
      tipo: 'Gasto', subtipo: 'pago_tarjeta', monto: montoDe(m[1], 'COP') ?? 0, moneda: 'COP',
      descripcion: 'Pago tarjeta de crédito', fecha: fechaAIso(m[2]) ?? '', hora: hora24(m[3], m[4]),
      producto: 'Tarjeta de Crédito', ultimos4: u?.[1], marcas: ['pago_tarjeta'],
    });
  },
};

const plantillaSantander: Plantilla = {
  id: 'santander_cl',
  banco: 'Santander',
  pais: 'CL',
  dominios: ['santander.cl'],
  probar: (t, _asunto, fechaCorreo) => {
    const b = (id: string): Base => ({ plantilla: id, banco: 'Santander', pais: 'CL' });
    let m: RegExpMatchArray | null;

    m = t.match(/Transferencia al extranjero.*?Monto transferido\s*([A-Z]{3})\s*([\d.,]+)\s*Moneda de origen\s*([A-Z]{3})/i);
    if (m) {
      const moneda = m[1].toUpperCase() as MonedaCorreo;
      const dest = t.match(/a la cuenta de\s+(.+?)\s+fue abonada/i);
      const f = t.match(/(\d{2}[/-]\d{2}[/-]\d{4})/);
      const monedaOk: MonedaCorreo = ['COP', 'CLP', 'USD'].includes(moneda) ? moneda : 'CLP';
      const monto = montoDe(m[2], monedaOk);
      if (monto === null) return null;
      return armar(b('santander_cl_transferencia_extranjero'), {
        tipo: 'Gasto', subtipo: 'transferencia_enviada', monto, moneda: monedaOk,
        descripcion: dest ? 'Transferencia al extranjero a ' + limpiar(dest[1]) : 'Transferencia al extranjero',
        fecha: (f && fechaAIso(f[1])) || (fechaCorreo ? fechaCorreo.slice(0, 10) : ''),
        marcas: monedaOk === 'CLP' ? [] : ['monto_en_otra_moneda'],
      });
    }

    m = t.match(/deuda facturada en d[oó]lares[\s\S]*?con fecha\s*(\d{2}-\d{2}-\d{4})\s*a las\s*([\d:]+)[\s\S]*?Monto pagado \(abono\)\s*USD\s*([\d.,]+)/i);
    if (m) return armar(b('santander_cl_pago_tarjeta_usd'), {
      tipo: 'Gasto', subtipo: 'pago_tarjeta', monto: montoDe(m[3], 'USD') ?? 0, moneda: 'USD',
      descripcion: 'Pago tarjeta de crédito en dólares', fecha: fechaAIso(m[1]) ?? '', hora: hora24(m[2]),
      producto: 'Tarjeta de Crédito', marcas: ['pago_tarjeta', 'monto_en_otra_moneda'],
    });

    m = t.match(/pago deuda Nacional de Tarjeta de Cr[eé]dito[\s\S]*?pago realizado con fecha\s*(\d{2}\/\d{2}\/\d{4})\s*Monto del pago:\s*\$?\s*([\d.,]+)[\s\S]*?N[º°o] de Tarjeta:\s*(?:\*+\s*)+(\d{4})/i);
    if (m) return armar(b('santander_cl_pago_tarjeta'), {
      tipo: 'Gasto', subtipo: 'pago_tarjeta', monto: montoDe(m[2], 'CLP') ?? 0, moneda: 'CLP',
      descripcion: 'Pago tarjeta de crédito', fecha: fechaAIso(m[1]) ?? '', producto: 'Tarjeta de Crédito',
      ultimos4: m[3], marcas: ['pago_tarjeta'],
    });

    m = t.match(/detalle de la transferencia realizada el\s*(\d{2}\/\d{2}\/\d{4})\.?\s*Monto transferido\s*\$\s*([\d.,]+)[\s\S]*?Datos de destino\s*Nombre\s*(.+?)\s*RUT/i);
    if (m) {
      const dest = m[3].match(/Datos de origen[\s\S]*?Cuenta[\s\S]*$/) ? '' : limpiar(m[3]);
      return armar(b('santander_cl_transferencia_enviada'), {
        tipo: 'Gasto', subtipo: 'transferencia_enviada', monto: montoDe(m[2], 'CLP') ?? 0, moneda: 'CLP',
        descripcion: dest ? 'Transferencia a ' + dest : 'Transferencia enviada', fecha: fechaAIso(m[1]) ?? '',
        marcas: ['posible_cuenta_propia'],
      });
    }

    m = t.match(/ha recibido una transferencia[\s\S]*?Fecha:\s*(\d{2}-\d{2}-\d{4})[\s\S]*?Titular cuenta origen\s*(.+?)\s*Banco de Origen\s*(.+?)\s*N[uú]mero/i);
    if (m) {
      const mo = t.match(/Monto transferido\s*[\d-]+\s*\$\s*([\d.,]+)/i);
      const cta = t.match(/cuenta del banco Santander nro\.?\s*\*?[\d*]*?(\d{4})\b/i);
      return armar(b('santander_cl_transferencia_recibida'), {
        tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: mo ? montoDe(mo[1], 'CLP') ?? 0 : 0, moneda: 'CLP',
        descripcion: 'Transferencia de ' + limpiar(m[2]), fecha: fechaAIso(m[1]) ?? '', ultimos4: cta?.[1],
        marcas: ['posible_cuenta_propia'],
      });
    }

    return null;
  },
};

const plantillaBci: Plantilla = {
  id: 'bci_cl',
  banco: 'BCI',
  pais: 'CL',
  dominios: ['bci.cl'],
  probar: (t) => {
    const m = t.match(/Has recibido una transferencia de fondos de\s+(.+?)\s+hacia tu cuenta del\s+(.+?)\s*Datos de la transferencia\s*Monto recibido\s*\$\s*([\d.,]+)\s*Banco de origen\s*(.+?)\s*Fecha de la transferencia\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (!m) return null;
    const msg = t.match(/Mensaje\s*(.+?)\s*N[uú]mero de comprobante/i);
    const mensaje = msg ? limpiar(msg[1]) : '';
    return armar({ plantilla: 'bci_cl_recibida', banco: 'BCI', pais: 'CL' }, {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[3], 'CLP') ?? 0, moneda: 'CLP',
      descripcion: 'Transferencia de ' + limpiar(m[1]) + (mensaje ? ' · ' + mensaje : ''), fecha: fechaAIso(m[5]) ?? '',
      marcas: ['posible_cuenta_propia'],
    });
  },
};

const plantillaBancoChile: Plantilla = {
  id: 'banco_chile',
  banco: 'Banco de Chile',
  pais: 'CL',
  dominios: ['bancochile.cl'],
  probar: (t) => {
    const m = t.match(/nuestro\(a\) cliente\s+(.+?)\s+ha efectuado una transferencia[\s\S]*?Fecha\s*(\d{2}\/\d{2}\/\d{4})[\s\S]*?Monto\s*\$\s*([\d.,]+)/i);
    if (!m) return null;
    return armar({ plantilla: 'banco_chile_recibida', banco: 'Banco de Chile', pais: 'CL' }, {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[3], 'CLP') ?? 0, moneda: 'CLP',
      descripcion: 'Transferencia de ' + limpiar(m[1]), fecha: fechaAIso(m[2]) ?? '',
      marcas: ['posible_cuenta_propia'],
    });
  },
};

const plantillaScotiabank: Plantilla = {
  id: 'scotiabank_cl',
  banco: 'Scotiabank',
  pais: 'CL',
  dominios: ['scotiabank.cl'],
  probar: (t) => {
    const m = t.match(/Transferencia de fondos recibida[\s\S]*?Con fecha de hoy\s*(\d{2}\/\d{2}\/\d{4})[\s\S]*?Sr\(a\)\s*(.+?)\s*ha instruido[\s\S]*?Monto\s*:\s*\$?\s*([\d.,]+)/i);
    if (!m) return null;
    return armar({ plantilla: 'scotiabank_cl_recibida', banco: 'Scotiabank', pais: 'CL' }, {
      tipo: 'Ingreso', subtipo: 'transferencia_recibida', monto: montoDe(m[3], 'CLP') ?? 0, moneda: 'CLP',
      descripcion: 'Transferencia de ' + limpiar(m[2]), fecha: fechaAIso(m[1]) ?? '',
      marcas: ['posible_cuenta_propia'],
    });
  },
};

export const PLANTILLAS_CORREO: readonly Plantilla[] = [
  plantillaBancolombia,
  plantillaDavivienda,
  plantillaBbva,
  plantillaFalabellaCo,
  plantillaSantander,
  plantillaBci,
  plantillaBancoChile,
  plantillaScotiabank,
];

/** Bancos con al menos una plantilla. */
export const bancosConPlantilla = (): { banco: string; pais: PaisCorreo }[] =>
  PLANTILLAS_CORREO.map(p => ({ banco: p.banco, pais: p.pais }));

/**
 * Lee un aviso bancario.
 * - reconocido: una plantilla del remitente leyó el movimiento.
 * - ignorado: aviso conocido que no es un movimiento (clave dinámica, extracto, cambio de cuotas…).
 * - no_reconocido: el usuario lo verá como «no reconocido» para ingresarlo a mano.
 */
export const leerCorreoBancario = (correo: CorreoEntrada): ResultadoCorreo => {
  const remitente = correoRemitente(correo.remitente);
  const dominio = dominioDe(remitente);
  const candidatas = PLANTILLAS_CORREO.filter(p =>
    p.dominios.some(d => dominioEs(dominio, d)) && (!p.remitentes || p.remitentes.includes(remitente)),
  );
  if (!candidatas.length) return { estado: 'no_reconocido', remitenteConocido: false };
  const texto = normalizarCuerpo(correo.cuerpo || '');
  const asunto = normalizarCuerpo(correo.asunto || '');
  const todo = asunto + ' ' + texto;
  let ignoro = false;
  for (const p of candidatas) {
    const r = p.probar(todo, asunto, correo.fechaCorreo);
    if (r === 'ignorar') { ignoro = true; continue; }
    if (r) return { estado: 'reconocido', movimiento: r };
  }
  const banco = candidatas[0].banco;
  if (ignoro) return { estado: 'ignorado', motivo: 'aviso_sin_movimiento', banco };
  return { estado: 'no_reconocido', banco, remitenteConocido: true };
};
