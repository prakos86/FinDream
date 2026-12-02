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
  aplicarEntradaCalculadoraCOP,
  formatearMontoCalculadoraCOP,
  gmfTopeExentoCOP,
  parsearMontoCalculadoraCOP,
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

describe('calculadora 4x1000: parseo y formato COP', () => {
  it('entiende 1.000.000, 1000000 y $ 1.000.000 como un millón', () => {
    for (const v of ['1.000.000', '1000000', '$ 1.000.000', '$1.000.000', '  1.000.000  ']) {
      expect(parsearMontoCalculadoraCOP(v), v).toBe(1_000_000);
    }
  });

  it('formatea con separador de miles es-CO y es estable al volver a parsear', () => {
    const texto = formatearMontoCalculadoraCOP(1_000_000);
    expect(texto).toBe('1.000.000');
    expect(parsearMontoCalculadoraCOP(texto)).toBe(1_000_000);
    expect(parsearMontoCalculadoraCOP(formatearMontoCalculadoraCOP(1_000_000))).toBe(1_000_000);
  });

  it('vacío, espacios o inválido dan 0', () => {
    expect(parsearMontoCalculadoraCOP('')).toBe(0);
    expect(parsearMontoCalculadoraCOP('   ')).toBe(0);
    expect(aplicarEntradaCalculadoraCOP('')).toEqual({ monto: 0, texto: '' });
    expect(aplicarEntradaCalculadoraCOP('   ', '1.000.000')).toEqual({ monto: 0, texto: '' });
  });

  it('pegar o escribir de cero 1.000.000 / 1000000 / $ 1.000.000 deja el campo formateado y el GMF en 4.000', () => {
    for (const v of ['1.000.000', '1000000', '$ 1.000.000']) {
      const r = aplicarEntradaCalculadoraCOP(v, '');
      expect(r, v).toEqual({ monto: 1_000_000, texto: '1.000.000' });
      expect(calcularGMF(r.monto), v).toBe(4_000);
    }
  });

  it('volver a escribir 1.000.000 sobre el valor ya formateado no lo concatena ni lo malinterpreta', () => {
    const primero = aplicarEntradaCalculadoraCOP('1.000.000', '');
    expect(primero).toEqual({ monto: 1_000_000, texto: '1.000.000' });
    // seleccionar todo y volver a pegar/escribir
    expect(aplicarEntradaCalculadoraCOP('1.000.000', primero.texto)).toEqual({ monto: 1_000_000, texto: '1.000.000' });
    expect(aplicarEntradaCalculadoraCOP('1000000', primero.texto)).toEqual({ monto: 1_000_000, texto: '1.000.000' });
    expect(aplicarEntradaCalculadoraCOP('$ 1.000.000', primero.texto)).toEqual({ monto: 1_000_000, texto: '1.000.000' });
    // escribir/pegar a continuación (sin borrar): no debe quedar 1.000.0001.000.000
    expect(aplicarEntradaCalculadoraCOP('1.000.0001.000.000', primero.texto)).toEqual({ monto: 1_000_000, texto: '1.000.000' });
    expect(aplicarEntradaCalculadoraCOP('1.000.000$ 1.000.000', primero.texto)).toEqual({ monto: 1_000_000, texto: '1.000.000' });
  });

  it('borrar y volver a escribir funciona', () => {
    const a = aplicarEntradaCalculadoraCOP('1.000.000', '');
    const b = aplicarEntradaCalculadoraCOP('', a.texto);
    expect(b).toEqual({ monto: 0, texto: '' });
    expect(aplicarEntradaCalculadoraCOP('1000000', b.texto)).toEqual({ monto: 1_000_000, texto: '1.000.000' });
  });

  it('seguir tipeando dígitos sobre un valor formateado no toma el punto como decimal', () => {
    // "1.000" + "0" => "1.0000": no es 1,00 sino 10.000
    const r = aplicarEntradaCalculadoraCOP('1.0000', '1.000');
    expect(r).toEqual({ monto: 10_000, texto: '10.000' });
    expect(aplicarEntradaCalculadoraCOP('1.000.0000', '1.000.000')).toEqual({ monto: 10_000_000, texto: '10.000.000' });
  });
});
