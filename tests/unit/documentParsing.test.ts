import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { extractPdfText, normalizarMonto, monedaDePais, spreadsheetToCsv } from '../../src/documentParsing';
import { makePdf } from '../helpers/makePdf';

const toFile = (bytes: Uint8Array, name: string, type: string) =>
  new File([bytes as BlobPart], name, { type });

describe('extractPdfText', () => {
  it('extrae el texto de cada pagina y lo separa con saltos de linea', async () => {
    const pdf = makePdf([['Extracto Bancolombia', 'Compra Exito 120.000'], ['Pagina dos 45.500']]);
    const text = await extractPdfText(toFile(pdf, 'extracto.pdf', 'application/pdf'));
    expect(text).toContain('Extracto Bancolombia');
    expect(text).toContain('Compra Exito 120.000');
    expect(text).toContain('Pagina dos 45.500');
    expect(text.indexOf('Extracto')).toBeLessThan(text.indexOf('Pagina dos'));
    // una linea por pagina
    expect(text.trim().split('\n')).toHaveLength(2);
  });

  it('rechaza un archivo que no es PDF', async () => {
    await expect(
      extractPdfText(toFile(new TextEncoder().encode('esto no es un pdf'), 'x.pdf', 'application/pdf')),
    ).rejects.toBeDefined();
  });
});

describe('spreadsheetToCsv', () => {
  const buildXlsx = (sheets: Record<string, any[][]>): ArrayBuffer => {
    const wb = XLSX.utils.book_new();
    for (const [name, rows] of Object.entries(sheets)) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
    }
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    return out;
  };

  it('convierte la primera hoja a CSV', async () => {
    const csv = await spreadsheetToCsv(
      buildXlsx({
        Movimientos: [
          ['Fecha', 'Descripcion', 'Valor'],
          ['2026-11-01', 'Exito', 120000],
          ['2026-11-02', 'Netflix', 38900],
        ],
      }),
    );
    expect(csv.trim().split('\n')).toEqual([
      'Fecha,Descripcion,Valor',
      '2026-11-01,Exito,120000',
      '2026-11-02,Netflix,38900',
    ]);
  });

  it('ignora las hojas posteriores a la primera', async () => {
    const csv = await spreadsheetToCsv(
      buildXlsx({ Uno: [['a', 'b']], Dos: [['no', 'debe aparecer']] }),
    );
    expect(csv).toContain('a,b');
    expect(csv).not.toContain('debe aparecer');
  });

  it('entrecomilla valores con comas', async () => {
    const csv = await spreadsheetToCsv(buildXlsx({ H: [['Comercio, S.A.', 10]] }));
    expect(csv.trim()).toBe('"Comercio, S.A.",10');
  });
});

describe('normalizarMonto', () => {
  it.each([
    ['120.000', 120000], // COP: punto = miles
    ['$ 1.250.000', 1250000],
    ['1.250.000,50', 1250001], // coma decimal, se redondea
    ['1,250,000.40', 1250000], // formato US
    ['45,5', 46], // coma decimal
    ['45.5', 46],
    ['1,234', 1234], // 3 digitos tras la coma = miles
    ['1.234', 1234],
    ['-50.000', -50000],
    ['(50.000)', -50000], // contable
    ['  $75.000 COP ', 75000],
    [12345.6, 12346],
    [0, 0],
    ['0', 0],
  ])('normaliza %j -> %j', (entrada, esperado) => {
    expect(normalizarMonto(entrada)).toBe(esperado);
  });

  it.each([[null], [undefined], [''], ['   '], ['abc'], [NaN], [Infinity], ['$']])(
    'devuelve NaN para %j',
    entrada => {
      expect(normalizarMonto(entrada)).toBeNaN();
    },
  );

  it('convierte valores no string a string', () => {
    expect(normalizarMonto(true as any)).toBeNaN();
    expect(normalizarMonto(['1.500'] as any)).toBe(1500);
  });
});

describe('normalizarMonto según la moneda activa', () => {
  // Regla: COP/CLP no usan centavos, así que un único separador seguido de exactamente
  // 3 dígitos es de miles. En otras monedas (USD) el punto es decimal.
  it.each([
    ['COP', '1.234', 1234],
    ['COP', '1,234', 1234],
    ['CLP', '1.234', 1234],
    ['CLP', '1,234', 1234],
    ['COP', '12.345', 12345],
    ['COP', '1.234.567', 1234567],
    ['COP', '1,234,567', 1234567],
    ['COP', '45,5', 46], // otra cantidad de dígitos = decimal, se redondea
    ['COP', '1.234,56', 1235], // decimales explícitos: el último separador manda
    ['COP', '1,234.56', 1235],
    ['CLP', '1.234,56', 1235],
  ])('%s: %j -> %j', (moneda, entrada, esperado) => {
    expect(normalizarMonto(entrada, moneda)).toBe(esperado);
  });

  it.each([
    ['1.234', 1.23], // el punto es decimal en USD
    ['1,234', 1234], // coma + 3 dígitos = miles (formato en-US)
    ['1,234.56', 1234.56],
    ['1.234,56', 1234.56],
    ['12.5', 12.5],
    ['45,5', 45.5],
    ['1,234,567.89', 1234567.89],
    ['$ 19.99', 19.99],
    ['(19.99)', -19.99],
  ])('USD: %j -> %j', (entrada, esperado) => {
    expect(normalizarMonto(entrada, 'USD')).toBe(esperado);
  });

  it('USD conserva centavos en números y redondea a 2 decimales', () => {
    expect(normalizarMonto(12.345, 'USD')).toBe(12.35);
    expect(normalizarMonto(12.349, 'COP')).toBe(12);
  });

  it('sin moneda se comporta como COP (compatibilidad)', () => {
    expect(normalizarMonto('1.234')).toBe(1234);
    expect(normalizarMonto('1,234')).toBe(1234);
  });

  it('acepta la moneda como string o dentro de opciones, sin importar mayúsculas', () => {
    expect(normalizarMonto('1.234', 'usd')).toBe(1.23);
    expect(normalizarMonto('1.234', { moneda: 'USD' })).toBe(1.23);
  });

  it('monedaDePais: CL -> CLP; CO y el resto -> COP', () => {
    expect(monedaDePais('CL')).toBe('CLP');
    expect(monedaDePais('CO')).toBe('COP');
    expect(monedaDePais(undefined)).toBe('COP');
  });

  describe('multiplicadores (chat)', () => {
    const op = { moneda: 'COP', multiplicadores: true };
    it.each([
      ['50k', 50000],
      ['50 mil', 50000],
      ['1.5 M', 1500000],
      ['2 millones', 2000000],
      ['1,5 millones', 1500000],
      ['3MM', 3000000],
      ['120.000', 120000],
      ['1.234', 1234],
      ['-20k', -20000],
    ])('%j -> %j', (entrada, esperado) => {
      expect(normalizarMonto(entrada, op)).toBe(esperado);
    });

    it('sin la opción, los sufijos se ignoran', () => {
      expect(normalizarMonto('50k')).toBe(50);
    });
  });
});
