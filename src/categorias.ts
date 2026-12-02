import type { Categoria } from './types';

export type CategoriaBase = Omit<Categoria, 'monto'>;

/**
 * Categorías que se agregaron después del lanzamiento (tanda B).
 * Se mezclan con las categorías guardadas de cada usuario sin tocar las personalizadas.
 */
export const CATEGORIAS_NUEVAS: CategoriaBase[] = [
  { nombre: 'Salud', icon: 'HeartPulse', color: '#0EA5E9' }, // Sky
  { nombre: 'Servicios', icon: 'Zap', color: '#EAB308' }, // Yellow
  { nombre: 'Educación', icon: 'GraduationCap', color: '#6366F1' }, // Indigo
];

/** Categorías por defecto para usuarios nuevos (el orden es el que ven en pantalla). */
export const CATEGORIAS_POR_DEFECTO: CategoriaBase[] = [
  { nombre: 'Vivienda', icon: 'Home', color: '#8B5A2B' },
  { nombre: 'Alimentación', icon: 'Utensils', color: '#F97316' },
  { nombre: 'Transporte', icon: 'Car', color: '#EF4444' },
  { nombre: 'Compras', icon: 'ShoppingBag', color: '#EC4899' },
  { nombre: 'Viajes', icon: 'Plane', color: '#3B82F6' },
  { nombre: 'Cuidado Personal y Entretenimiento', icon: 'Sparkles', color: '#10B981' },
  ...CATEGORIAS_NUEVAS,
  { nombre: 'Mascotas', icon: 'Heart', color: '#F43F5E' },
  { nombre: 'Moda y Estilo', icon: 'Scissors', color: '#9333EA' },
  { nombre: 'Otros', icon: 'MoreHorizontal', color: '#6B7280' },
];

/**
 * Lista cerrada de nombres que Gemini puede devolver al categorizar documentos y videos.
 * Debe coincidir con los textos de api/gemini/extract-document.ts y extract-video.ts.
 */
export const NOMBRES_CATEGORIAS_IA: string[] = CATEGORIAS_POR_DEFECTO.map(c => c.nombre);

/** Compara nombres sin tildes ni mayúsculas ("Educacion" == "educación"). */
export const normalizarNombreCategoria = (nombre: string): string =>
  (nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/**
 * Agrega al final de la lista guardada las categorías nuevas que falten.
 * - No modifica, reordena ni elimina las categorías que ya tiene el usuario.
 * - Si el usuario ya tiene una categoría con ese nombre (aunque sea personalizada), no la duplica.
 * - Devuelve la misma referencia si no hay nada que agregar.
 */
export const fusionarCategoriasNuevas = <T extends CategoriaBase>(guardadas: T[]): Array<T | CategoriaBase> => {
  const existentes = new Set(guardadas.map(c => normalizarNombreCategoria(c.nombre)));
  const faltantes = CATEGORIAS_NUEVAS.filter(c => !existentes.has(normalizarNombreCategoria(c.nombre)));
  if (faltantes.length === 0) return guardadas;
  return [...guardadas, ...faltantes.map(c => ({ ...c }))];
};

export interface CategoriasCargadas {
  lista: CategoriaBase[];
  /** true si se agregaron categorías nuevas y hay que guardarlas en la nube */
  persistir: boolean;
  /** true si ya se hizo la fusión y no debe repetirse (para no volver a agregar las que el usuario borre) */
  marcarFusionado: boolean;
}

/**
 * Decide qué categorías mostrar al cargar el documento del usuario.
 * - Campo ausente (nunca personalizó): categorías por defecto.
 * - Lista vacía: se respeta (el usuario pudo borrarlas todas).
 * - Lista con datos y sin fusión previa: se agregan Salud/Servicios/Educación una sola vez.
 */
export const resolverCategoriasCargadas = (raw: unknown, yaFusionado: boolean): CategoriasCargadas => {
  if (!Array.isArray(raw)) {
    return { lista: CATEGORIAS_POR_DEFECTO.map(c => ({ ...c })), persistir: false, marcarFusionado: true };
  }
  const guardadas = raw as CategoriaBase[];
  if (guardadas.length === 0 || yaFusionado) {
    return { lista: guardadas, persistir: false, marcarFusionado: false };
  }
  const lista = fusionarCategoriasNuevas(guardadas) as CategoriaBase[];
  return { lista, persistir: lista !== guardadas, marcarFusionado: true };
};
