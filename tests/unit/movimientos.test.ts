import { describe, it, expect } from 'vitest';
import type { Transaccion } from '../../src/types';
import { claveMes, expandirCuotasLegacy, monedaDeTransaccion, serieMensual } from '../../src/movimientos';

let n = 0;
const tx = (p: Partial<Transaccion> & Pick<Transaccion, 'tipo' | 'monto' | 'fecha'>): Transaccion => ({
  id: `t${n++}`,
  descripcion: 'x',
  paisMoneda: 'COP',
  ...p,
});
const hoy = new Date(2026, 5, 20); // 20 de junio de 2026

describe('claveMes / monedaDeTransaccion', () => {
  it('lee fechas YYYY-MM-DD e ISO', () => {
    expect(claveMes('2026-03-09')).toBe('2026-03');
    expect(claveMes('2026-03-09T10:00:00.000Z')).toBe('2026-03');
    expect(claveMes('')).toBe('');
    expect(claveMes('basura')).toBe('');
  });

  it('sin paisMoneda se asume COP', () => {
    expect(monedaDeTransaccion({})).toBe('COP');
    expect(monedaDeTransaccion({ paisMoneda: 'CLP' })).toBe('CLP');
  });
});

describe('serieMensual', () => {
  it('devuelve exactamente N meses terminando en el mes actual, con ceros en los vacíos', () => {
    const s = serieMensual([], 6, 'COP', hoy);
    expect(s.map(p => p.clave)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']);
    expect(s.every(p => p.ingresos === 0 && p.gastos === 0 && p.balance === 0)).toBe(true);
  });

  it('12 meses cruzan el año', () => {
    const s = serieMensual([], 12, 'COP', hoy);
    expect(s[0].clave).toBe('2025-07');
    expect(s[11].clave).toBe('2026-06');
    expect(s).toHaveLength(12);
  });

  it('suma ingresos y gastos por mes con valores absolutos', () => {
    const s = serieMensual(
      [
        tx({ tipo: 'Ingreso', monto: 3_000_000, fecha: '2026-06-01' }),
        tx({ tipo: 'Ingreso', monto: 3_000_000, fecha: '2026-06-15' }),
        tx({ tipo: 'Gasto', monto: -500_000, fecha: '2026-06-03' }),
        tx({ tipo: 'Gasto', monto: 250_000, fecha: '2026-05-30' }),
      ],
      6,
      'COP',
      hoy
    );
    const jun = s.find(p => p.clave === '2026-06')!;
    const may = s.find(p => p.clave === '2026-05')!;
    expect(jun).toMatchObject({ ingresos: 6_000_000, gastos: 500_000, balance: 5_500_000 });
    expect(may).toMatchObject({ ingresos: 0, gastos: 250_000, balance: -250_000 });
  });

  it('ignora otra moneda y movimientos fuera de la ventana', () => {
    const s = serieMensual(
      [
        tx({ tipo: 'Gasto', monto: 100, fecha: '2026-06-02', paisMoneda: 'CLP' }),
        tx({ tipo: 'Gasto', monto: 100, fecha: '2025-12-31' }),
        tx({ tipo: 'Gasto', monto: 100, fecha: '2026-07-01' }),
        tx({ tipo: 'Gasto', monto: 100, fecha: 'sin fecha' }),
      ],
      6,
      'COP',
      hoy
    );
    expect(s.every(p => p.gastos === 0)).toBe(true);
    expect(serieMensual([tx({ tipo: 'Gasto', monto: 100, fecha: '2026-06-02', paisMoneda: 'CLP' })], 6, 'CLP', hoy)[5].gastos).toBe(100);
  });

  it('las transacciones antiguas sin paisMoneda cuentan como COP', () => {
    const legacy = { id: 'l', tipo: 'Ingreso', monto: 10, fecha: '2026-06-02', descripcion: 'x' } as Transaccion;
    expect(serieMensual([legacy], 6, 'COP', hoy)[5].ingresos).toBe(10);
    expect(serieMensual([legacy], 6, 'CLP', hoy)[5].ingresos).toBe(0);
  });

  it('reparte las compras en cuotas legacy mes a mes', () => {
    const s = serieMensual(
      [tx({ tipo: 'Gasto', monto: 300_000, fecha: '2026-05-10', cuotasTotal: 3 })],
      6,
      'COP',
      hoy
    );
    expect(s.find(p => p.clave === '2026-05')!.gastos).toBe(100_000);
    expect(s.find(p => p.clave === '2026-06')!.gastos).toBe(100_000);
    expect(s.find(p => p.clave === '2026-07')).toBeUndefined();
  });

  it('meses menores a 1 se tratan como 1', () => {
    expect(serieMensual([], 0, 'COP', hoy)).toHaveLength(1);
  });
});

describe('expandirCuotasLegacy', () => {
  it('genera una transacción por cuota y cruza el año', () => {
    const r = expandirCuotasLegacy([tx({ id: 'c', tipo: 'Gasto', monto: 1200, fecha: '2026-11-15', cuotasTotal: 4 })]);
    expect(r.map(c => c.fecha)).toEqual(['2026-11-15', '2026-12-15', '2027-01-15', '2027-02-15']);
    expect(r.map(c => c.monto)).toEqual([300, 300, 300, 300]);
    expect(r[0].id).toBe('c-cuota-1');
    expect(r[3].cuotaActual).toBe(4);
  });

  it('deja intactas las que ya son cuotas individuales y las compras sin cuotas', () => {
    const individual = tx({ tipo: 'Gasto', monto: 100, fecha: '2026-05-10', cuotasTotal: 3, idCuotaPrincipal: 'p' });
    const simple = tx({ tipo: 'Gasto', monto: 100, fecha: '2026-05-10' });
    const r = expandirCuotasLegacy([individual, simple]);
    expect(r).toEqual([individual, simple]);
  });
});
