/** Versiones vigentes de los textos legales. Subir solo cuando el cambio sea importante. */
export const TERMINOS_VERSION = 'v1.0';
export const PRIVACIDAD_VERSION = 'v1.0';
export const IA_CONSENT_VERSION = 'v1.0';
export const CORREO_CONSENT_VERSION = 'v1.0';

export const CONTACTO_PRIVACIDAD = 'privacidad@findream.app';

export type IdiomaLegal = 'ES' | 'EN';
export type PaisLegal = 'CO' | 'CL';
export type MetodoConsentimiento = 'registro_email' | 'registro_google' | 'usuario_existente' | 'reaceptacion';
export type TipoConsentimiento = 'legal' | 'iaFinn' | 'correoBancario' | 'push';

export const METODOS_CONSENTIMIENTO: MetodoConsentimiento[] = [
  'registro_email',
  'registro_google',
  'usuario_existente',
  'reaceptacion',
];
