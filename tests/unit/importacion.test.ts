import { describe, it, expect } from 'vitest';
import {
  normalizarTexto,
  similitudDescripcion,
  diferenciaDias,
  esMovimientoDuplicado,
  deduplicarLote,
  separarDuplicados,
  interpretarMedioPago,
  inferirFormaPago,
  formaPagoMasFrecuente,
} from '../../src/importacion';
import type { Transaccion } from '../../src/types';

let n = 0;
const tx = (p: Partial<Transaccion> & Pick<Transaccion, 'monto' | 'descripcion' | 'fecha'>): Transaccion => ({
  id: `t${n++}`,
  tipo: 'Gasto',
  categoria: 'Otros',
  paisMoneda: 'COP',
  ...p,
});

describe('normalizarTexto', () => {
  it('quita tildes, signos, mayúsculas y espacios extra', () => {
    expect(normalizarTexto('  CAFÉ  Juan-Valdéz *Bogotá ')).toBe('cafe juan valdez bogota');
    expect(normalizarTexto(null)).toBe('');
    expect(normalizarTexto(undefined)).toBe('');
  });
});

describe('similitudDescripcion', () => {
  it('1 para textos iguales una vez normalizados', () => {
    expect(similitudDescripcion('Éxito', 'EXITO')).toBe(1);
  });
  it('1 cuando una descripción está contenida en la otra', () => {
    expect(similitudDescripcion('EXITO', 'Compra Éxito Calle 80')).toBe(1);
    expect(similitudDescripcion('Netflix', 'NETFLIX.COM')).toBe(1);
    expect(similitudDescripcion('Rappi', 'RAPPI*PEDIDO 123 BOGOTA')).toBe(1);
  });
  it('alta para descripciones del mismo comercio con otro formato', () => {
    expect(similitudDescripcion('UBER TRIP BOGOTA', 'Uber Trip')).toBe(1);
    expect(similitudDescripcion('Pago PSE Claro Hogar', 'CLARO HOGAR PAGO')).toBe(1);
  });
  it('baja para comercios distintos', () => {
    expect(similitudDescripcion('Uber Eats', 'Uber Trip')).toBeLessThan(0.5);
    expect(similitudDescripcion('Éxito', 'Carulla')).toBe(0);
  });
  it('vacías: solo coinciden entre sí', () => {
    expect(similitudDescripcion('', '')).toBe(1);
    expect(similitudDescripcion('', 'Éxito')).toBe(0);
  });
  it('solo palabras vacías no cuentan como parecidas', () => {
    expect(similitudDescripcion('Compra', 'Pago')).toBe(0);
  });
});

describe('diferenciaDias', () => {
  it('cuenta días enteros sin depender de la zona horaria', () => {
    expect(diferenciaDias('2026-11-01', '2026-11-01')).toBe(0);
    expect(diferenciaDias('2026-11-01', '2026-11-03')).toBe(2);
    expect(diferenciaDias('2026-11-01T23:30:00-05:00', '2026-11-02')).toBe(1);
  });
  it('Infinity si alguna fecha es inválida', () => {
    expect(diferenciaDias('no-fecha', '2026-11-01')).toBe(Infinity);
    expect(diferenciaDias(undefined, '2026-11-01')).toBe(Infinity);
  });
});

describe('esMovimientoDuplicado', () => {
  const base = tx({ monto: 120000, descripcion: 'EXITO CALLE 80', fecha: '2026-11-03' });

  it('mismo día, mismo monto y descripción parecida', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'Éxito', fecha: '2026-11-03' }), base)).toBe(true);
  });
  it('mismo día y monto pero otro comercio: no es duplicado', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'Carulla', fecha: '2026-11-03' }), base)).toBe(false);
  });
  it('monto distinto: no es duplicado', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120001, descripcion: 'EXITO CALLE 80', fecha: '2026-11-03' }), base)).toBe(false);
  });
  it('fecha a 1-2 días exige descripción casi idéntica', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'EXITO CALLE 80', fecha: '2026-11-05' }), base)).toBe(true);
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'Éxito', fecha: '2026-11-04' }), base)).toBe(true); // contenida = 1
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'Exito Express Calle 100', fecha: '2026-11-04' }), base)).toBe(false);
  });
  it('más de 2 días de diferencia: no es duplicado', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'EXITO CALLE 80', fecha: '2026-11-06' }), base)).toBe(false);
  });
  it('distinto tipo (gasto vs ingreso): no es duplicado', () => {
    expect(esMovimientoDuplicado(tx({ tipo: 'Ingreso', monto: 120000, descripcion: 'EXITO CALLE 80', fecha: '2026-11-03' }), base)).toBe(false);
  });
  it('distinta moneda: no es duplicado; sin moneda cuenta como COP', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'EXITO', fecha: '2026-11-03', paisMoneda: 'CLP' }), base)).toBe(false);
    const antiguo = tx({ monto: 120000, descripcion: 'EXITO', fecha: '2026-11-03' });
    delete (antiguo as any).paisMoneda;
    expect(esMovimientoDuplicado(antiguo, base)).toBe(true);
  });
  it('compara el monto en valor absoluto', () => {
    expect(esMovimientoDuplicado(tx({ monto: -120000, descripcion: 'EXITO', fecha: '2026-11-03' }), base)).toBe(true);
  });
  it('acepta fechas ISO con hora', () => {
    expect(esMovimientoDuplicado(tx({ monto: 120000, descripcion: 'EXITO', fecha: '2026-11-03T18:30:00.000Z' }), base)).toBe(true);
  });
});

describe('separarDuplicados: mismo extracto en PDF y luego en Excel', () => {
  // Lo que ya está guardado (viene del PDF) y lo que la IA devuelve al leer el Excel:
  // mismos 6 movimientos pero con descripciones escritas distinto.
  const delPdf = [
    tx({ monto: 120000, descripcion: 'EXITO CALLE 80 BOGOTA', fecha: '2026-11-03' }),
    tx({ monto: 38900, descripcion: 'NETFLIX.COM', fecha: '2026-11-05' }),
    tx({ monto: 245500, descripcion: 'Rappi*Pedido 4471', fecha: '2026-11-07' }),
    tx({ monto: 87000, descripcion: 'UBER TRIP', fecha: '2026-11-09' }),
    tx({ monto: 310000, descripcion: 'Pago PSE Claro Hogar', fecha: '2026-11-12' }),
    tx({ monto: 69550, descripcion: 'FARMATODO #123', fecha: '2026-11-14' }),
  ];
  const delExcel = [
    tx({ monto: 120000, descripcion: 'Éxito', fecha: '2026-11-03' }),
    tx({ monto: 38900, descripcion: 'Netflix', fecha: '2026-11-05' }),
    tx({ monto: 245500, descripcion: 'Rappi', fecha: '2026-11-07' }),
    tx({ monto: 87000, descripcion: 'Uber Trip Bogotá', fecha: '2026-11-09' }),
    tx({ monto: 310000, descripcion: 'Claro Hogar', fecha: '2026-11-12' }),
    tx({ monto: 69550, descripcion: 'Farmatodo', fecha: '2026-11-14' }),
  ];

  it('detecta los 6 como duplicados aunque cambie el texto', () => {
    const { nuevos, duplicados } = separarDuplicados(delExcel, delPdf);
    expect(duplicados).toHaveLength(6);
    expect(nuevos).toHaveLength(0);
  });

  it('el criterio estricto anterior (descripción idéntica) no los habría detectado', () => {
    const estricto = delExcel.filter(nt =>
      delPdf.some(ex => ex.monto === nt.monto && normalizarTexto(ex.descripcion) === normalizarTexto(nt.descripcion)),
    );
    expect(estricto).toHaveLength(0);
  });

  it('mezcla: separa nuevos de repetidos', () => {
    const extra = tx({ monto: 15000, descripcion: 'Tinto Juan Valdez', fecha: '2026-11-15' });
    const { nuevos, duplicados } = separarDuplicados([...delExcel.slice(0, 2), extra], delPdf);
    expect(duplicados.map(d => d.monto)).toEqual([120000, 38900]);
    expect(nuevos).toEqual([extra]);
  });

  it('sin movimientos guardados todo es nuevo', () => {
    const { nuevos, duplicados } = separarDuplicados(delExcel, []);
    expect(nuevos).toHaveLength(6);
    expect(duplicados).toHaveLength(0);
  });
});

describe('deduplicarLote', () => {
  it('quita el mismo gasto repetido dentro de la tanda aunque cambie el texto', () => {
    const lista = [
      tx({ monto: 50000, descripcion: 'Rappi', fecha: '2026-11-03' }),
      tx({ monto: 50000, descripcion: 'RAPPI*PEDIDO 99', fecha: '2026-11-03' }),
      tx({ monto: 50000, descripcion: 'Rappi', fecha: '2026-11-20' }),
    ];
    expect(deduplicarLote(lista)).toEqual([lista[0], lista[2]]);
  });
});

describe('interpretarMedioPago', () => {
  it.each([
    ['credito', 'credito'],
    ['Tarjeta de Crédito', 'credito'],
    ['credit card', 'credito'],
    ['CMR Falabella', 'credito'],
    ['debito', 'debito'],
    ['Tarjeta Débito', 'debito'],
    ['PSE', 'debito'],
    ['cuenta de ahorros', 'debito'],
    ['transferencia', 'transferencia'],
    ['Nequi', 'transferencia'],
    ['efectivo', 'efectivo'],
    ['cash', 'efectivo'],
  ])('%j -> %j', (entrada, esperado) => {
    expect(interpretarMedioPago(entrada)).toBe(esperado);
  });
  it.each([[null], [undefined], [''], ['desconocido'], [42], ['revisar']])('%j -> null', entrada => {
    expect(interpretarMedioPago(entrada)).toBeNull();
  });
});

describe('inferirFormaPago', () => {
  const base = ['Efectivo', 'Tarjeta de Débito', 'Tarjeta de Crédito', 'PSE / Débito', 'Transferencia Bancaria'];
  const conBancos = [...base, 'Bancolombia - Tarjeta de Débito', 'Bancolombia - Tarjeta de Crédito (Viajes)', 'Nequi - Cuenta'];

  it('usa el medio que infiere la IA', () => {
    expect(inferirFormaPago({ medioPago: 'credito', origen: 'extracto' }, base)).toBe('Tarjeta de Crédito');
    expect(inferirFormaPago({ medioPago: 'debito', origen: 'extracto' }, base)).toBe('Tarjeta de Débito');
    expect(inferirFormaPago({ medioPago: 'transferencia', origen: 'extracto' }, base)).toBe('Transferencia Bancaria');
    expect(inferirFormaPago({ medioPago: 'efectivo', origen: 'extracto' }, base)).toBe('Efectivo');
  });
  it('un extracto sin medio inferido ya no se asume de tarjeta de crédito: queda en la cuenta (débito)', () => {
    expect(inferirFormaPago({ origen: 'extracto' }, base)).toBe('Tarjeta de Débito');
    expect(inferirFormaPago({ medioPago: null, banco: null, origen: 'extracto' }, base)).toBe('Tarjeta de Débito');
  });
  it('una foto o video de recibo sin medio inferido queda en Efectivo', () => {
    expect(inferirFormaPago({ origen: 'recibo' }, base)).toBe('Efectivo');
  });
  it('el banco coincide con un producto del usuario', () => {
    expect(inferirFormaPago({ banco: 'Nequi', origen: 'extracto' }, conBancos)).toBe('Nequi - Cuenta');
    expect(inferirFormaPago({ banco: 'NEQUI', medioPago: 'credito', origen: 'extracto' }, conBancos)).toBe('Nequi - Cuenta');
  });
  it('con varios productos del mismo banco, prefiere el del medio inferido', () => {
    expect(inferirFormaPago({ banco: 'Bancolombia', medioPago: 'credito', origen: 'extracto' }, conBancos))
      .toBe('Bancolombia - Tarjeta de Crédito (Viajes)');
    expect(inferirFormaPago({ banco: 'Bancolombia', medioPago: 'debito', origen: 'extracto' }, conBancos))
      .toBe('Bancolombia - Tarjeta de Débito');
  });
  it('un banco sin producto del usuario cae al medio inferido', () => {
    expect(inferirFormaPago({ banco: 'Banco Raro', medioPago: 'debito', origen: 'extracto' }, conBancos)).toBe('Tarjeta de Débito');
  });
  it('tolera opciones sin tildes (perfiles antiguos)', () => {
    const sinTilde = ['Efectivo', 'Tarjeta de Debito', 'Tarjeta de Credito'];
    expect(inferirFormaPago({ medioPago: 'credito', origen: 'recibo' }, sinTilde)).toBe('Tarjeta de Credito');
  });
  it('si la opción no existe devuelve la primera disponible', () => {
    expect(inferirFormaPago({ medioPago: 'credito', origen: 'extracto' }, ['Solo esta'])).toBe('Solo esta');
  });
});

describe('formaPagoMasFrecuente', () => {
  it('devuelve la más repetida o el respaldo si la lista está vacía', () => {
    expect(formaPagoMasFrecuente(['A', 'B', 'B', 'C'], 'Z')).toBe('B');
    expect(formaPagoMasFrecuente([], 'Z')).toBe('Z');
  });
});
