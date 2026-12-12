/**
 * Celular / Teléfono del perfil: limpieza y validación ligera para Colombia (+57) y Chile (+56).
 * Se aceptan espacios, guiones y paréntesis. Vacío = sin teléfono (válido).
 */
export type PaisTelefono = 'CO' | 'CL';

/** Deja solo dígitos y un «+» inicial. */
export const limpiarTelefono = (texto: string): string => {
  const t = (texto || '').trim();
  const mas = t.startsWith('+');
  return (mas ? '+' : '') + t.replace(/\D/g, '');
};

/**
 * Devuelve null si es válido, o un mensaje de error.
 * CO: 10 dígitos (celular empieza por 3) o fijo de 7 a 10 dígitos, con o sin +57.
 * CL: 9 dígitos (celular empieza por 9), con o sin +56. También fijos de 8 a 9 dígitos.
 */
export const errorTelefono = (texto: string, pais: PaisTelefono, idioma: 'ES' | 'EN' = 'ES'): string | null => {
  const limpio = limpiarTelefono(texto);
  if (!limpio) return null;
  const digitos = limpio.replace('+', '');
  const prefijo = pais === 'CL' ? '56' : '57';
  let nacional = digitos;
  if (limpio.startsWith('+')) {
    if (!digitos.startsWith(prefijo)) {
      return idioma === 'ES' ? 'Usa el prefijo +' + prefijo + ' o escribe el número sin prefijo.' : 'Use the +' + prefijo + ' prefix or enter the number without a prefix.';
    }
    nacional = digitos.slice(2);
  } else if (digitos.startsWith(prefijo) && digitos.length > (pais === 'CL' ? 9 : 10)) {
    nacional = digitos.slice(2);
  }
  const ok = pais === 'CL' ? nacional.length >= 8 && nacional.length <= 9 : nacional.length >= 7 && nacional.length <= 10;
  if (ok) return null;
  return pais === 'CL'
    ? (idioma === 'ES' ? 'Revisa el número: en Chile son 9 dígitos, por ejemplo +56 9 1234 5678.' : 'Check the number: in Chile it has 9 digits, e.g. +56 9 1234 5678.')
    : (idioma === 'ES' ? 'Revisa el número: en Colombia son 10 dígitos, por ejemplo +57 321 456 7890.' : 'Check the number: in Colombia it has 10 digits, e.g. +57 321 456 7890.');
};
