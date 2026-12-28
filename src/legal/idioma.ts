import type { IdiomaLegal } from './versiones';

export const CLAVE_IDIOMA = 'findream_language';

export const leerIdiomaGuardado = (): IdiomaLegal => {
  try {
    const v = localStorage.getItem(CLAVE_IDIOMA);
    return v === 'EN' ? 'EN' : 'ES';
  } catch {
    return 'ES';
  }
};

export const guardarIdioma = (idioma: IdiomaLegal) => {
  try { localStorage.setItem(CLAVE_IDIOMA, idioma); } catch { /* sin almacenamiento */ }
};
