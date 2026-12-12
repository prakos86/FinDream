/** Correo con forma razonable (algo@dominio.tld), sin espacios. Para validar antes de llamar a Firebase. */
export const correoValido = (correo: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((correo || '').trim());

/** Campos del registro / inicio de sesión al abrir cada modo: siempre vacíos (el correo de un modo no pasa al otro). */
export const camposAuthVacios = () => ({ nombre: '', correo: '', celular: '', contrasena: '' });
