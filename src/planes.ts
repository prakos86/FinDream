// Planes y prueba de FinDream: precios de lista, estado del plan y validación del canje de códigos.
// Lógica pura y sin dependencias de Firebase: la usan el cliente (pantalla de planes, banner) y el
// servidor (api/planes/*). El estado del plan solo lo escribe el servidor (ver firestore.rules).
import { formatearNumero } from './formatoMoneda.js';

export type Plan = 'prueba' | 'familia' | 'mensual' | 'trimestral' | 'anual';
export type PlanPago = 'mensual' | 'trimestral' | 'anual';
export type PaisPlan = 'CO' | 'CL';

export const PLANES: readonly Plan[] = ['prueba', 'familia', 'mensual', 'trimestral', 'anual'];
export const PLANES_PAGO: readonly PlanPago[] = ['mensual', 'trimestral', 'anual'];

/** Campos de users/{uid} que solo escribe el servidor (las reglas de Firestore los protegen). */
export const CAMPOS_PLAN = ['plan', 'planHasta', 'codigoCanjeado'] as const;

/** Copia sin los campos del plan: el cliente nunca los envía (las reglas los rechazan). */
export const sinCamposDePlan = <T extends Record<string, any>>(obj: T): T => {
  const copia: Record<string, any> = { ...obj };
  for (const c of CAMPOS_PLAN) delete copia[c];
  return copia as T;
};

/** Campos de datos que se bloquean en solo lectura (viven en users/{uid} y en users/{uid}/paises/*). */
export const CAMPOS_DATOS_BLOQUEABLES = ['transacciones', 'suenos', 'gastosRecurrentes'] as const;

/** Colección y documento de la configuración (los interruptores viven en config/planes). */
export const DOC_CONFIG_PLANES = ['config', 'planes'] as const;

/**
 * Interruptor general de planes: config/planes.activos (se lee en el SERVIDOR; el cliente se entera por /api/planes/estado).
 * Valor por defecto: APAGADO. Apagado, todos tienen acceso completo (nunca solo lectura), no hay prueba ni contador,
 * no se muestran planes ni precios, y los códigos no suman ni consumen usos. Para encenderlo hace falta escribir
 * config/planes.activos = true (script del administrador); no se necesita un despliegue.
 */
export const PLANES_ACTIVOS_DEFECTO = false;

export const MESES_PRUEBA = 1;
export const CODIGO_DEFECTO = 'FAMILIA3';
export const MESES_CODIGO_DEFECTO = 3;
/** Días antes del fin en que se avisa que la prueba se acaba. */
export const DIAS_AVISO_FIN = 7;
/** Una cuenta cuyo documento se creó hace menos que esto es «nueva»: su mes cuenta desde la creación. */
export const VENTANA_CUENTA_NUEVA_MS = 24 * 60 * 60 * 1000;
export const MS_DIA = 24 * 60 * 60 * 1000;

export const MESES_PLAN: Record<PlanPago, number> = { mensual: 1, trimestral: 3, anual: 12 };

/** Precios de lista por país (los mismos que verá el usuario; el cobro llegará con la pasarela). */
export const PRECIOS_LISTA: Record<PaisPlan, { moneda: 'COP' | 'CLP'; mensual: number; trimestral: number; anual: number }> = {
  CO: { moneda: 'COP', mensual: 11900, trimestral: 29900, anual: 99900 },
  CL: { moneda: 'CLP', mensual: 3490, trimestral: 8990, anual: 29990 },
};

export interface OfertaPlan {
  plan: PlanPago;
  meses: number;
  moneda: 'COP' | 'CLP';
  precio: number;
  /** Equivalente por mes, redondeado al peso. */
  porMes: number;
  /** Ahorro frente a pagar mes a mes, en % redondeado al entero (0 para el mensual). */
  ahorroPct: number;
  /** Ahorro frente a pagar mes a mes, en pesos. */
  ahorroMonto: number;
}

/** Ofertas de un país con el equivalente por mes y el ahorro calculados (no escritos a mano). */
export const ofertasDePais = (pais: PaisPlan): OfertaPlan[] => {
  const lista = PRECIOS_LISTA[pais] ?? PRECIOS_LISTA.CO;
  return PLANES_PAGO.map(plan => {
    const meses = MESES_PLAN[plan];
    const precio = lista[plan];
    const sinDescuento = lista.mensual * meses;
    const ahorroMonto = Math.max(0, sinDescuento - precio);
    return {
      plan,
      meses,
      moneda: lista.moneda,
      precio,
      porMes: Math.round(precio / meses),
      ahorroPct: Math.round((ahorroMonto / sinDescuento) * 100),
      ahorroMonto,
    };
  });
};

/** «COP 11.900» / «CLP 3.490». */
export const formatearPrecio = (moneda: string, monto: number): string => `${moneda} ${formatearNumero(monto)}`;

// ---------- Fechas ----------

/** Suma meses de calendario (en UTC); si el día no existe en el mes destino, usa el último (31 ene + 1 mes = 28/29 feb). */
export const agregarMeses = (fecha: Date, meses: number): Date => {
  const y = fecha.getUTCFullYear();
  const m = fecha.getUTCMonth() + meses;
  const ultimoDia = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    y, m, Math.min(fecha.getUTCDate(), ultimoDia),
    fecha.getUTCHours(), fecha.getUTCMinutes(), fecha.getUTCSeconds(), fecha.getUTCMilliseconds()
  ));
};

/** Convierte lo que devuelve Firestore o la API (Timestamp, {seconds}, ISO, ms, Date) en Date; null si no es una fecha. */
export const aFecha = (v: unknown): Date | null => {
  if (v == null) return null;
  let d: Date | null = null;
  if (v instanceof Date) d = v;
  else if (typeof v === 'string' || typeof v === 'number') d = new Date(v);
  else if (typeof v === 'object') {
    const o = v as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof o.toDate === 'function') d = o.toDate();
    else if (typeof o.seconds === 'number') d = new Date(o.seconds * 1000);
    else if (typeof o._seconds === 'number') d = new Date(o._seconds * 1000);
  }
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

// ---------- Estado del plan ----------

export interface CamposPlan {
  plan?: unknown;
  planHasta?: unknown;
  codigoCanjeado?: unknown;
}

export interface PlanValido {
  plan: Plan;
  planHasta: Date;
  codigoCanjeado: string | null;
}

/** Los campos del plan tal como están guardados, o null si faltan o están mal formados. */
export const planValido = (c: CamposPlan | null | undefined): PlanValido | null => {
  if (!c || typeof c.plan !== 'string' || !(PLANES as readonly string[]).includes(c.plan)) return null;
  const planHasta = aFecha(c.planHasta);
  if (!planHasta) return null;
  const codigo = typeof c.codigoCanjeado === 'string' && c.codigoCanjeado.trim() ? c.codigoCanjeado.trim() : null;
  return { plan: c.plan as Plan, planHasta, codigoCanjeado: codigo };
};

/** Mismos plan, fecha y código (para no renderizar de nuevo cuando llega el mismo documento). */
export const mismosCamposPlan = (a: CamposPlan | null | undefined, b: CamposPlan | null | undefined): boolean => {
  const x = planValido(a);
  const y = planValido(b);
  if (!x || !y) return !x && !y;
  return x.plan === y.plan && x.planHasta.getTime() === y.planHasta.getTime() && x.codigoCanjeado === y.codigoCanjeado;
};

export interface EstadoPlan {
  /** false = el plan aún no se ha leído o no está iniciado (no se bloquea nada). */
  conPlan: boolean;
  plan: Plan | null;
  planHasta: Date | null;
  /** Días que faltan: diferencia de fechas de calendario en hora de Bogotá (hoy → fecha de fin), mínimo 1 mientras no venza; 0 si ya venció. */
  diasRestantes: number | null;
  vencido: boolean;
  /** Quedan DIAS_AVISO_FIN días o menos y todavía no venció. */
  porVencer: boolean;
  /** Interruptor global de solo lectura (config/planes.soloLectura). */
  soloLecturaActivo: boolean;
  /** Solo lectura efectiva: el interruptor está encendido Y el plan venció. */
  bloqueaEscritura: boolean;
}

/** Número de día de calendario en hora de Bogotá (UTC-5, sin horario de verano). */
export const diaBogota = (d: Date): number => Math.floor((d.getTime() - 5 * 60 * 60 * 1000) / MS_DIA);

export const estadoDelPlan = (c: CamposPlan | null | undefined, ahora: Date, soloLecturaActivo = false): EstadoPlan => {
  const v = planValido(c);
  if (!v) {
    return { conPlan: false, plan: null, planHasta: null, diasRestantes: null, vencido: false, porVencer: false, soloLecturaActivo, bloqueaEscritura: false };
  }
  const restanteMs = v.planHasta.getTime() - ahora.getTime();
  const vencido = restanteMs <= 0;
  // Días de calendario (Bogotá), no ceil de milisegundos: así «31 días» no salta a 32 según la hora.
  const diasRestantes = vencido ? 0 : Math.max(1, diaBogota(v.planHasta) - diaBogota(ahora));
  return {
    conPlan: true,
    plan: v.plan,
    planHasta: v.planHasta,
    diasRestantes,
    vencido,
    porVencer: !vencido && diasRestantes <= DIAS_AVISO_FIN,
    soloLecturaActivo,
    bloqueaEscritura: soloLecturaActivo && vencido,
  };
};

/**
 * Prueba de una cuenta que aún no tiene plan. Cuenta nueva (su documento se creó hace menos de 24 h):
 * 1 mes desde la creación. Cuenta existente: 1 mes desde ahora, que es la primera vez que el servidor la ve
 * tras el lanzamiento (nadie pierde días por no haber entrado).
 */
export const pruebaInicial = (creadoEn: Date | null, ahora: Date): { plan: 'prueba'; planHasta: Date } => {
  const esNueva = creadoEn != null
    && creadoEn.getTime() <= ahora.getTime() + 60_000
    && ahora.getTime() - creadoEn.getTime() < VENTANA_CUENTA_NUEVA_MS;
  return { plan: 'prueba', planHasta: agregarMeses(esNueva ? creadoEn! : ahora, MESES_PRUEBA) };
};

// ---------- Códigos ----------

/** Mayúsculas y sin espacios; null si no tiene la forma de un código (3 a 32: letras, números, - y _). */
export const normalizarCodigo = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const c = raw.replace(/\s+/g, '').toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(c) ? c : null;
};

/** Documento codigos/{CODIGO}. */
export interface DocCodigo {
  activo?: unknown;
  meses?: unknown;
  cupoMax?: unknown;
  usos?: unknown;
  venceEl?: unknown;
}

export type ErrorCanje =
  | 'CODIGO_NO_VALIDO'
  | 'CODIGO_VENCIDO'
  | 'CUPO_AGOTADO'
  | 'YA_USO_CODIGO'
  | 'PLAN_PAGO_ACTIVO'
  | 'SIN_PERFIL';

export type ResultadoCanje =
  | { ok: true; meses: number; planHasta: Date; usos: number }
  | { ok: false; error: ErrorCanje };

const MAX_MESES_CODIGO = 24;

/**
 * Valida un canje con los datos ya leídos (dentro de la transacción del servidor):
 * el código existe y está activo, no venció, hay cupo, la cuenta no usó un código antes
 * y no tiene un plan de pago vigente. Los meses se SUMAN al plan actual si todavía no venció (se cuentan desde
 * planHasta); si ya venció o no hay plan, cuentan desde ahora. Así el mes de prueba y FAMILIA3 se acumulan (4 meses).
 */
export const validarCanje = (entrada: {
  codigo: DocCodigo | null | undefined;
  actual: PlanValido | null;
  ahora: Date;
}): ResultadoCanje => {
  const { codigo, actual, ahora } = entrada;
  if (!codigo || codigo.activo !== true) return { ok: false, error: 'CODIGO_NO_VALIDO' };
  const meses = codigo.meses;
  if (typeof meses !== 'number' || !Number.isInteger(meses) || meses < 1 || meses > MAX_MESES_CODIGO) {
    return { ok: false, error: 'CODIGO_NO_VALIDO' };
  }
  if (codigo.venceEl != null) {
    const vence = aFecha(codigo.venceEl);
    if (!vence || vence.getTime() <= ahora.getTime()) return { ok: false, error: 'CODIGO_VENCIDO' };
  }
  if (actual?.codigoCanjeado) return { ok: false, error: 'YA_USO_CODIGO' };
  const usos = typeof codigo.usos === 'number' && Number.isFinite(codigo.usos) && codigo.usos > 0 ? Math.floor(codigo.usos) : 0;
  if (codigo.cupoMax != null) {
    const cupo = codigo.cupoMax;
    if (typeof cupo !== 'number' || !Number.isFinite(cupo) || usos >= cupo) return { ok: false, error: 'CUPO_AGOTADO' };
  }
  if (actual && (PLANES_PAGO as readonly string[]).includes(actual.plan) && actual.planHasta.getTime() > ahora.getTime()) {
    return { ok: false, error: 'PLAN_PAGO_ACTIVO' };
  }
  const base = actual && actual.planHasta.getTime() > ahora.getTime() ? actual.planHasta : ahora;
  const planHasta = agregarMeses(base, meses);
  return { ok: true, meses, planHasta, usos: usos + 1 };
};
