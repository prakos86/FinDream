import { describe, it, expect } from 'vitest';
import type { Transaccion } from '../../src/types';
import {
  ENCABEZADOS_EXPORTACION,
  aniosDisponibles,
  construirLibro,
  filasExportacion,
  nombreArchivoExportacion,
  relevanciaFiscal,
} from '../../src/exportarAnio';

let n = 0;
const tx = (p: Partial<Transaccion> & Pick<Transaccion, 'tipo' | 'monto' | 'fecha'>): Transaccion => ({
  id: `t${n++}`,
  descripcion: 'Movimiento',
  paisMoneda: 'COP',
  ...p,
});

const datos: Transaccion[] = [
  tx({ tipo: 'Gasto', monto: 80_000, fecha: '2026-03-10', descripcion: 'Farmacia', categoria: 'Salud', formaPago: 'Tarjeta de Débito' }),
  tx({ tipo: 'Ingreso', monto: 3_000_000, fecha: '2026-01-15', descripcion: 'Sueldo', formaPago: 'Transferencia Bancaria' }),
  tx({ tipo: 'Gasto', monto: -45_000, fecha: '2026-02-01', descripcion: 'Cine', categoria: 'Cuidado Personal y Entretenimiento', formaPago: 'Efectivo' }),
  tx({ tipo: 'Gasto', monto: 10_000, fecha: '2025-12-31', descripcion: 'Año anterior', categoria: 'Salud' }),
  tx({ tipo: 'Gasto', monto: 99, fecha: '2026-04-01', descripcion: 'Chile', categoria: 'Salud', paisMoneda: 'CLP' }),
];

describe('relevanciaFiscal', () => {
  it('los ingresos siempre son relevantes y citan la entidad del país', () => {
    expect(relevanciaFiscal({ tipo: 'Ingreso' }, 'COP')).toEqual({ relevante: true, motivo: 'Ingreso: declarar ante DIAN' });
    expect(relevanciaFiscal({ tipo: 'Ingreso' }, 'CLP').motivo).toContain('SII');
  });

  it('Salud, Educación y Vivienda (sin importar tildes ni mayúsculas) son relevantes', () => {
    for (const c of ['Salud', 'educacion', 'EDUCACIÓN', ' Vivienda ']) {
      expect(relevanciaFiscal({ tipo: 'Gasto', categoria: c }, 'COP').relevante, c).toBe(true);
    }
  });

  it('otras categorías o sin categoría no', () => {
    for (const c of ['Compras', 'Servicios', 'Otros', undefined, '']) {
      expect(relevanciaFiscal({ tipo: 'Gasto', categoria: c }, 'COP')).toEqual({ relevante: false, motivo: '' });
    }
  });
});

describe('filasExportacion', () => {
  const filas = filasExportacion(datos, 2026, 'COP');

  it('solo el año y la moneda pedidos, ordenados por fecha', () => {
    expect(filas.map(f => f[1])).toEqual(['Sueldo', 'Cine', 'Farmacia']);
  });

  it('columnas: fecha, descripción, categoría, tipo, monto, moneda, forma de pago, fiscal', () => {
    expect(filas[2]).toEqual([
      '2026-03-10', 'Farmacia', 'Salud', 'Gasto', 80_000, 'COP', 'Tarjeta de Débito', 'Sí',
      'Salud: posible deducción (guarda las facturas)',
    ]);
    expect(filas[0][7]).toBe('Sí'); // ingreso
    expect(filas[1][7]).toBe('No'); // cine
  });

  it('los montos salen positivos y los ingresos no llevan categoría', () => {
    expect(filas[1][4]).toBe(45_000);
    expect(filas[0][2]).toBe('');
  });

  it('Chile exporta solo CLP', () => {
    const cl = filasExportacion(datos, 2026, 'CLP');
    expect(cl).toHaveLength(1);
    expect(cl[0][5]).toBe('CLP');
  });

  it('año sin movimientos: lista vacía', () => {
    expect(filasExportacion(datos, 2030, 'COP')).toEqual([]);
  });

  it('cantidad de columnas coincide con los encabezados', () => {
    expect(ENCABEZADOS_EXPORTACION).toHaveLength(9);
    expect(filas.every(f => f.length === ENCABEZADOS_EXPORTACION.length)).toBe(true);
  });
});

describe('aniosDisponibles / nombre de archivo', () => {
  it('incluye el año actual y los años con datos, del más nuevo al más viejo', () => {
    expect(aniosDisponibles(datos, 'COP', new Date(2027, 0, 5))).toEqual([2027, 2026, 2025]);
    expect(aniosDisponibles([], 'COP', new Date(2026, 5, 1))).toEqual([2026]);
  });

  it('nombre del archivo', () => {
    expect(nombreArchivoExportacion(2026, 'COP')).toBe('FinDream_movimientos_2026_COP.xlsx');
  });
});

describe('construirLibro (xlsx real)', () => {
  it('genera un libro con hoja de movimientos y notas que se puede releer', async () => {
    const { XLSX, libro, filas } = await construirLibro(datos, 2026, 'COP');
    expect(filas).toHaveLength(3);
    expect(libro.SheetNames).toEqual(['Movimientos 2026', 'Notas']);

    const buf = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
    const releido = XLSX.read(buf, { type: 'buffer' });
    const hoja = releido.Sheets['Movimientos 2026'];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1 });
    expect(aoa[0]).toEqual([...ENCABEZADOS_EXPORTACION]);
    expect(aoa[1]).toEqual(['2026-01-15', 'Sueldo', '', 'Ingreso', 3_000_000, 'COP', 'Transferencia Bancaria', 'Sí', 'Ingreso: declarar ante DIAN']);
    expect(aoa).toHaveLength(4);
  });

  it('una descripción que parece fórmula se guarda como texto', async () => {
    const { XLSX, libro } = await construirLibro(
      [tx({ tipo: 'Gasto', monto: 1, fecha: '2026-01-01', descripcion: '=HYPERLINK("http://x")', categoria: 'Otros' })],
      2026,
      'COP'
    );
    const celda = libro.Sheets['Movimientos 2026']['B2'];
    expect(celda.t).toBe('s');
    expect(celda.f).toBeUndefined();
    expect(XLSX.utils.sheet_to_json(libro.Sheets['Movimientos 2026'], { header: 1 }).length).toBe(2);
  });
});
