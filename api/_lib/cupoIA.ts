/**
 * Detecta cuando Gemini rechaza una llamada por cupo agotado (plan gratuito o límite de uso).
 * Así el endpoint responde con un mensaje claro en vez de un error técnico.
 */
export const MENSAJE_CUPO_IA =
  'Se agotó el uso gratuito de IA por ahora. Inténtalo más tarde o mañana.';

export const esCupoIAAgotado = (error: any): boolean => {
  const status = error?.status ?? error?.code ?? error?.error?.code;
  if (status === 429) return true;
  const texto = `${error?.message ?? ''} ${error?.error?.status ?? ''}`.toUpperCase();
  return texto.includes('RESOURCE_EXHAUSTED') || texto.includes('QUOTA');
};
