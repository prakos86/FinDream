// Respuestas HTTP de las rutas /api/planes/*: errores del canje con su código y mensaje.
import type { ErrorCanje } from '../../../src/planes.js';

export const ESTADO_HTTP_CANJE: Record<ErrorCanje, number> = {
  CODIGO_NO_VALIDO: 404,
  CODIGO_VENCIDO: 410,
  CUPO_AGOTADO: 409,
  YA_USO_CODIGO: 409,
  PLAN_PAGO_ACTIVO: 409,
  SIN_PERFIL: 409,
};

export const MENSAJE_CANJE: Record<ErrorCanje, string> = {
  CODIGO_NO_VALIDO: 'Código no válido',
  CODIGO_VENCIDO: 'El código venció',
  CUPO_AGOTADO: 'El código ya alcanzó su cupo',
  YA_USO_CODIGO: 'Esta cuenta ya canjeó un código',
  PLAN_PAGO_ACTIVO: 'Ya tienes un plan de pago vigente',
  SIN_PERFIL: 'Tu perfil aún no está listo; inténtalo de nuevo en unos segundos',
};

/** Planes apagados: los códigos no hacen nada todavía. */
export const MENSAJE_PLANES_APAGADOS =
  'Los códigos se podrán usar más adelante, cuando lancemos los planes. No guardamos el código que escribiste. Por ahora FinDream es gratis.';
