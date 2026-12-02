import { describe, it, expect } from 'vitest';
import type { GastoRecurrente } from '../../src/types';
import {
  DIAS_QUINCENA_DEFECTO,
  alternarDiaPago,
  coincideDiaPago,
  crearTransaccionRecurrente,
  debeRegistrarseHoy,
  diaEfectivoEnMes,
  diasPagoUnicos,
  factorMensual,
  fechaLocalISO,
  proximaFechaPago,
  tipoRecurrente,
  totalMensualRecurrentes,
  ultimoDiaDelMes,
} from '../../src/recurrentes';

const base: GastoRecurrente = {
  id: 'r1',
  nombre: 'Arriendo',
  monto: 800000,
  categoria: 'Vivienda',
  metodoPago: 'Transferencia Bancaria',
  frecuencia: 'Mensual',
  diasPago: [5],
  paisMoneda: 'COP',
  activo: true,
  autoRegistrar: true,
  notificacionActiva: false,
  avisoPrevio: false,
  fechaCreacion: '2026-01-01',
};
const sueldo: GastoRecurrente = {
  ...base,
  id: 's1',
  tipo: 'Ingreso',
  nombre: 'Sueldo',
  monto: 3000000,
  categoria: 'Ingresos',
  frecuencia: 'Quincenal',
  diasPago: [...DIAS_QUINCENA_DEFECTO],
};
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 10, 0, 0);

describe('tipoRecurrente', () => {
  it('los registros antiguos sin tipo son gastos', () => {
    expect(tipoRecurrente(base)).toBe('Gasto');
    expect(tipoRecurrente(sueldo)).toBe('Ingreso');
  });
});

describe('fin de mes', () => {
  it('último día del mes, incluyendo bisiestos', () => {
    expect(ultimoDiaDelMes(2026, 1)).toBe(28);
    expect(ultimoDiaDelMes(2028, 1)).toBe(29);
    expect(ultimoDiaDelMes(2026, 3)).toBe(30);
    expect(ultimoDiaDelMes(2026, 0)).toBe(31);
  });

  it('día 30 cae el 28 de febrero y el 29 en bisiesto', () => {
    expect(coincideDiaPago([15, 30], d(2026, 2, 28))).toBe(true);
    expect(coincideDiaPago([15, 30], d(2026, 2, 27))).toBe(false);
    expect(coincideDiaPago([15, 30], d(2028, 2, 28))).toBe(false);
    expect(coincideDiaPago([15, 30], d(2028, 2, 29))).toBe(true);
  });

  it('día 30 en meses de 30 y 31 días', () => {
    expect(coincideDiaPago([15, 30], d(2026, 4, 30))).toBe(true);
    expect(coincideDiaPago([15, 30], d(2026, 12, 30))).toBe(true);
    expect(coincideDiaPago([15, 30], d(2026, 12, 31))).toBe(false); // 30 no es 31 en un mes de 31 días
    expect(coincideDiaPago([15, 31], d(2026, 4, 30))).toBe(true); // 31 en un mes de 30 días
  });

  it('el día 15 coincide siempre', () => {
    expect(coincideDiaPago([15, 30], d(2026, 7, 15))).toBe(true);
    expect(coincideDiaPago([15, 30], d(2026, 7, 14))).toBe(false);
  });

  it('días 28 y 30 el 28 de febrero generan una sola coincidencia (una sola transacción)', () => {
    // [28, 30] el 28 de febrero coincide una sola vez (some), por lo tanto se registra una sola transacción
    expect(coincideDiaPago([28, 30], d(2026, 2, 28))).toBe(true);
  });

  it('diaEfectivoEnMes recorta al último día', () => {
    expect(diaEfectivoEnMes(30, 2026, 1)).toBe(28);
    expect(diaEfectivoEnMes(15, 2026, 1)).toBe(15);
  });
});

describe('fechaLocalISO', () => {
  it('usa la fecha local, no UTC', () => {
    expect(fechaLocalISO(new Date(2026, 0, 5, 23, 59, 0))).toBe('2026-01-05');
    expect(fechaLocalISO(new Date(2026, 11, 31, 0, 1, 0))).toBe('2026-12-31');
  });
});

describe('debeRegistrarseHoy', () => {
  it('registra el ingreso quincenal los días 15 y 30', () => {
    expect(debeRegistrarseHoy(sueldo, d(2026, 6, 15), 'COP')).toBe(true);
    expect(debeRegistrarseHoy(sueldo, d(2026, 6, 30), 'COP')).toBe(true);
    expect(debeRegistrarseHoy(sueldo, d(2026, 6, 16), 'COP')).toBe(false);
  });

  it('no registra si está pausado, sin auto-registro, de otro país o ya registrado hoy', () => {
    const hoy = d(2026, 6, 15);
    expect(debeRegistrarseHoy({ ...sueldo, activo: false }, hoy, 'COP')).toBe(false);
    expect(debeRegistrarseHoy({ ...sueldo, autoRegistrar: false }, hoy, 'COP')).toBe(false);
    expect(debeRegistrarseHoy(sueldo, hoy, 'CLP')).toBe(false);
    expect(debeRegistrarseHoy({ ...sueldo, ultimoRegistro: '2026-06-15' }, hoy, 'COP')).toBe(false);
    expect(debeRegistrarseHoy({ ...sueldo, ultimoRegistro: '2026-05-30' }, hoy, 'COP')).toBe(true);
  });

  it('los gastos existentes siguen funcionando igual', () => {
    expect(debeRegistrarseHoy(base, d(2026, 6, 5), 'COP')).toBe(true);
    expect(debeRegistrarseHoy(base, d(2026, 6, 6), 'COP')).toBe(false);
  });
});

describe('crearTransaccionRecurrente', () => {
  it('el gasto conserva el comportamiento anterior (monto negativo y categoría)', () => {
    const tx = crearTransaccionRecurrente(base, '2026-06-05');
    expect(tx).toMatchObject({
      id: 'rec-r1-2026-06-05',
      tipo: 'Gasto',
      monto: -800000,
      categoria: 'Vivienda',
      formaPago: 'Transferencia Bancaria',
      esRecurrente: true,
      idRecurrente: 'r1',
      paisMoneda: 'COP',
    });
  });

  it('el ingreso es positivo, de tipo Ingreso y sin categoría', () => {
    const tx = crearTransaccionRecurrente(sueldo, '2026-06-15');
    expect(tx.tipo).toBe('Ingreso');
    expect(tx.monto).toBe(3000000);
    expect(tx.categoria).toBeUndefined();
    expect(tx.descripcion).toBe('Sueldo');
    expect(tx.idRecurrente).toBe('s1');
    expect(tx.id).toBe('rec-s1-2026-06-15');
  });

  it('un monto guardado en negativo se normaliza', () => {
    expect(crearTransaccionRecurrente({ ...sueldo, monto: -100 }, '2026-06-15').monto).toBe(100);
  });
});

describe('totales mensuales', () => {
  it('factor mensual por frecuencia (sin días: valor típico)', () => {
    expect(factorMensual('Quincenal')).toBe(2);
    expect(factorMensual('Mensual')).toBe(1);
    expect(factorMensual('Bimestral')).toBe(0.5);
    expect(factorMensual('Semanal')).toBe(4.33);
  });

  it('quincenal e mensual: el total es monto × días elegidos', () => {
    expect(factorMensual('Quincenal', [15, 30])).toBe(2);
    expect(factorMensual('Quincenal', [30])).toBe(1);
    expect(factorMensual('Quincenal', [15])).toBe(1);
    expect(factorMensual('Quincenal', [5, 15, 30])).toBe(3);
    expect(factorMensual('Quincenal', [15, 15, 30])).toBe(2); // días repetidos
    expect(factorMensual('Mensual', [5])).toBe(1);
    expect(factorMensual('Mensual', [5, 20])).toBe(2);
  });

  it('un sueldo quincenal de 2.000.000 con solo el día 30 suma 2.000.000 al mes, no 4.000.000', () => {
    const unDia = { ...sueldo, monto: 2_000_000, diasPago: [30] };
    expect(totalMensualRecurrentes([unDia], 'Ingreso', 'COP')).toBe(2_000_000);
    expect(totalMensualRecurrentes([{ ...unDia, diasPago: [15, 30] }], 'Ingreso', 'COP')).toBe(4_000_000);
  });

  it('lo mismo aplica a un gasto quincenal', () => {
    const gasto = { ...base, frecuencia: 'Quincenal' as const, monto: 2_000_000, diasPago: [30] };
    expect(totalMensualRecurrentes([gasto], 'Gasto', 'COP')).toBe(2_000_000);
    expect(totalMensualRecurrentes([{ ...gasto, diasPago: [15, 30] }], 'Gasto', 'COP')).toBe(4_000_000);
  });

  it('separa gastos e ingresos y respeta país y estado', () => {
    const lista = [base, sueldo, { ...sueldo, id: 'x', activo: false }, { ...sueldo, id: 'y', paisMoneda: 'CLP' as const }];
    expect(totalMensualRecurrentes(lista, 'Ingreso', 'COP')).toBe(6000000); // 3.000.000 x 2 quincenas
    expect(totalMensualRecurrentes(lista, 'Gasto', 'COP')).toBe(800000);
    expect(totalMensualRecurrentes(lista, 'Ingreso', 'CLP')).toBe(6000000);
  });
});

describe('alternarDiaPago', () => {
  it('quita uno de los dos días preseleccionados (15 y 30)', () => {
    expect(alternarDiaPago([15, 30], 15)).toEqual([30]);
    expect(alternarDiaPago([15, 30], 30)).toEqual([15]);
  });

  it('no deja la lista vacía: el último día no se puede quitar', () => {
    expect(alternarDiaPago([30], 30)).toEqual([30]);
    expect(alternarDiaPago([15], 15)).toEqual([15]);
  });

  it('agrega un día y lo deja ordenado; ignora días inválidos', () => {
    expect(alternarDiaPago([15], 30)).toEqual([15, 30]);
    expect(alternarDiaPago([30], 5)).toEqual([5, 30]);
    expect(alternarDiaPago([15, 30], 0)).toEqual([15, 30]);
    expect(diasPagoUnicos([30, 15, 15, 99])).toEqual([15, 30]);
  });
});

describe('proximaFechaPago', () => {
  it('incluye hoy', () => {
    expect(fechaLocalISO(proximaFechaPago([15, 30], d(2026, 6, 15)))).toBe('2026-06-15');
  });

  it('pasa a la siguiente quincena', () => {
    expect(fechaLocalISO(proximaFechaPago([15, 30], d(2026, 6, 16)))).toBe('2026-06-30');
  });

  it('en febrero el día 30 es el 28', () => {
    expect(fechaLocalISO(proximaFechaPago([15, 30], d(2026, 2, 16)))).toBe('2026-02-28');
  });

  it('pasa al mes siguiente y cruza de año', () => {
    expect(fechaLocalISO(proximaFechaPago([15, 30], d(2026, 12, 31)))).toBe('2027-01-15');
    expect(fechaLocalISO(proximaFechaPago([5], d(2026, 6, 6)))).toBe('2026-07-05');
  });

  it('sin días configurados usa el día 1', () => {
    expect(fechaLocalISO(proximaFechaPago([], d(2026, 6, 6)))).toBe('2026-07-01');
  });
});
