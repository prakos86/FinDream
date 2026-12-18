// Lectura mínima de correos MIME (texto plano y HTML) para el worker. Sin dependencias.

export interface CorreoMime {
  cabeceras: Map<string, string[]>;
  /** Mejor cuerpo disponible: texto plano si existe, si no HTML. */
  cuerpo: string;
  textoPlano?: string;
  html?: string;
}

const decodificarBytes = (bytes: Uint8Array, charset: string): string => {
  const cs = (charset || 'utf-8').toLowerCase().replace(/['"]/g, '');
  try {
    return new TextDecoder(cs === 'utf8' ? 'utf-8' : cs).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
};

const latin1 = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

export const decodificarQuotedPrintable = (s: string, charset = 'utf-8'): string => {
  const limpio = s.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < limpio.length; i++) {
    if (limpio[i] === '=' && /^[0-9a-f]{2}$/i.test(limpio.slice(i + 1, i + 3))) {
      bytes.push(parseInt(limpio.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const c = limpio.charCodeAt(i);
      if (c < 256) bytes.push(c);
      else for (const b of new TextEncoder().encode(limpio[i])) bytes.push(b);
    }
  }
  return decodificarBytes(new Uint8Array(bytes), charset);
};

export const decodificarBase64 = (s: string, charset = 'utf-8'): string => {
  const limpio = s.replace(/[^A-Za-z0-9+/=]/g, '');
  try {
    const bin = atob(limpio);
    return decodificarBytes(latin1(bin), charset);
  } catch {
    return s;
  }
};

/** Decodifica palabras codificadas en cabeceras (=?utf-8?B?...?=). */
export const decodificarPalabras = (s: string): string =>
  s.replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=\s*(?==\?|$)?/g, (_, cs, tipo, datos) =>
    tipo.toLowerCase() === 'b' ? decodificarBase64(datos, cs) : decodificarQuotedPrintable(datos.replace(/_/g, ' '), cs));

const separar = (raw: string): { cabecera: string; cuerpo: string } => {
  const m = raw.match(/\r?\n\r?\n/);
  if (!m || m.index === undefined) return { cabecera: raw, cuerpo: '' };
  return { cabecera: raw.slice(0, m.index), cuerpo: raw.slice(m.index + m[0].length) };
};

export const leerCabeceras = (bloque: string): Map<string, string[]> => {
  const mapa = new Map<string, string[]>();
  const lineas = bloque.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/);
  for (const l of lineas) {
    const i = l.indexOf(':');
    if (i <= 0) continue;
    const k = l.slice(0, i).trim().toLowerCase();
    const v = l.slice(i + 1).trim();
    mapa.set(k, [...(mapa.get(k) ?? []), v]);
  }
  return mapa;
};

const parametro = (valor: string, nombre: string): string | undefined => {
  const m = valor.match(new RegExp(nombre + '\\s*=\\s*("([^"]*)"|([^;\\s]+))', 'i'));
  return m ? (m[2] ?? m[3]) : undefined;
};

interface Parte { textoPlano?: string; html?: string }

const leerParte = (raw: string, profundidad: number): Parte => {
  if (profundidad > 8) return {};
  const { cabecera, cuerpo } = separar(raw);
  const h = leerCabeceras(cabecera);
  const tipo = (h.get('content-type')?.[0] ?? 'text/plain').toLowerCase();
  const cte = (h.get('content-transfer-encoding')?.[0] ?? '').toLowerCase();
  const disp = (h.get('content-disposition')?.[0] ?? '').toLowerCase();
  if (disp.startsWith('attachment')) return {};

  if (tipo.startsWith('multipart/')) {
    const boundary = parametro(h.get('content-type')![0], 'boundary');
    if (!boundary) return {};
    const trozos = cuerpo.split('--' + boundary);
    const partes = trozos.slice(1).filter(t => !t.startsWith('--')).map(t => leerParte(t.replace(/^\r?\n/, ''), profundidad + 1));
    const salida: Parte = {};
    for (const p of partes) {
      if (p.textoPlano && !salida.textoPlano) salida.textoPlano = p.textoPlano;
      if (p.html && !salida.html) salida.html = p.html;
    }
    return salida;
  }

  if (!tipo.startsWith('text/')) return {};
  const charset = parametro(tipo, 'charset') ?? 'utf-8';
  let texto: string;
  if (cte === 'quoted-printable') texto = decodificarQuotedPrintable(cuerpo, charset);
  else if (cte === 'base64') texto = decodificarBase64(cuerpo, charset);
  else texto = charset.toLowerCase() === 'utf-8' || charset.toLowerCase() === 'utf8' ? cuerpo : decodificarBytes(latin1(cuerpo), charset);
  return tipo.startsWith('text/html') ? { html: texto } : { textoPlano: texto };
};

export const leerMime = (raw: string): CorreoMime => {
  const { cabecera } = separar(raw);
  const cabeceras = leerCabeceras(cabecera);
  const p = leerParte(raw, 0);
  return {
    cabeceras,
    textoPlano: p.textoPlano,
    html: p.html,
    cuerpo: p.textoPlano && p.textoPlano.trim() ? p.textoPlano : (p.html ?? ''),
  };
};

export const cabecera = (m: CorreoMime, nombre: string): string =>
  decodificarPalabras((m.cabeceras.get(nombre.toLowerCase()) ?? []).join(' '));
