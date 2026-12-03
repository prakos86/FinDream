/** Correo con forma razonable (algo@dominio.tld), sin espacios. Para validar antes de llamar a Firebase. */
export const correoValido = (correo: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((correo || '').trim());
