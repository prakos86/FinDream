// Cupo diario de IA (lado cliente): reconoce la respuesta 429 { code: 'cupo_diario' } de /api/gemini/* y da el mensaje
// en el idioma de la app. El tope lo aplica el servidor (api/_lib/cupoDiario.ts).

export const CODIGO_CUPO_DIARIO = 'cupo_diario';

export const MENSAJE_CUPO_DIARIO_ES = 'Llegaste al límite diario de respuestas de Finn. Podrás volver a preguntarle mañana. Mientras tanto, puedes seguir registrando tus movimientos y sueños.';
export const MENSAJE_CUPO_DIARIO_EN = "You've reached Finn's daily limit. You can ask again tomorrow. Meanwhile, you can keep logging your transactions and dreams.";

export const mensajeCupoDiario = (idioma: string): string =>
  idioma === 'EN' ? MENSAJE_CUPO_DIARIO_EN : MENSAJE_CUPO_DIARIO_ES;

/** true si la respuesta es el 429 de cupo diario. No consume el cuerpo (lee una copia) y nunca lanza. */
export const esRespuestaCupoDiario = async (res: Response): Promise<boolean> => {
  if (res.status !== 429) return false;
  try {
    const data = await res.clone().json();
    return data?.code === CODIGO_CUPO_DIARIO;
  } catch {
    return false;
  }
};

/** Error con el mensaje ya traducido; `esCupoDiario` permite distinguirlo en un catch. */
export class ErrorCupoDiario extends Error {
  readonly esCupoDiario = true;
  constructor(idioma: string) {
    super(mensajeCupoDiario(idioma));
    this.name = 'ErrorCupoDiario';
  }
}

export const esErrorCupoDiario = (e: unknown): e is ErrorCupoDiario =>
  Boolean(e && typeof e === 'object' && (e as { esCupoDiario?: unknown }).esCupoDiario === true);
