/**
 * Modelos de Gemini usados por todos los endpoints de IA.
 *
 * La clave gratuita de Google AI Studio (proyecto nuevo) ya no acepta
 * gemini-2.5-flash, gemini-2.5-flash-lite ni gemini-2.0-flash-lite
 * («no longer available to new users»). gemini-3.5-flash y
 * gemini-3.5-flash-lite sí funcionan con ella.
 *
 * Se pueden cambiar sin tocar código con las variables de entorno
 * GEMINI_MODEL (chat y extracción) y GEMINI_MODEL_LITE (tareas simples).
 */
import { ThinkingLevel } from '@google/genai';

export const MODELO_PRINCIPAL_POR_DEFECTO = 'gemini-3.5-flash';
export const MODELO_LITE_POR_DEFECTO = 'gemini-3.5-flash-lite';

const leerModelo = (nombre: string, porDefecto: string): string => {
  const valor = process.env[nombre]?.trim();
  return valor ? valor : porDefecto;
};

/** Chat (Finn) y extracción de documentos/video: necesitan más capacidad. */
export const modeloPrincipal = (): string => leerModelo('GEMINI_MODEL', MODELO_PRINCIPAL_POR_DEFECTO);

/** Tareas simples: categorizar, revisar gasto y recomendaciones. Usa menos tokens. */
export const modeloLite = (): string => leerModelo('GEMINI_MODEL_LITE', MODELO_LITE_POR_DEFECTO);

/**
 * Razonamiento mínimo para gastar menos tokens. Los tokens de «pensamiento»
 * cuentan como salida. En gemini-3.5-flash el valor por defecto gasta cientos
 * de tokens pensando incluso en tareas triviales; con MINIMAL baja a 0.
 * thinkingBudget: 0 es rechazado (400) por los modelos 3.5.
 */
export const PENSAMIENTO_MINIMO = { thinkingLevel: ThinkingLevel.MINIMAL } as const;
