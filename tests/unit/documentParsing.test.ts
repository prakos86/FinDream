import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { extractPdfText, normalizarMonto, spreadsheetToCsv } from '../../src/documentParsing';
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
