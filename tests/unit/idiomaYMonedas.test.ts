import { describe, it, expect } from 'vitest';
import { formatearNumero, formatearDinero } from '../../src/formatoMoneda';
import { delPais } from '../../src/pais';
import { traducirFormaPago, traducirCategoria } from '../../src/etiquetas';

describe('formato de montos (QA M13 / CLP sin miles)', () => {
  it('agrupa miles con punto, también con 4 cifras', () => {
    expect(formatearNumero(5000)).toBe('5.000');
    expect(formatearNumero(1310600)).toBe('1.310.600');
  });
  it('pone el signo delante del símbolo', () => {
    expect(formatearDinero(-45990)).toBe('-$45.990');
    expect(formatearDinero(45990)).toBe('$45.990');
  });
  it('redondea y tolera valores inválidos', () => {
    expect(formatearDinero(1999.6)).toBe('$2.000');
    expect(formatearDinero(Number.NaN)).toBe('$0');
  });
});

describe('separación por país (QA M8)', () => {
  const suenos = [
    { id: 1, paisMoneda: 'COP' as const },
    { id: 2, paisMoneda: 'CLP' as const },
    { id: 3 },
  ];
  it('Chile solo ve sus sueños, sin conversión', () => {
    expect(delPais(suenos, 'CLP').map(s => s.id)).toEqual([2]);
  });
  it('datos sin país se tratan como Colombia', () => {
    expect(delPais(suenos, 'COP').map(s => s.id)).toEqual([1, 3]);
  });
});

describe('etiquetas en inglés (QA M13)', () => {
  it('traduce formas de pago y conserva las de español', () => {
    expect(traducirFormaPago('Efectivo', 'EN')).toBe('Cash');
    expect(traducirFormaPago('Bancolombia - Tarjeta de Crédito', 'EN')).toBe('Bancolombia - Credit Card');
    expect(traducirFormaPago('Webpay', 'EN')).toBe('Webpay');
    expect(traducirFormaPago('Efectivo', 'ES')).toBe('Efectivo');
  });
  it('traduce categorías predeterminadas', () => {
    expect(traducirCategoria('Alimentación', 'EN')).toBe('Food / Groceries');
    expect(traducirCategoria('Mi categoría', 'EN')).toBe('Mi categoría');
  });
});
