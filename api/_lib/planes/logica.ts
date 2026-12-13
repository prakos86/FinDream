// Lógica de servidor de planes y códigos, sobre una interfaz de almacén (el real es Firestore; ver servicios.ts).
// Todo lo que cambia el plan ocurre aquí, dentro de una transacción. Las reglas de Firestore impiden que el
// cliente escriba plan, planHasta o codigoCanjeado.
import {
  normalizarCodigo,
  planValido,
  pruebaInicial,
  validarCanje,
  type DocCodigo,
  type ErrorCanje,
  type Plan,
  type PlanValido,
} from '../../../src/planes.js';

export const COLECCION_USUARIOS = 'users';
export const COLECCION_CODIGOS = 'codigos';
/** Copia del plan que solo toca el servidor: aunque alguien borre sus datos o altere users/{uid}, el plan se restaura de aquí. */
export const COLECCION_REGISTRO = 'planesServidor';
export const DOC_CONFIG = 'config/planes';

export interface UsuarioLeido {
  existe: boolean;
  creadoEn: Date | null;
}

/** Operaciones dentro de una transacción: primero todas las lecturas y después las escrituras. */
export interface TxPlanes {
  usuario(uid: string): Promise<UsuarioLeido>;
  registro(uid: string): Promise<Record<string, unknown> | null>;
  codigo(id: string): Promise<DocCodigo | null>;
  /** Escribe el plan en el registro del servidor y en users/{uid}. */
  guardarPlan(uid: string, plan: { plan: Plan; planHasta: Date; codigoCanjeado: string | null }): void;
  /** Cambia el contador de usos del código. */
  guardarUsos(id: string, usos: number): void;
}

export interface AlmacenPlanes {
  transaccion<T>(f: (tx: TxPlanes) => Promise<T>): Promise<T>;
  /** Interruptor general de planes (config/planes.activos); false (APAGADO) si no existe o no se puede leer. */
  activos(): Promise<boolean>;
  /** Interruptor global de solo lectura (config/planes.soloLectura); false si no existe. */
  soloLectura(): Promise<boolean>;
}

export interface EstadoServidor {
  estado: 'ok' | 'sin_perfil';
  plan: Plan | null;
  planHasta: string | null;
  codigoCanjeado: string | null;
  soloLectura: boolean;
}

const aRespuesta = (p: PlanValido | null, soloLectura: boolean, estado: 'ok' | 'sin_perfil' = 'ok'): EstadoServidor => ({
  estado,
  plan: p?.plan ?? null,
  planHasta: p ? p.planHasta.toISOString() : null,
  codigoCanjeado: p?.codigoCanjeado ?? null,
  soloLectura,
});

/**
 * Estado del plan de la cuenta; si todavía no tiene, inicia su mes de prueba (perezoso, una sola vez).
 * - Cuenta sin documento users/{uid}: no se escribe nada («sin_perfil»); el cliente vuelve a preguntar.
 * - El registro del servidor manda: si users/{uid} difiere (borrado de datos, escritura antigua), se corrige.
 * - Nunca acorta ni reinicia un plan existente.
 */
export const asegurarPlan = async (almacen: AlmacenPlanes, uid: string, ahora: Date): Promise<EstadoServidor> => {
  const soloLectura = await almacen.soloLectura();
  return almacen.transaccion(async tx => {
    const [usuario, registro] = await Promise.all([tx.usuario(uid), tx.registro(uid)]);
    if (!usuario.existe) return aRespuesta(null, soloLectura, 'sin_perfil');
    const existente = planValido(registro);
    if (existente) {
      tx.guardarPlan(uid, existente);
      return aRespuesta(existente, soloLectura);
    }
    const inicial = pruebaInicial(usuario.creadoEn, ahora);
    const nuevo: PlanValido = { ...inicial, codigoCanjeado: null };
    tx.guardarPlan(uid, nuevo);
    return aRespuesta(nuevo, soloLectura);
  });
};

export type ResultadoCanjeServidor =
  | { ok: true; estado: EstadoServidor; meses: number }
  | { ok: false; error: ErrorCanje };

/**
 * Canjea un código para la cuenta. Dentro de una transacción: lee el código, valida (activo, vigente, cupo,
 * una sola vez por cuenta), suma el uso y guarda el plan «familia» desde ahora.
 */
export const canjearCodigo = async (
  almacen: AlmacenPlanes,
  uid: string,
  codigoCrudo: unknown,
  ahora: Date
): Promise<ResultadoCanjeServidor> => {
  const id = normalizarCodigo(codigoCrudo);
  if (!id) return { ok: false, error: 'CODIGO_NO_VALIDO' };
  const soloLectura = await almacen.soloLectura();
  return almacen.transaccion(async tx => {
    const [usuario, registro, doc] = await Promise.all([tx.usuario(uid), tx.registro(uid), tx.codigo(id)]);
    if (!usuario.existe) return { ok: false, error: 'SIN_PERFIL' } as const;
    // Sin plan todavía (el cliente canjea antes de que se iniciara la prueba): se inicia aquí mismo.
    const actual = planValido(registro)
      ?? ({ ...pruebaInicial(usuario.creadoEn, ahora), codigoCanjeado: null } as PlanValido);
    const r = validarCanje({ codigo: doc, actual, ahora });
    if (!r.ok) return { ok: false, error: (r as { error: ErrorCanje }).error } as const;
    const nuevo: PlanValido = { plan: 'familia', planHasta: r.planHasta, codigoCanjeado: id };
    tx.guardarPlan(uid, nuevo);
    tx.guardarUsos(id, r.usos);
    return { ok: true, estado: aRespuesta(nuevo, soloLectura), meses: r.meses } as const;
  });
};
