// Formatos candidatos anonimizados para que Prakash los revise a mano.
// Se reemplazan montos, fechas, horas, correos, enlaces, números de cuenta/tarjeta/documento y nombres
// por marcadores. No se guarda el correo original.

const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre';

/** Palabras que suelen preceder a un nombre en los avisos; lo que sigue se reemplaza hasta un corte. */
const ANTES_DE_NOMBRE = /(hola|estimad[oa](?:\(a\))?|apreciad[oa](?:\(a\))?|señor(?:\(a\))?|sr(?:\(a\))?\.?|cliente|persona que env[ií]a|persona que recibe|titular cuenta origen|nombre(?: de origen| de destino| destinatario| origen)?|destinatario|beneficiario|de parte de|nuestro(?:\(a\))? cliente(?: el sr\(a\))?)\s*[:,]?\s+/gi;

const CORTES = /(?:\s*:|,|\s+(?:te |le |ha |has |nos |envió|envio|RUT|Banco|Tipo|N[ºo°]|cuenta|en tu|hacia|conectada|<)|\.|!)/i;

const reemplazarNombres = (t: string): string => {
  let salida = '';
  let ultimo = 0;
  for (const m of t.matchAll(ANTES_DE_NOMBRE)) {
    const inicio = (m.index ?? 0) + m[0].length;
    const resto = t.slice(inicio);
    if (resto.startsWith('<')) continue;
    const corte = resto.search(CORTES);
    const fin = corte === -1 ? Math.min(resto.length, 60) : corte;
    if (fin <= 0) continue;
    salida += t.slice(ultimo, inicio) + '<NOMBRE>';
    ultimo = inicio + fin;
  }
  return salida + t.slice(ultimo);
};

export const anonimizarFormato = (texto: string, maxLargo = 1500): string => {
  let t = ' ' + texto.replace(/\s+/g, ' ').trim() + ' ';
  t = t.replace(/https?:\/\/\S+/gi, '<ENLACE>');
  t = t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<CORREO>');
  // Fechas antes que montos
  t = t.replace(/\b\d{4}[/-]\d{2}[/-]\d{2}\b/g, '<FECHA>');
  t = t.replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, '<FECHA>');
  t = t.replace(new RegExp('\\b\\d{1,2}\\s+de\\s+(' + MESES + ')(\\s+(de|del)\\s+\\d{4})?\\b', 'gi'), '<FECHA>');
  t = t.replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*([ap]\.?\s?m\.?)?/gi, '<HORA>');
  // Montos
  t = t.replace(/(COP|CLP|USD|US\$|\$)\s*\d[\d.,]*/gi, '$1<MONTO>');
  t = t.replace(/\b\d[\d.,]*\s*(COP|CLP|USD|dólares|dolares|pesos)\b/gi, '<MONTO> $1');
  // RUT chileno y documentos
  t = t.replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g, '<DOCUMENTO>');
  // Tarjetas enmascaradas y números largos
  t = t.replace(/[*xX]{2,}[\s*xX]*\d{2,4}\b/g, '<TARJETA>');
  t = t.replace(/\b\d{4,}\b/g, '<NUMERO>');
  t = t.replace(/(Bancolombia:\s*)(?!<)([^,:]{3,60}?),\s+(?=(?:transferiste|recibiste|pagaste|compraste|retiraste))/gi, '$1<NOMBRE>, ');
  t = t.replace(/((?:transferencia|pago|env[ií]o)\s+(?:de|a)\s+)(?!<)([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*){0,4})/g, '$1<NOMBRE>');
  t = t.replace(/((?:llave)\s+)(?!<)(\S+)/gi, '$1<LLAVE>');
  t = t.replace(/(\s(?:a|de)\s+)(?!<)([A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*(?:\s+[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.]*){1,4})(?=\s+(?:el|en tu|desde|por)\s)/g, '$1<NOMBRE>');
  t = reemplazarNombres(t);
  // Cualquier número restante de 2+ cifras
  t = t.replace(/\b\d{2,}\b/g, '<NUMERO>');
  return t.replace(/\s+/g, ' ').trim().slice(0, maxLargo);
};

/** Huella estable (SHA-256 hex, primeros 32) para IDs deterministas. */
export const huella = async (texto: string): Promise<string> => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
};
