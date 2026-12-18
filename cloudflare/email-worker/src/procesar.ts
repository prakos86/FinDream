// Procesa un correo recibido por el worker: identifica al usuario por la dirección, comprueba el remitente,
// lee el aviso con las plantillas de la app y deja el resultado en «Por confirmar». Sin IA.

import { leerCorreoBancario, normalizarCuerpo, correoRemitente, bancosConPlantilla } from '../../../src/correoBancos';
import { tokenDesdeDireccion } from '../../../src/correoPendientes';
import { leerMime, cabecera } from './mime';
import { evaluarAutenticacion } from './autenticacion';
import { anonimizarFormato, huella } from './anonimizar';
import type { AlmacenFirestore } from './firestore';

export const DIAS_VENCIMIENTO = 30;
export const MAX_BYTES_CORREO = 1024 * 1024;

export interface CorreoRecibido {
  /** Destinatario del sobre (la dirección u-<token>@findream.app). */
  para: string;
  /** Remitente del sobre. */
  de: string;
  raw: string;
  tamano?: number;
}

export type ResultadoProceso =
  | { accion: 'descartado'; motivo: string }
  | { accion: 'verificacion'; uid: string }
  | { accion: 'pendiente'; uid: string; id: string; reconocido: boolean; duplicado: boolean; candidato: boolean };

const dominioDe = (correo: string): string => correoRemitente(correo).split('@')[1] ?? '';

const BANCOS = bancosConPlantilla();

/** País del banco si el dominio es de un banco con plantilla. */
export const bancoDelDominio = (dominio: string): { banco: string; pais: 'CO' | 'CL' } | undefined => {
  const conocidos: Record<string, 'CO' | 'CL'> = {
    'notificacionesbancolombia.com': 'CO', 'bancolombia.com.co': 'CO', 'davivienda.com': 'CO', 'bbvanet.com.co': 'CO',
    'bbva.com': 'CO', 'co.bancofalabella.com': 'CO', 'santander.cl': 'CL', 'bci.cl': 'CL', 'bancochile.cl': 'CL', 'scotiabank.cl': 'CL',
  };
  for (const [d, pais] of Object.entries(conocidos)) {
    if (dominio === d || dominio.endsWith('.' + d)) {
      const b = BANCOS.find(x => x.pais === pais && dominio.includes(d.split('.')[0]));
      return { banco: b?.banco ?? d, pais };
    }
  }
  return undefined;
};

/** ¿Parece un aviso de un banco o una entidad financiera, aunque no tenga plantilla? */
export const pareceAvisoFinanciero = (dominio: string, texto: string): boolean => {
  const dominioBanco = /(banco|bank|nequi|daviplata|davivienda|bancolombia|bbva|scotiabank|itau|itaú|bci|santander|falabella|bancochile|estado|tenpo|mach|rappi|lulo|dale|movii|uala|coopeuch|consorcio|ripley|security|bice|internacional|coopcentral|coltefinanciera|popular|avvillas|occidente|bogota|agrario|caja)/i.test(dominio);
  const textoBanco = /\b(compra|compraste|transferencia|transferiste|pago|pagaste|abono|recibiste|retiro|retiraste|d[eé]bito|tarjeta)\b/i.test(texto)
    && /(\$|COP|CLP|USD)\s*\d|\d\s*(COP|CLP)/i.test(texto);
  return dominioBanco || textoBanco;
};

const esVerificacionGmail = (de: string, asunto: string): boolean =>
  /(^|\.|@)google\.com$/.test(dominioDe(de)) && /(forwarding confirmation|confirmaci[oó]n de reenv[ií]o|reenv[ií]o.*confirm)/i.test(asunto);

export const extraerVerificacionGmail = (asunto: string, cuerpo: string): { codigo?: string; enlace?: string } => {
  const todo = asunto + ' ' + cuerpo;
  const codigo = todo.match(/\b(\d{9})\b/)?.[1] ?? asunto.match(/\(#?(\d{6,12})\)/)?.[1];
  const enlace = cuerpo.match(/https:\/\/mail\.google\.com\/mail\/[^\s"'<>]*vf-[^\s"'<>]*/i)?.[0]
    ?? cuerpo.match(/https:\/\/mail\.google\.com\/mail\/[^\s"'<>]+/i)?.[0];
  const salida: { codigo?: string; enlace?: string } = {};
  if (codigo) salida.codigo = codigo;
  if (enlace) salida.enlace = enlace.replace(/&amp;/g, '&');
  return salida;
};

const paisPorTexto = (texto: string): 'CO' | 'CL' => (/\bCLP\b|chile|chilen/i.test(texto) && !/\bCOP\b/.test(texto) ? 'CL' : 'CO');

export const procesarCorreo = async (
  correo: CorreoRecibido,
  almacen: AlmacenFirestore,
  ahora: Date = new Date(),
): Promise<ResultadoProceso> => {
  if ((correo.tamano ?? correo.raw.length) > MAX_BYTES_CORREO) return { accion: 'descartado', motivo: 'muy_grande' };
  const token = tokenDesdeDireccion(correo.para);
  if (!token) return { accion: 'descartado', motivo: 'direccion_invalida' };

  const mapa = await almacen.leer('correoTokens/' + token);
  const uid = mapa && typeof mapa.uid === 'string' ? mapa.uid : null;
  if (!uid) return { accion: 'descartado', motivo: 'direccion_desconocida' };

  const ajustes = await almacen.leer('users/' + uid + '/correoConfig/ajustes');
  if (!ajustes || ajustes.activa !== true) return { accion: 'descartado', motivo: 'funcion_apagada' };
  // Si el usuario regeneró su dirección, la anterior deja de servir.
  if (typeof ajustes.token === 'string' && ajustes.token !== token) return { accion: 'descartado', motivo: 'direccion_reemplazada' };

  const mime = leerMime(correo.raw);
  const from = cabecera(mime, 'from') || correo.de;
  const asunto = cabecera(mime, 'subject');
  const dominio = dominioDe(from);
  const texto = normalizarCuerpo(mime.cuerpo || '');
  const rutaAjustes = 'users/' + uid + '/correoConfig/ajustes';

  // Verificación de reenvío de Gmail: se guarda solo el código y el enlace.
  if (esVerificacionGmail(from, asunto)) {
    const v = extraerVerificacionGmail(asunto, (mime.textoPlano ?? '') + ' ' + (mime.html ?? ''));
    if (!v.codigo && !v.enlace) return { accion: 'descartado', motivo: 'verificacion_sin_datos' };
    await almacen.actualizarCampos(rutaAjustes, { verificacion: { proveedor: 'gmail', ...v, recibidoEn: ahora } });
    return { accion: 'verificacion', uid };
  }

  const auth = evaluarAutenticacion(
    mime.cabeceras.get('authentication-results') ?? [],
    mime.cabeceras.get('arc-authentication-results') ?? [],
    from,
  );
  if (!auth.ok) return { accion: 'descartado', motivo: 'remitente_no_autenticado:' + auth.motivo };

  const fechaCab = cabecera(mime, 'date');
  const fechaCorreo = fechaCab && isFinite(Date.parse(fechaCab)) ? new Date(fechaCab).toISOString() : ahora.toISOString();
  const lectura = leerCorreoBancario({ remitente: from, asunto, cuerpo: mime.cuerpo, fechaCorreo });

  if (lectura.estado === 'ignorado') {
    await almacen.actualizarCampos(rutaAjustes, { ultimoCorreoEn: ahora });
    return { accion: 'descartado', motivo: 'aviso_sin_movimiento' };
  }

  // ID determinista: Message-ID si existe; si no, huella del contenido. Un reenvío repetido no duplica.
  const messageId = (mime.cabeceras.get('message-id')?.[0] ?? '').trim();
  const id = 'm-' + await huella(uid + '|' + (messageId || dominio + '|' + asunto + '|' + texto));

  const expiraEn = new Date(ahora.getTime() + DIAS_VENCIMIENTO * 24 * 60 * 60 * 1000);
  const banco = bancoDelDominio(dominio);
  const base = {
    recibidoEn: ahora,
    expiraEn,
    remitenteDominio: dominio,
    ...(banco ? { banco: banco.banco } : {}),
  };

  let datos: Record<string, unknown>;
  let reconocido = false;
  let candidato = false;

  if (lectura.estado === 'reconocido') {
    const m = lectura.movimiento;
    reconocido = true;
    datos = {
      ...base,
      reconocido: true,
      pais: m.pais,
      banco: m.banco,
      plantilla: m.plantilla,
      tipo: m.tipo,
      subtipo: m.subtipo,
      monto: m.monto,
      moneda: m.moneda,
      descripcion: m.descripcion,
      fecha: m.fecha,
      hora: m.hora,
      ultimos4: m.ultimos4,
      marcas: m.marcas,
    };
  } else {
    if (!pareceAvisoFinanciero(dominio, asunto + ' ' + texto)) return { accion: 'descartado', motivo: 'no_es_aviso_financiero' };
    datos = {
      ...base,
      reconocido: false,
      pais: banco?.pais ?? paisPorTexto(asunto + ' ' + texto),
      fecha: fechaCorreo.slice(0, 10),
      marcas: [],
    };
    candidato = true;
  }

  const creado = await almacen.crearSiNoExiste('users/' + uid + '/correoPendientes/' + id, datos);

  if (candidato && creado) {
    // Formato candidato anonimizado: mismo esqueleto = mismo documento, con contador.
    const esqueleto = anonimizarFormato(asunto + ' || ' + texto);
    const fid = 'f-' + await huella(dominio + '|' + esqueleto);
    const ruta = 'correoFormatos/' + fid;
    const previo = await almacen.leer(ruta);
    if (previo) {
      await almacen.actualizarCampos(ruta, { veces: (typeof previo.veces === 'number' ? previo.veces : 1) + 1, ultimoEn: ahora });
    } else {
      await almacen.crearSiNoExiste(ruta, {
        dominio,
        esqueleto,
        pais: datos.pais,
        veces: 1,
        primeroEn: ahora,
        ultimoEn: ahora,
        estado: 'pendiente_revision',
      });
    }
  }

  await almacen.actualizarCampos(rutaAjustes, { ultimoCorreoEn: ahora });
  return { accion: 'pendiente', uid, id, reconocido, duplicado: !creado, candidato: candidato && creado };
};
