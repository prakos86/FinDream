import type { Transaccion } from './types';
import { expandirCuotasLegacy, monedaDeTransaccion, MonedaPais } from './movimientos';

/**
 * Categorías con relevancia tributaria (referencia general, NO es asesoría tributaria).
 * - Colombia (DIAN, declaración de renta de personas naturales): salud (medicina prepagada / aportes),
 *   educación, vivienda (intereses de crédito hipotecario / arriendo para soportes), y todos los ingresos.
 * - Chile (SII, Operación Renta): gastos de salud, educación (colegiaturas / crédito universitario),
 *   vivienda (dividendo hipotecario, arriendos) y todos los ingresos.
 * La comparación ignora tildes y mayúsculas, así que también cubre categorías personalizadas con esos nombres.
 */
export const CATEGORIAS_RELEVANTES_IMPUESTOS: Record<string, string> = {
  salud: 'Salud: posible deducción (guarda las facturas)',
  educacion: 'Educación: posible deducción (guarda las facturas)',
  vivienda: 'Vivienda: intereses de crédito hipotecario / arriendo (soportes)',
};

const norm = (t: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

export interface RelevanciaFiscal {
  relevante: boolean;
  motivo: string;
}

export const relevanciaFiscal = (t: Pick<Transaccion, 'tipo' | 'categoria'>, pais: MonedaPais): RelevanciaFiscal => {
  const entidad = pais === 'CLP' ? 'SII' : 'DIAN';
  if (t.tipo === 'Ingreso') return { relevante: true, motivo: `Ingreso: declarar ante ${entidad}` };
  const motivo = CATEGORIAS_RELEVANTES_IMPUESTOS[norm(t.categoria || '')];
  return motivo ? { relevante: true, motivo } : { relevante: false, motivo: '' };
};

export const ENCABEZADOS_EXPORTACION = [
  'Fecha',
  'Descripción',
  'Categoría',
  'Tipo',
  'Monto',
  'Moneda',
  'Forma de pago',
  'Relevante para impuestos (DIAN/SII)',
  'Motivo fiscal',
] as const;

export type FilaExportacion = [string, string, string, string, number, string, string, string, string];

/** Años con movimientos (de más reciente a más antiguo) para una moneda; siempre incluye el año de `hoy`. */
export const aniosDisponibles = (transacciones: Transaccion[], moneda: MonedaPais, hoy: Date = new Date()): number[] => {
  const anios = new Set<number>([hoy.getFullYear()]);
  for (const t of expandirCuotasLegacy(transacciones)) {
    if (monedaDeTransaccion(t) !== moneda) continue;
    const m = (t.fecha || '').match(/^(\d{4})-/);
    if (m) anios.add(Number(m[1]));
  }
  return [...anios].sort((a, b) => b - a);
};

/** Filas (ordenadas por fecha) de las transacciones de un año y una moneda. Montos siempre positivos; el signo lo da "Tipo". */
export const filasExportacion = (transacciones: Transaccion[], anio: number, moneda: MonedaPais): FilaExportacion[] => {
  return expandirCuotasLegacy(transacciones)
    .filter(t => monedaDeTransaccion(t) === moneda && (t.fecha || '').startsWith(`${anio}-`))
    .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''))
    .map(t => {
      const fiscal = relevanciaFiscal(t, moneda);
      return [
        (t.fecha || '').substring(0, 10),
        t.descripcion || '',
        t.tipo === 'Gasto' ? (t.categoria || 'Sin categoría') : '',
        t.tipo,
        Math.abs(Number(t.monto) || 0),
        moneda,
        t.formaPago || '',
        fiscal.relevante ? 'Sí' : 'No',
        fiscal.motivo,
      ] as FilaExportacion;
    });
};

export const nombreArchivoExportacion = (anio: number, moneda: MonedaPais): string =>
  `FinDream_movimientos_${anio}_${moneda}.xlsx`;

/** Crea el libro de Excel con la hoja de movimientos y una hoja de notas. */
export const construirLibro = async (transacciones: Transaccion[], anio: number, moneda: MonedaPais) => {
  const XLSX = await import('xlsx');
  const filas = filasExportacion(transacciones, anio, moneda);
  const hoja = XLSX.utils.aoa_to_sheet([ENCABEZADOS_EXPORTACION as unknown as string[], ...filas]);
  hoja['!cols'] = [12, 36, 26, 9, 14, 8, 24, 20, 56].map(wch => ({ wch }));
  const entidad = moneda === 'CLP' ? 'SII (Chile)' : 'DIAN (Colombia)';
  const notas = XLSX.utils.aoa_to_sheet([
    ['FinDream — exportación de movimientos'],
    [`Año: ${anio} · Moneda: ${moneda} · Movimientos: ${filas.length}`],
    [`La columna "Relevante para impuestos" marca ingresos y categorías que suelen pedirse ante la ${entidad}: Salud, Educación y Vivienda.`],
    ['Es una referencia general para ordenar tus soportes, no asesoría tributaria. Confirma con un contador.'],
  ]);
  notas['!cols'] = [{ wch: 110 }];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, `Movimientos ${anio}`);
  XLSX.utils.book_append_sheet(libro, notas, 'Notas');
  return { XLSX, libro, filas };
};

/** Genera y descarga el .xlsx en el navegador. Devuelve la cantidad de movimientos exportados. */
export const exportarAnioAExcel = async (transacciones: Transaccion[], anio: number, moneda: MonedaPais): Promise<number> => {
  const { XLSX, libro, filas } = await construirLibro(transacciones, anio, moneda);
  XLSX.writeFile(libro, nombreArchivoExportacion(anio, moneda));
  return filas.length;
};
