// Cupo diario de IA por usuario (objetivo: costo cero; que una sola persona no agote la capa gratuita de Gemini).
// Se reserva ANTES de llamar a Gemini, con una transacción sobre usoIA/{uid}_{YYYY-MM-DD} (día de Bogotá). El cliente
// no puede leer ni escribir esa colección (ver firestore.rules). Convive con el límite de 10 minutos de security.ts.
export type GrupoIA = 'chat' | 'extraccion' | 'auxiliares';
export type RutaIA =
  | 'chat'
  | 'extract-document'
  | 'extract-video'
  | 'categorize'
  | 'review-expense'
  | 'recommend-goal'
  | 'recommend-custom-products';

/** Chat solo; extract-document y extract-video comparten cupo; el resto de rutas auxiliares comparten otro. */
export const GRUPO_DE_RUTA: Record<RutaIA, GrupoIA> = {
  chat: 'chat',
  'extract-document': 'extraccion',
  'extract-video': 'extraccion',
  categorize: 'auxiliares',
  'review-expense': 'auxiliares',
  'recommend-goal': 'auxiliares',
  'recommend-custom-products': 'auxiliares',
};

export const CUPOS_DEFECTO: Record<GrupoIA, number> = { chat: 15, extraccion: 3, auxiliares: 20 };
export const GRUPOS_IA: readonly GrupoIA[] = ['chat', 'extraccion', 'auxiliares'];

export const COLECCION_USO_IA = 'usoIA';
/** Documento de configuración con los topes por grupo: { chat, extraccion, auxiliares } (enteros >= 0). */
export const DOC_CUPOS_IA = 'config/cuposIA';
export const CODIGO_CUPO_DIARIO = 'cupo_diario';

/** Un mensaje por grupo: en importaciones o recomendaciones el usuario no estaba «preguntando» a Finn. */
export const MENSAJES_CUPO_DIARIO: Record<GrupoIA, { ES: string; EN: string }> = {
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
export const MENSAJE_CUPO_DIARIO = MENSAJES_CUPO_DIARIO.chat;

/** AAAA-MM-DD en hora de Bogotá (UTC-5, sin horario de verano): a medianoche de Bogotá empieza un día nuevo. */
export const fechaBogota = (d: Date): string => new Date(d.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const idDocUso = (uid: string, fecha: string): string => `${uid}_${fecha}`;

/** Topes efectivos: los del documento si son enteros >= 0; si no, los de por defecto. */
export const leerCupos = (config: unknown): Record<GrupoIA, number> => {
  const c = (config && typeof config === 'object' ? config : {}) as Record<string, unknown>;
  const r = { ...CUPOS_DEFECTO };
  for (const g of GRUPOS_IA) {
    const v = c[g];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) r[g] = v;
  }
  return r;
};

export interface TokensIA {
  prompt: number;
  salida: number;
  pensamiento: number;
  total: number;
}

/** usageMetadata de @google/genai -> contadores (ignora lo que no sea un número finito). */
export const tokensDeUso = (u: unknown): TokensIA | null => {
  if (!u || typeof u !== 'object') return null;
  const m = u as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const t: TokensIA = {
    prompt: n(m.promptTokenCount),
    salida: n(m.candidatesTokenCount),
    pensamiento: n(m.thoughtsTokenCount),
    total: n(m.totalTokenCount),
  };
  if (!t.total) t.total = t.prompt + t.salida + t.pensamiento;
  return t.total > 0 ? t : null;
};

export interface ResultadoReserva {
  ok: boolean;
  /** Usos del grupo tras reservar (o los que ya había si no se pudo). */
  usado: number;
}

export interface AlmacenCupo {
  cupos(): Promise<Record<GrupoIA, number>>;
  /** Transacción: si usos[grupo] < cupo suma 1 (y 1 a la ruta) y devuelve ok. */
  reservar(uid: string, fecha: string, grupo: GrupoIA, ruta: RutaIA, cupo: number): Promise<ResultadoReserva>;
  /** Devuelve una reserva cuando la llamada a Gemini falló (best-effort). */
  liberar(uid: string, fecha: string, grupo: GrupoIA, ruta: RutaIA): Promise<void>;
  /** Suma los tokens de una llamada al documento del día. */
  registrarTokens(uid: string, fecha: string, grupo: GrupoIA, ruta: RutaIA, tokens: TokensIA): Promise<void>;
}

// ---- Respaldo en memoria (previews sin credenciales, o si Firestore falla) ----
// Es por instancia y se pierde en un cold start: freno aproximado, no garantía.
const memoria = new Map<string, number>();
export const _vaciarMemoriaCupo = () => memoria.clear();
const claveMem = (uid: string, fecha: string, grupo: GrupoIA) => `${fecha}|${uid}|${grupo}`;

export const almacenEnMemoria = (cupos: Record<GrupoIA, number> = CUPOS_DEFECTO): AlmacenCupo => ({
  cupos: async () => cupos,
  reservar: async (uid, fecha, grupo, _ruta, cupo) => {
    if (memoria.size > 5000) {
      for (const k of memoria.keys()) if (!k.startsWith(fecha)) memoria.delete(k);
    }
    const k = claveMem(uid, fecha, grupo);
    const usado = memoria.get(k) ?? 0;
    if (usado >= cupo) return { ok: false, usado };
    memoria.set(k, usado + 1);
    return { ok: true, usado: usado + 1 };
  },
  liberar: async (uid, fecha, grupo) => {
    const k = claveMem(uid, fecha, grupo);
    const usado = memoria.get(k) ?? 0;
    if (usado > 0) memoria.set(k, usado - 1);
  },
  registrarTokens: async () => {},
});

export interface ReservaIA {
  grupo: GrupoIA;
  /** Anota los tokens de la respuesta (response.usageMetadata). Nunca lanza. */
  registrar(usageMetadata: unknown): Promise<void>;
  /** Devuelve la reserva si Gemini falló. Nunca lanza. */
  liberar(): Promise<void>;
}

interface ResLike {
  status(code: number): ResLike;
  json(body: any): any;
}

export interface DepsCupo {
  /** Almacén real de Firestore, o null si el entorno no tiene credenciales. */
  almacen: () => Promise<AlmacenCupo | null>;
  ahora: () => Date;
  /** Si es true y el almacén falla, se responde 503 en vez de usar el respaldo en memoria. */
  fallaCerrada: boolean;
}

/**
 * Reserva una llamada de IA para el usuario. Devuelve la reserva, o null si ya respondió:
 * 429 { code: 'cupo_diario' } cuando se llegó al tope del día (con mensaje en ES y EN).
 * Si Firestore no está disponible se usa el respaldo en memoria con los topes por defecto.
 */
export const reservarCupoIA = async (
  uid: string,
  ruta: RutaIA,
  res: ResLike,
  deps: DepsCupo
): Promise<ReservaIA | null> => {
  const grupo = GRUPO_DE_RUTA[ruta];
  const fecha = fechaBogota(deps.ahora());
  let almacen: AlmacenCupo;
  let cupo: number;
  let r: ResultadoReserva;
  try {
    const real = await deps.almacen();
    almacen = real ?? almacenEnMemoria();
    cupo = (await almacen.cupos())[grupo];
    r = await almacen.reservar(uid, fecha, grupo, ruta, cupo);
  } catch (e: any) {
    console.error('[cupo-ia] Firestore no disponible:', e?.message ?? e);
    if (deps.fallaCerrada) {
      res.status(503).json({ error: 'Servicio de IA no disponible por ahora. Inténtalo en unos minutos.', code: 'cupo_no_disponible' });
      return null;
    }
    almacen = almacenEnMemoria();
    cupo = CUPOS_DEFECTO[grupo];
    r = await almacen.reservar(uid, fecha, grupo, ruta, cupo);
  }
  if (!r.ok) {
    res.status(429).json({
      error: MENSAJES_CUPO_DIARIO[grupo].ES,
      mensaje: MENSAJES_CUPO_DIARIO[grupo],
      code: CODIGO_CUPO_DIARIO,
      grupo,
      limite: cupo,
      usado: r.usado,
    });
    return null;
  }
  return {
    grupo,
    registrar: async usageMetadata => {
      const t = tokensDeUso(usageMetadata);
      if (!t) return;
      try { await almacen.registrarTokens(uid, fecha, grupo, ruta, t); }
      catch (e: any) { console.warn('[cupo-ia] no se pudieron registrar los tokens', e?.message ?? e); }
    },
    liberar: async () => {
      try { await almacen.liberar(uid, fecha, grupo, ruta); }
      catch (e: any) { console.warn('[cupo-ia] no se pudo liberar la reserva', e?.message ?? e); }
    },
  };
};
