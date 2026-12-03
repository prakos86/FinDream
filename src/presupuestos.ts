import type { Transaccion } from './types';
import { claveMes, expandirCuotasLegacy, monedaDeTransaccion, type MonedaPais } from './movimientos.js';
import { normalizarNombreCategoria } from './categorias.js';
import { normalizarMonto } from './documentParsing.js';
import { ultimoDiaDelMes } from './recurrentes.js';

/**
 * Presupuestos mensuales con alertas.
 *
 * Todo lo de este archivo es lógica pura (sin React ni Firebase) para poder probarla
 * y reutilizarla más adelante, por ejemplo en notificaciones push.
 *
 * Modelo de datos (se guarda como `presupuestos: Presupuesto[]` junto a las transacciones
 * del usuario, bajo `users/{uid}` o `users/{uid}/paises/{CO|CL}`):
 *   - `categoria: string`  -> presupuesto de esa categoría de gastos.
 *   - `categoria: null`    -> presupuesto global del mes (todos los gastos de la moneda).
 * Hay como máximo un presupuesto por moneda y categoría (o global).
 *
 * Las alertas ya mostradas se guardan como `alertasPresupuesto: string[]` con claves
 * `AAAA-MM|MONEDA|alcance|umbral` (ver `claveAlerta`). Se usa una lista y no un mapa porque
 * Firestore combina los mapas con `merge: true` y no permitiría quitar claves.
 */

export interface Presupuesto {
  id: string;
  moneda: MonedaPais;
  /** `null` = presupuesto global del mes. */
  categoria: string | null;
  /** Límite mensual, entero positivo en la moneda del presupuesto. */
  limite: number;
  creadoEn: string; // ISO
}

/** Umbrales de alerta, en porcentaje del límite. */
export const UMBRAL_RIESGO = 80;
export const UMBRAL_EXCEDIDO = 100;
export type UmbralPresupuesto = typeof UMBRAL_RIESGO | typeof UMBRAL_EXCEDIDO;

export type NivelPresupuesto = 'ok' | 'riesgo' | 'excedido';

/** Límite máximo aceptado, para evitar montos absurdos por un error de tipeo. */
export const LIMITE_MAXIMO = 1_000_000_000_000;

/** Clave "AAAA-MM" del mes de una fecha local. */
export const claveMesDe = (hoy: Date): string =>
  `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;

/** Días que quedan del mes contando hoy (el último día del mes devuelve 1). */
export const diasRestantesMes = (hoy: Date): number =>
  ultimoDiaDelMes(hoy.getFullYear(), hoy.getMonth()) - hoy.getDate() + 1;

/** Nivel según el avance. Usa enteros para que 80% y 100% exactos cuenten sin errores de decimales. */
export const nivelDe = (gastado: number, limite: number): NivelPresupuesto => {
  if (!(limite > 0)) return 'ok';
  if (gastado * 100 >= limite * UMBRAL_EXCEDIDO) return 'excedido';
  if (gastado * 100 >= limite * UMBRAL_RIESGO) return 'riesgo';
  return 'ok';
};

/** Alcance de un presupuesto, comparable sin tildes ni mayúsculas. */
export const alcanceDe = (categoria: string | null): string =>
  categoria === null ? 'global' : `cat:${normalizarNombreCategoria(categoria)}`;

/** Gastos (positivos) de un mes y una moneda, con las cuotas antiguas expandidas por mes. Los ingresos no cuentan. */
export const gastosDelMes = (
  transacciones: Transaccion[],
  moneda: MonedaPais,
  mes: string
): Transaccion[] =>
  expandirCuotasLegacy(transacciones || []).filter(
    t => t.tipo === 'Gasto' && monedaDeTransaccion(t) === moneda && claveMes(t.fecha) === mes
  );

const montoGasto = (t: Transaccion): number => Math.abs(Number(t.monto) || 0);

/** Total gastado por alcance ('global' y 'cat:xxx') en el mes. */
export const gastoPorAlcance = (
  transacciones: Transaccion[],
  moneda: MonedaPais,
  mes: string
): Map<string, number> => {
  const out = new Map<string, number>();
  let total = 0;
  for (const t of gastosDelMes(transacciones, moneda, mes)) {
    const monto = montoGasto(t);
    total += monto;
    if (t.categoria) {
      const k = alcanceDe(t.categoria);
      out.set(k, (out.get(k) || 0) + monto);
    }
  }
  out.set('global', total);
  return out;
};

export interface EstadoPresupuesto {
  presupuesto: Presupuesto;
  gastado: number;
  limite: number;
  /** Porcentaje entero hacia abajo (79,9% se muestra como 79%, así coincide con el color). */
  porcentaje: number;
  /** Negativo si se pasó del límite. */
  restante: number;
  nivel: NivelPresupuesto;
  diasRestantes: number;
  /** Cuánto se puede gastar por día hasta fin de mes (0 si ya se excedió). */
  disponiblePorDia: number;
}

/** Progreso de cada presupuesto de la moneda en el mes de `hoy`. Los presupuestos de otras monedas se ignoran. */
export const estadosPresupuestos = (
  presupuestos: Presupuesto[],
  transacciones: Transaccion[],
  moneda: MonedaPais,
  hoy: Date = new Date()
): EstadoPresupuesto[] => {
  const gastos = gastoPorAlcance(transacciones, moneda, claveMesDe(hoy));
  const dias = diasRestantesMes(hoy);
  const estados = (presupuestos || [])
    .filter(p => p.moneda === moneda && p.limite > 0)
    .map<EstadoPresupuesto>(p => {
      const gastado = gastos.get(alcanceDe(p.categoria)) || 0;
      const restante = p.limite - gastado;
      return {
        presupuesto: p,
        gastado,
        limite: p.limite,
        porcentaje: Math.floor((gastado * 100) / p.limite),
        restante,
        nivel: nivelDe(gastado, p.limite),
        diasRestantes: dias,
        disponiblePorDia: restante > 0 ? Math.floor(restante / dias) : 0,
      };
    });
  // Global primero; luego los más avanzados arriba.
  return estados.sort((a, b) => {
    if ((a.presupuesto.categoria === null) !== (b.presupuesto.categoria === null)) {
      return a.presupuesto.categoria === null ? -1 : 1;
    }
    return b.porcentaje - a.porcentaje || a.presupuesto.id.localeCompare(b.presupuesto.id);
  });
};

export interface ResumenPresupuestos {
  total: number;
  excedidos: EstadoPresupuesto[];
  enRiesgo: EstadoPresupuesto[];
}

/** Resumen para el banner del dashboard: presupuestos excedidos y en riesgo (80-99%). */
export const resumenPresupuestos = (estados: EstadoPresupuesto[]): ResumenPresupuestos => ({
  total: estados.length,
  excedidos: estados.filter(e => e.nivel === 'excedido'),
  enRiesgo: estados.filter(e => e.nivel === 'riesgo'),
});

// ---------------------------------------------------------------------------
// Alertas
// ---------------------------------------------------------------------------

export interface AlertaPresupuesto {
  clave: string;
  umbral: UmbralPresupuesto;
  nivel: 'riesgo' | 'excedido';
  estado: EstadoPresupuesto;
}

export interface EvaluacionAlertas {
  /** Alertas por mostrar (una por presupuesto: la del umbral más alto alcanzado y aún no mostrado). */
  alertas: AlertaPresupuesto[];
  /** Todas las claves de umbrales alcanzados; se guardan para no repetir (incluye umbrales saltados). */
  clavesAlcanzadas: string[];
}

/** Clave única de un umbral en un mes: `2026-12|COP|cat:alimentacion|80`. */
export const claveAlerta = (
  mes: string,
  moneda: MonedaPais,
  categoria: string | null,
  umbral: UmbralPresupuesto
): string => `${mes}|${moneda}|${alcanceDe(categoria)}|${umbral}`;

/**
 * Evalúa qué alertas corresponde mostrar ahora.
 *
 * Función pura, pensada también para notificaciones push: no muestra nada ni guarda nada.
 * - Una alerta aparece una sola vez por presupuesto, umbral (80% / 100%) y mes (`yaMostradas`).
 * - Si un gasto grande salta de 50% a 120%, solo se avisa "excedido" y el 80% se da por visto.
 * - Presupuestos eliminados no generan alertas; ingresos y otras monedas no cuentan.
 */
export const evaluarAlertasPresupuesto = (
  presupuestos: Presupuesto[],
  transacciones: Transaccion[],
  moneda: MonedaPais,
  yaMostradas: ReadonlyArray<string> | ReadonlySet<string> = [],
  hoy: Date = new Date()
): EvaluacionAlertas => {
  const vistas: ReadonlySet<string> = yaMostradas instanceof Set ? yaMostradas : new Set(yaMostradas as ReadonlyArray<string>);
  const mes = claveMesDe(hoy);
  const alertas: AlertaPresupuesto[] = [];
  const clavesAlcanzadas: string[] = [];
  for (const estado of estadosPresupuestos(presupuestos, transacciones, moneda, hoy)) {
    const { categoria } = estado.presupuesto;
    const umbrales: UmbralPresupuesto[] = [];
    if (estado.nivel === 'excedido') umbrales.push(UMBRAL_RIESGO, UMBRAL_EXCEDIDO);
    else if (estado.nivel === 'riesgo') umbrales.push(UMBRAL_RIESGO);
    if (umbrales.length === 0) continue;
    const claves = umbrales.map(u => claveAlerta(mes, moneda, categoria, u));
    clavesAlcanzadas.push(...claves);
    // Solo se avisa del umbral más alto, y solo si ese no se mostró antes.
    const idx = claves.length - 1;
    if (!vistas.has(claves[idx])) {
      alertas.push({ clave: claves[idx], umbral: umbrales[idx], nivel: idx === 1 ? 'excedido' : 'riesgo', estado });
    }
  }
  // Excedidas primero.
  alertas.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === 'excedido' ? -1 : 1));
  return { alertas, clavesAlcanzadas };
};

/** Agrega claves a la lista de alertas ya mostradas (sin duplicados; devuelve la misma lista si no hay nada nuevo). */
export const registrarAlertas = (yaMostradas: string[], claves: string[]): string[] => {
  const set = new Set(yaMostradas);
  const nuevas = [...new Set(claves.filter(c => !set.has(c)))];
  return nuevas.length === 0 ? yaMostradas : [...yaMostradas, ...nuevas];
};

/**
 * Olvida las alertas de un presupuesto (todas sus claves de todos los meses).
 * Se usa al editar el límite o al eliminarlo, para que empiece de cero.
 */
export const olvidarAlertasDe = (
  yaMostradas: string[],
  moneda: MonedaPais,
  categoria: string | null
): string[] => {
  const sufijo = `|${moneda}|${alcanceDe(categoria)}|`;
  const resto = yaMostradas.filter(c => !c.includes(sufijo));
  return resto.length === yaMostradas.length ? yaMostradas : resto;
};

/** Deja solo las alertas del mes actual y del anterior, para que la lista guardada no crezca sin límite. */
export const podarAlertas = (yaMostradas: string[], hoy: Date = new Date()): string[] => {
  const actual = claveMesDe(hoy);
  const anterior = claveMesDe(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1));
  const resto = yaMostradas.filter(c => c.startsWith(`${actual}|`) || c.startsWith(`${anterior}|`));
  return resto.length === yaMostradas.length ? yaMostradas : resto;
};

/**
 * Marca como vistos los umbrales que ya se cumplen hoy, sin mostrar nada.
 * Se usa al cargar los datos y al crear o editar un presupuesto: solo un gasto nuevo debe disparar un aviso.
 */
export const sembrarAlertas = (
  yaMostradas: string[],
  presupuestos: Presupuesto[],
  transacciones: Transaccion[],
  moneda: MonedaPais,
  hoy: Date = new Date()
): string[] =>
  podarAlertas(
    registrarAlertas(yaMostradas, evaluarAlertasPresupuesto(presupuestos, transacciones, moneda, yaMostradas, hoy).clavesAlcanzadas),
    hoy
  );

export interface PasoDeAlertas {
  /** Alertas que la pantalla debe mostrar ahora (vacío en la primera evaluación). */
  mostrar: AlertaPresupuesto[];
  /** Lista de alertas ya mostradas a guardar (misma referencia si no cambió). */
  guardadas: string[];
}

/**
 * Un paso del ciclo de alertas, para llamarlo cada vez que cambian los gastos o los presupuestos.
 * - `baseLista = false` (primera evaluación tras cargar los datos): no muestra nada, solo marca como vistos
 *   los umbrales que ya se cumplían. Así los datos antiguos no disparan avisos al abrir la app.
 * - Después, cualquier gasto nuevo (manual, importado o recurrente) que cruce 80% o 100% devuelve su alerta
 *   una sola vez y queda registrada.
 */
export const avanzarAlertas = (
  baseLista: boolean,
  presupuestos: Presupuesto[],
  transacciones: Transaccion[],
  moneda: MonedaPais,
  yaMostradas: string[],
  hoy: Date = new Date()
): PasoDeAlertas => {
  const ev = evaluarAlertasPresupuesto(presupuestos, transacciones, moneda, yaMostradas, hoy);
  return {
    mostrar: baseLista ? ev.alertas : [],
    guardadas: podarAlertas(registrarAlertas(yaMostradas, ev.clavesAlcanzadas), hoy),
  };
};

// ---------------------------------------------------------------------------
// Crear, editar y eliminar
// ---------------------------------------------------------------------------

/**
 * Interpreta el monto escrito por el usuario con las reglas de la moneda (miles, decimales, símbolos).
 * Devuelve `null` si no es un monto positivo válido.
 */
export const parsearLimite = (texto: unknown, moneda: MonedaPais): number | null => {
  const n = normalizarMonto(texto, moneda);
  if (!Number.isFinite(n) || n <= 0 || n > LIMITE_MAXIMO) return null;
  return Math.round(n);
};

export interface EntradaPresupuesto {
  moneda: MonedaPais;
  categoria: string | null;
  limite: number;
}

/**
 * Crea o actualiza el presupuesto de una categoría (o el global) y devuelve la nueva lista.
 * Si ya existe uno con el mismo alcance y moneda, se cambia su límite en lugar de duplicarlo.
 */
export const guardarPresupuesto = (
  lista: Presupuesto[],
  entrada: EntradaPresupuesto,
  crearId: () => string,
  ahora: Date = new Date()
): Presupuesto[] => {
  const limite = Math.round(entrada.limite);
  if (!Number.isFinite(limite) || limite <= 0 || limite > LIMITE_MAXIMO) return lista;
  const alcance = alcanceDe(entrada.categoria);
  const existe = lista.find(p => p.moneda === entrada.moneda && alcanceDe(p.categoria) === alcance);
  if (existe) return lista.map(p => (p.id === existe.id ? { ...p, limite } : p));
  return [
    ...lista,
    { id: crearId(), moneda: entrada.moneda, categoria: entrada.categoria, limite, creadoEn: ahora.toISOString() },
  ];
};

/** Elimina un presupuesto por id. */
export const eliminarPresupuesto = (lista: Presupuesto[], id: string): Presupuesto[] =>
  lista.some(p => p.id === id) ? lista.filter(p => p.id !== id) : lista;

/** Limpia lo que llega de Firestore: descarta entradas inválidas y repetidas. */
export const sanearPresupuestos = (raw: unknown): Presupuesto[] => {
  if (!Array.isArray(raw)) return [];
  const vistos = new Set<string>();
  const out: Presupuesto[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const { id, moneda, categoria, limite, creadoEn } = r as Record<string, unknown>;
    if (typeof id !== 'string' || !id) continue;
    if (moneda !== 'COP' && moneda !== 'CLP') continue;
    if (categoria !== null && (typeof categoria !== 'string' || !categoria.trim())) continue;
    if (typeof limite !== 'number' || !Number.isFinite(limite) || limite <= 0 || limite > LIMITE_MAXIMO) continue;
    const clave = `${moneda}|${alcanceDe(categoria as string | null)}`;
    if (vistos.has(clave) || out.some(p => p.id === id)) continue;
    vistos.add(clave);
    out.push({
      id,
      moneda,
      categoria: categoria as string | null,
      limite: Math.round(limite),
      creadoEn: typeof creadoEn === 'string' ? creadoEn : '',
    });
  }
  return out;
};

/** Limpia la lista de alertas ya mostradas que llega de Firestore. */
export const sanearAlertas = (raw: unknown): string[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((c): c is string => typeof c === 'string'))] : [];

// ---------------------------------------------------------------------------
// Sugerencias (promedio de los últimos 3 meses)
// ---------------------------------------------------------------------------

export interface SugerenciaPresupuesto {
  categoria: string | null;
  /** Promedio mensual redondeado hacia arriba al paso de la moneda. */
  sugerido: number;
  /** Meses (de los últimos 3 completos) con gastos que entraron en el promedio. */
  mesesConDatos: number;
}

/** Paso de redondeo de las sugerencias: $10.000 COP / $5.000 CLP. */
export const pasoSugerencia = (moneda: MonedaPais): number => (moneda === 'CLP' ? 5_000 : 10_000);

const mesesAnteriores = (hoy: Date, n: number): string[] => {
  const out: string[] = [];
  for (let i = 1; i <= n; i++) out.push(claveMesDe(new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)));
  return out;
};

/**
 * Sugiere un límite por categoría (y uno global) con el promedio de los últimos 3 meses completos
 * (no incluye el mes en curso). El promedio se calcula sobre los meses con gastos, así que quien
 * lleva solo un mes usando la app no recibe un número demasiado bajo. Las categorías sin gastos
 * en ese período no tienen sugerencia.
 */
export const sugerirPresupuestos = (
  transacciones: Transaccion[],
  moneda: MonedaPais,
  hoy: Date = new Date(),
  meses = 3
): SugerenciaPresupuesto[] => {
  const claves = mesesAnteriores(hoy, meses);
  const paso = pasoSugerencia(moneda);
  const porAlcance = new Map<string, { categoria: string | null; total: number; meses: Set<string> }>();
  const sumar = (alcance: string, categoria: string | null, mes: string, monto: number) => {
    const e = porAlcance.get(alcance) || { categoria, total: 0, meses: new Set<string>() };
    e.total += monto;
    e.meses.add(mes);
    porAlcance.set(alcance, e);
  };
  for (const mes of claves) {
    for (const t of gastosDelMes(transacciones, moneda, mes)) {
      const monto = montoGasto(t);
      if (monto <= 0) continue;
      sumar('global', null, mes, monto);
      if (t.categoria) sumar(alcanceDe(t.categoria), t.categoria, mes, monto);
    }
  }
  return [...porAlcance.values()]
    .map<SugerenciaPresupuesto>(e => ({
      categoria: e.categoria,
      sugerido: Math.max(paso, Math.ceil(e.total / e.meses.size / paso) * paso),
      mesesConDatos: e.meses.size,
    }))
    .sort((a, b) => b.sugerido - a.sugerido);
};

/** Sugerencia para una categoría (o la global) concreta. */
export const sugerenciaDe = (
  sugerencias: SugerenciaPresupuesto[],
  categoria: string | null
): SugerenciaPresupuesto | undefined =>
  sugerencias.find(s => alcanceDe(s.categoria) === alcanceDe(categoria));
