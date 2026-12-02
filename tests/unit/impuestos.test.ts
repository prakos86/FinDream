import { describe, it, expect } from 'vitest';
import {
  GMF_TASA,
  GMF_TOPE_EXENTO_UVT,
  UVT_ANIO,
  UVT_COP,
  calcularGMF,
  calcularGMFConCuentaExenta,
  esSalidaGravadaGMF,
  estimarGMFDeMovimientos,
  gmfTopeExentoCOP,
} from '../../src/impuestos';

describe('constantes fiscales', () => {
  it('UVT 2026 = $52.374 (DIAN, Resolución 000238 de 2025)', () => {
    expect(UVT_ANIO).toBe(2026);
    expect(UVT_COP).toBe(52374);
  });

  it('4x1000 = 0,4% y tope exento de 350 UVT', () => {
    expect(GMF_TASA).toBe(0.004);
    expect(GMF_TOPE_EXENTO_UVT).toBe(350);
    expect(gmfTopeExentoCOP()).toBe(18_330_900);
    expect(gmfTopeExentoCOP(50000)).toBe(17_500_000);
  });
});

describe('calcularGMF', () => {
  it('0,4% redondeado al peso', () => {
    expect(calcularGMF(1_000_000)).toBe(4000);
    expect(calcularGMF(250_000)).toBe(1000);
    expect(calcularGMF(123_456)).toBe(494); // 493,824
  });

  it('montos inválidos o no positivos dan 0', () => {
    expect(calcularGMF(0)).toBe(0);
    expect(calcularGMF(-500)).toBe(0);
    expect(calcularGMF(NaN)).toBe(0);
    expect(calcularGMF(Infinity)).toBe(0);
  });
});

describe('calcularGMFConCuentaExenta', () => {
  it('no cobra hasta el tope mensual', () => {
    expect(calcularGMFConCuentaExenta(10_000_000)).toBe(0);
    expect(calcularGMFConCuentaExenta(gmfTopeExentoCOP())).toBe(0);
  });

  it('cobra solo sobre el exceso', () => {
    expect(calcularGMFConCuentaExenta(gmfTopeExentoCOP() + 1_000_000)).toBe(4000);
  });
});

describe('esSalidaGravadaGMF', () => {
  it('débito, transferencia, PSE y billeteras sí', () => {
    for (const f of ['Tarjeta de Débito', 'Tarjeta de Debito', 'Transferencia Bancaria', 'PSE', 'Nequi', 'Daviplata']) {
      expect(esSalidaGravadaGMF(f), f).toBe(true);
    }
  });

  it('efectivo, crédito o vacío no', () => {
    for (const f of ['Efectivo', 'Tarjeta de Crédito', 'Tarjeta de Credito', '', undefined]) {
      expect(esSalidaGravadaGMF(f as string | undefined), String(f)).toBe(false);
    }
  });
});

describe('estimarGMFDeMovimientos', () => {
  it('suma solo gastos con medio gravado', () => {
    const r = estimarGMFDeMovimientos([
      { tipo: 'Gasto', monto: 1_000_000, formaPago: 'PSE' },
      { tipo: 'Gasto', monto: -500_000, formaPago: 'Transferencia Bancaria' },
      { tipo: 'Gasto', monto: 900_000, formaPago: 'Efectivo' },
      { tipo: 'Ingreso', monto: 5_000_000, formaPago: 'Transferencia Bancaria' },
    ]);
    expect(r.base).toBe(1_500_000);
    expect(r.gmf).toBe(6000);
  });

  it('lista vacía', () => {
    expect(estimarGMFDeMovimientos([])).toEqual({ base: 0, gmf: 0 });
  });
});
