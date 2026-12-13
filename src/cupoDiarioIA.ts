// Cupo diario de IA (lado cliente): reconoce la respuesta 429 { code: 'cupo_diario' } de /api/gemini/* y da el mensaje
// en el idioma de la app, según el grupo que envía el servidor (chat, extraccion, auxiliares).
// El tope lo aplica el servidor (api/_lib/cupoDiario.ts).

export const CODIGO_CUPO_DIARIO = 'cupo_diario';

export type GrupoCupo = 'chat' | 'extraccion' | 'auxiliares';

export const MENSAJES_CUPO_DIARIO: Record<GrupoCupo, { ES: string; EN: string }> = {
  chat: {
    ES: 'Llegaste al límite diario de respuestas de Finn. Podrás volver a preguntarle mañana. Mientras tanto, puedes seguir registrando tus movimientos y sueños.',
    EN: "You've reached Finn's daily response limit. You can ask again tomorrow. Meanwhile, you can keep logging your transactions and dreams.",
  },
  extraccion: {
    ES: 'Llegaste al límite diario de importaciones con IA. Podrás volver a importar mañana. Mientras tanto, puedes agregar tus movimientos a mano.',
    EN: "You've reached today's limit for AI imports. You can import again tomorrow. Meanwhile, you can add your transactions manually.",
  },
  auxiliares: {
    ES: 'Llegaste al límite diario de recomendaciones con IA. Podrás volver a pedirlas mañana.',
    EN: "You've reached today's limit for AI recommendations. You can ask for them again tomorrow.",
  },
};

/** Compatibilidad: el texto del chat. */
export const MENSAJE_CUPO_DIARIO_ES = MENSAJES_CUPO_DIARIO.chat.ES;
export const MENSAJE_CUPO_DIARIO_EN = MENSAJES_CUPO_DIARIO.chat.EN;

const esGrupo = (g: unknown): g is GrupoCupo => g === 'chat' || g === 'extraccion' || g === 'auxiliares';

export const mensajeCupoDiario = (idioma: string, grupo: GrupoCupo = 'chat'): string =>
  MENSAJES_CUPO_DIARIO[esGrupo(grupo) ? grupo : 'chat'][idioma === 'EN' ? 'EN' : 'ES'];

/**
 * Si la respuesta es el 429 de cupo diario, devuelve su grupo (el del servidor, o `porDefecto` si no viene).
 * Si no lo es, null. No consume el cuerpo (lee una copia) y nunca lanza.
 */
export const grupoCupoDiario = async (res: Response, porDefecto: GrupoCupo): Promise<GrupoCupo | null> => {
  if (res.status !== 429) return null;
  try {
    const data = await res.clone().json();
    if (data?.code !== CODIGO_CUPO_DIARIO) return null;
    return esGrupo(data?.grupo) ? data.grupo : porDefecto;
  } catch {
    return null;
  }
};

/** true si la respuesta es el 429 de cupo diario. */
export const esRespuestaCupoDiario = async (res: Response): Promise<boolean> =>
  (await grupoCupoDiario(res, 'chat')) !== null;

/** Error del tope diario; lleva el grupo para traducirlo al mostrarlo. */
export class ErrorCupoDiario extends Error {
  readonly esCupoDiario = true;
  readonly grupo: GrupoCupo;
  constructor(idioma: string, grupo: GrupoCupo = 'chat') {
    super(mensajeCupoDiario(idioma, grupo));
    this.name = 'ErrorCupoDiario';
    this.grupo = grupo;
  }
}

export const esErrorCupoDiario = (e: unknown): e is ErrorCupoDiario =>
  Boolean(e && typeof e === 'object' && (e as { esCupoDiario?: unknown }).esCupoDiario === true);

/** Grupo de un error de tope diario (chat si no lo trae). */
export const grupoDeErrorCupo = (e: unknown): GrupoCupo =>
  esErrorCupoDiario(e) && esGrupo((e as ErrorCupoDiario).grupo) ? (e as ErrorCupoDiario).grupo : 'chat';

/** Si un texto guardado es alguno de los mensajes del tope (en cualquier idioma), devuelve su grupo. */
export const grupoDeTextoCupo = (texto: unknown): GrupoCupo | null => {
  if (typeof texto !== 'string') return null;
  const t = texto.trim();
  for (const g of ['chat', 'extraccion', 'auxiliares'] as GrupoCupo[]) {
    if (t === MENSAJES_CUPO_DIARIO[g].ES || t === MENSAJES_CUPO_DIARIO[g].EN) return g;
  }
  // Textos anteriores del mismo aviso
  if (t === 'Llegaste al límite de Finn por hoy, vuelve mañana.' || t === "You've reached Finn's limit for today, come back tomorrow."
    || t === "You've reached Finn's daily limit. You can ask again tomorrow. Meanwhile, you can keep logging your transactions and dreams.") return 'chat';
  return null;
};

/**
 * Día calendario en Bogotá (YYYY-MM-DD), el mismo corte que usa el contador del servidor.
 */
const diaBogota = (fecha: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha);

/**
 * Chat: decide si se debe añadir la burbuja de tope diario.
 * En el flujo real el mensaje del usuario se agrega antes de la respuesta, así que la última
 * burbuja NO es el aviso anterior. Se recorre todo el historial: si ya hay un aviso de tope del
 * mismo grupo con fecha de hoy (Bogotá), no se añade otro. Si el aviso es de un día anterior,
 * sí se muestra de nuevo.
 */
export const debeAgregarAvisoCupo = (
  mensajes: ReadonlyArray<{ sender?: string; text?: string; cupoGrupo?: string; timestamp?: string }>,
  grupo: GrupoCupo,
  ahora: Date = new Date(),
): boolean => {
  const hoy = diaBogota(ahora);
  return !mensajes.some(m => {
    if (!m || m.sender !== 'model') return false;
    const g = (esGrupo(m.cupoGrupo) ? m.cupoGrupo : null) || grupoDeTextoCupo(m.text);
    if (g !== grupo) return false;
    const t = m.timestamp ? new Date(m.timestamp) : null;
    return !t || Number.isNaN(t.getTime()) || diaBogota(t) === hoy;
  });
};
