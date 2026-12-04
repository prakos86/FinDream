import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  categoriasDesdeIA,
  formatearMontoImport,
  inferirFormaPago,
  interpretarTipo,
  leerCsvMovimientos,
  leerFechaExtracto,
  textoResumenLote,
} from '../../src/importacion';
import { separarMovimientosPorPais } from '../../src/movimientos';
import type { Transaccion } from '../../src/types';

// CSV como el de la prueba de QA (ronda 1): 4 gastos y una nómina positiva.
const CSV_QA = [
  'Fecha,Descripcion,Valor',
  '2026-12-01,NOMINA EMPRESA,+1.500.000',
  '2026-12-01,EXITO CALLE 80,-89.900',
  '2026-12-02,UBER,-25.500',
  '2026-12-02,NETFLIX,-44.900',
  '2026-12-03,FARMACIA,-29.100',
].join('\n');

describe('importación: ingresos (QA A3)', () => {
  it('el CSV conserva la nómina como ingreso', () => {
    const filas = leerCsvMovimientos(CSV_QA, 'COP')!;
    expect(filas).toHaveLength(5);
    expect(filas[0]).toEqual({ fecha: '2026-12-01', descripcion: 'NOMINA EMPRESA', monto: 1_500_000, tipo: 'Ingreso' });
    expect(filas.filter(f => f.tipo === 'Gasto').map(f => f.monto)).toEqual([89_900, 25_500, 44_900, 29_100]);
  });

  it('separador ; con columnas de cargos y abonos', () => {
    const csv = 'Fecha;Concepto;Cargo;Abono;Saldo\n05/11/2026;PAGO NOMINA;;2.000.000;2.000.000\n06/11/2026;ARRIENDO;900.000;;1.100.000\n';
    const filas = leerCsvMovimientos(csv, 'COP')!;
    expect(filas.map(f => [f.tipo, f.monto, f.fecha])).toEqual([
      ['Ingreso', 2_000_000, '2026-11-05'],
      ['Gasto', 900_000, '2026-11-06'],
    ]);
  });

  it('todo positivo (extracto de tarjeta) = gastos', () => {
    const filas = leerCsvMovimientos('fecha,detalle,monto\n2026-10-01,AMAZON,59.177\n2026-10-02,RAPPI,30.000', 'COP')!;
    expect(filas.every(f => f.tipo === 'Gasto')).toBe(true);
  });

  it('ignora filas de saldo/total y CSV sin encabezados reconocibles', () => {
    const filas = leerCsvMovimientos('Fecha,Descripcion,Valor\n2026-10-01,SALDO INICIAL,100.000\n2026-10-02,UBER,-10.000', 'COP')!;
    expect(filas).toHaveLength(1);
    expect(leerCsvMovimientos('a,b,c\n1,2,3', 'COP')).toBeNull();
    expect(leerCsvMovimientos('', 'COP')).toBeNull();
  });

  it('comillas con comas dentro (montos chilenos)', () => {
    const filas = leerCsvMovimientos('Fecha,Glosa,Monto\n"01-12-2026","Sueldo, diciembre","1.200.000"\n"02-12-2026","Jumbo","-45.990"', 'CLP')!;
    expect(filas[0]).toMatchObject({ descripcion: 'Sueldo, diciembre', tipo: 'Ingreso', monto: 1_200_000, fecha: '2026-12-01' });
    expect(filas[1]).toMatchObject({ tipo: 'Gasto', monto: 45_990 });
  });

  it('lee fechas de extracto', () => {
    expect(leerFechaExtracto('2026-1-5')).toBe('2026-01-05');
    expect(leerFechaExtracto('31/12/26')).toBe('2026-12-31');
    expect(leerFechaExtracto('13/13/2026')).toBe('');
    expect(leerFechaExtracto('ayer')).toBe('');
  });

  it('interpreta el tipo que devuelve la IA', () => {
    expect(interpretarTipo('Ingreso')).toBe('Ingreso');
    expect(interpretarTipo('income')).toBe('Ingreso');
    expect(interpretarTipo('Gasto', '+5')).toBe('Gasto');
    expect(interpretarTipo(undefined, '+1.500.000')).toBe('Ingreso');
    expect(interpretarTipo(null, '-89.900')).toBe('Gasto');
    expect(interpretarTipo(undefined, 5000)).toBe('Gasto');
  });

  it('toma las categorías de la IA por monto y descripción; los ingresos no llevan', () => {
    const filas = leerCsvMovimientos(CSV_QA, 'COP')!;
    const ia = [
      { nombre: 'Uber', monto: '25.500', categoria: 'Transporte' },
      { nombre: 'Exito', monto: '-89.900', categoria: 'Alimentación' },
    ];
    const r = categoriasDesdeIA(filas, ia, 'COP');
    expect(r[0].categoria).toBeUndefined();
    expect(r[1].categoria).toBe('Alimentación');
    expect(r[2].categoria).toBe('Transporte');
    expect(r[3].categoria).toBe('Otros');
  });

  it('resumen del diálogo en formato de moneda local, separando ingresos y gastos (QA M7)', () => {
    const lote = leerCsvMovimientos(CSV_QA, 'COP')!;
    expect(textoResumenLote(lote, 'COP', 'ES')).toBe('Se encontraron 5 movimientos: 1 ingreso por $1.500.000 y 4 gastos por $189.400.');
    expect(formatearMontoImport(-45990, 'CLP')).toBe('$45.990');
  });

  it('extracto con ingresos = cuenta: forma de pago por defecto débito, no crédito (QA M7)', () => {
    const metodos = ['Efectivo', 'Tarjeta de Débito', 'Tarjeta de Crédito', 'Transferencia Bancaria'];
    expect(inferirFormaPago({ origen: 'extracto' }, metodos)).toBe('Tarjeta de Débito') // ronda UX 1 (#27): sin pista ya no se asume crédito;
    expect(inferirFormaPago({ origen: 'extracto', esCuenta: true }, metodos)).toBe('Tarjeta de Débito');
  });
});

describe('Limpiar datos solo borra el país activo (QA M9)', () => {
  const tx = (id: string, paisMoneda?: 'COP' | 'CLP'): Transaccion =>
    ({ id, tipo: 'Gasto', monto: 1, fecha: '2026-12-01', descripcion: id, ...(paisMoneda ? { paisMoneda } : {}) });
  it('en CO conserva los de Chile; los antiguos sin país son de CO', () => {
    const { conservar, borrar } = separarMovimientosPorPais([tx('a', 'COP'), tx('b', 'CLP'), tx('c')], 'COP');
    expect(borrar.map(t => t.id)).toEqual(['a', 'c']);
    expect(conservar.map(t => t.id)).toEqual(['b']);
  });
  it('en CL conserva los de Colombia', () => {
    const { conservar } = separarMovimientosPorPais([tx('a', 'COP'), tx('b', 'CLP')], 'CLP');
    expect(conservar.map(t => t.id)).toEqual(['a']);
  });
});

describe('borrar activo pide confirmación (QA M10)', () => {
  it('handleDeletePortafolio usa requestConfirmation', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'App.tsx'), 'utf8');
    const i = src.indexOf('const handleDeletePortafolio');
    expect(i).toBeGreaterThan(0);
    expect(src.slice(i, i + 400)).toContain('requestConfirmation(');
  });
});
