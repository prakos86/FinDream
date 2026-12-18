// Autenticación del remitente a partir de Authentication-Results (y ARC-Authentication-Results como respaldo).
//
// Un aviso reenviado por Gmail/Outlook suele llegar con SPF en fallo, porque el servidor que reenvía no está
// autorizado por el banco. DKIM sí sobrevive al reenvío si el contenido no cambia. Por eso:
// - Se acepta si DMARC = pass, o si hay un DKIM = pass firmado por el dominio del remitente (o un subdominio/padre).
// - SPF = pass solo cuenta si el dominio del sobre coincide con el del remitente.
// - Cualquier «fail» explícito de DMARC o DKIM alineado rechaza el correo.

export interface ResultadoAuth {
  ok: boolean;
  motivo: 'dmarc_pass' | 'dkim_alineado' | 'spf_alineado' | 'sin_autenticacion' | 'fallo_explicito' | 'sin_cabecera';
  dmarc?: string;
  dkim: string[];
  spf?: string;
}

const dominioDe = (correo: string): string => (correo.split('@')[1] ?? correo).toLowerCase().replace(/[>;].*$/, '').trim();

const relacionados = (a: string, b: string): boolean => {
  if (!a || !b) return false;
  return a === b || a.endsWith('.' + b) || b.endsWith('.' + a);
};

interface Parte { metodo: string; resultado: string; props: Record<string, string> }

export const leerAuthenticationResults = (valor: string): Parte[] => {
  const partes: Parte[] = [];
  // Quita comentarios (p. ej. «dkim=pass (2048-bit key)»).
  const limpio = valor.replace(/\([^)]*\)/g, ' ');
  for (const trozo of limpio.split(';').slice(1)) {
    const m = trozo.trim().match(/^([a-z]+)\s*=\s*([a-z]+)/i);
    if (!m) continue;
    const props: Record<string, string> = {};
    for (const p of trozo.matchAll(/([a-z]+\.[a-z-]+)\s*=\s*([^\s;]+)/gi)) props[p[1].toLowerCase()] = p[2].toLowerCase();
    partes.push({ metodo: m[1].toLowerCase(), resultado: m[2].toLowerCase(), props });
  }
  return partes;
};

export const evaluarAutenticacion = (
  cabecerasAuth: string[],
  cabecerasArc: string[],
  remitenteFrom: string,
): ResultadoAuth => {
  const dominio = dominioDe(remitenteFrom.includes('<') ? (remitenteFrom.match(/<([^>]+)>/)?.[1] ?? remitenteFrom) : remitenteFrom);
  const fuentes = cabecerasAuth.length ? cabecerasAuth : cabecerasArc;
  if (!fuentes.length) return { ok: false, motivo: 'sin_cabecera', dkim: [] };
  const partes = fuentes.flatMap(leerAuthenticationResults);

  const dmarc = partes.find(p => p.metodo === 'dmarc')?.resultado;
  const dkims = partes.filter(p => p.metodo === 'dkim');
  const spfParte = partes.find(p => p.metodo === 'spf');
  const resumen = { dmarc, dkim: dkims.map(d => d.resultado), spf: spfParte?.resultado };

  if (dmarc === 'pass') return { ok: true, motivo: 'dmarc_pass', ...resumen };

  const alineado = (d: Parte) => {
    const firma = d.props['header.d'] ?? (d.props['header.i'] ? dominioDe(d.props['header.i'].replace(/^@/, '')) : '');
    return relacionados(firma.replace(/^@/, ''), dominio);
  };
  if (dkims.some(d => d.resultado === 'pass' && alineado(d))) return { ok: true, motivo: 'dkim_alineado', ...resumen };

  if (spfParte?.resultado === 'pass') {
    const sobre = spfParte.props['smtp.mailfrom'] ?? spfParte.props['smtp.helo'] ?? '';
    if (relacionados(dominioDe(sobre), dominio)) return { ok: true, motivo: 'spf_alineado', ...resumen };
  }

  const fallo = dmarc === 'fail' || dkims.some(d => d.resultado === 'fail' && alineado(d));
  return { ok: false, motivo: fallo ? 'fallo_explicito' : 'sin_autenticacion', ...resumen };
};
