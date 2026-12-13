/**
 * Celular / Teléfono del perfil (UX PR #49, ronda 3).
 * Se aceptan espacios, guiones, puntos y paréntesis. Vacío = sin teléfono (válido).
 * Cualquier letra u otro símbolo se rechaza.
 */
export type PaisTelefono = 'CO' | 'CL';

const SEPARADORES = /[\s\-().]/g;

/** Deja solo dígitos y un «+» inicial, quitando separadores. */
export const limpiarTelefono = (texto: string): string => {
  const t = (texto || '').trim().replace(SEPARADORES, '');
  return t;
};

/**
 * Devuelve null si es válido, o un mensaje de error.
 * CO: celular de exactamente 10 dígitos que empieza por 3, o fijo de exactamente 7 dígitos; con o sin +57.
 * CL: celular de exactamente 9 dígitos que empieza por 9; con o sin +56.
 */
export const errorTelefono = (texto: string, pais: PaisTelefono, idioma: 'ES' | 'EN' = 'ES'): string | null => {
  const es = idioma !== 'EN';
  const limpio = limpiarTelefono(texto);
  if (!limpio) return null;
  const caracteresOk = /^\+?\d+$/.test(limpio);
  const prefijo = pais === 'CL' ? '56' : '57';
  const mensaje = pais === 'CL'
    ? (es ? 'Revisa el número: en Chile son 9 dígitos y empieza por 9, por ejemplo +56 9 1234 5678.' : 'Check the number: in Chile it has 9 digits and starts with 9, e.g. +56 9 1234 5678.')
    : (es ? 'Revisa el número: en Colombia son 10 dígitos empezando por 3 (celular) o 7 dígitos (fijo), por ejemplo +57 321 456 7890.' : 'Check the number: in Colombia it has 10 digits starting with 3 (mobile) or 7 digits (landline), e.g. +57 321 456 7890.');
  if (!caracteresOk) {
    return (es ? 'Usa solo números' : 'Use digits only') + (es ? '. ' : '. ') + mensaje;
  }
  let digitos = limpio;
  if (digitos.startsWith('+')) {
    if (!digitos.startsWith('+' + prefijo)) {
      return es ? 'Usa el prefijo +' + prefijo + ' o escribe el número sin prefijo.' : 'Use the +' + prefijo + ' prefix or enter the number without a prefix.';
    }
    digitos = digitos.slice(3);
  } else if (digitos.startsWith(prefijo) && digitos.length === (pais === 'CL' ? 11 : 12)) {
    // prefijo escrito sin «+», p. ej. 57 321 456 7890
    digitos = digitos.slice(2);
  } else if (pais === 'CO' && digitos.startsWith(prefijo) && digitos.length === 9) {
    digitos = digitos.slice(2);
  }
  const ok = pais === 'CL'
    ? /^9\d{8}$/.test(digitos)
    : /^3\d{9}$/.test(digitos) || /^\d{7}$/.test(digitos);
  return ok ? null : mensaje;
};
