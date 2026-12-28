import type { IdiomaLegal } from './versiones';

export const RUTAS_LEGALES = ['/terminos', '/privacidad', '/terms', '/privacy'] as const;
export type RutaLegal = (typeof RUTAS_LEGALES)[number];

export const esRutaLegal = (pathname: string): boolean => {
  const p = (pathname || '/').replace(/\/+$/, '') || '/';
  return (RUTAS_LEGALES as readonly string[]).includes(p);
};

export const documentoDeRuta = (pathname: string): 'terminos' | 'privacidad' => {
  const p = (pathname || '/').replace(/\/+$/, '') || '/';
  return p === '/privacidad' || p === '/privacy' ? 'privacidad' : 'terminos';
};

export const idiomaDeRutaLegal = (pathname: string, fallback: IdiomaLegal = 'ES'): IdiomaLegal => {
  const p = (pathname || '/').replace(/\/+$/, '') || '/';
  if (p === '/terms' || p === '/privacy') return 'EN';
  if (p === '/terminos' || p === '/privacidad') return 'ES';
  return fallback;
};

export const rutaTerminos = (idioma: IdiomaLegal): string => (idioma === 'EN' ? '/terms' : '/terminos');
export const rutaPrivacidad = (idioma: IdiomaLegal): string => (idioma === 'EN' ? '/privacy' : '/privacidad');
