// Utilidades puras para leer documentos (extractos) y normalizar montos.
// Se extrajeron de App.tsx tal cual para poder probarlas de forma aislada.

export const extractPdfText = async (file: File, password?: string): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
    password: password,
  });
  const pdf = await loadingTask.promise;
  let fullText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(' ');
    fullText += pageText + '\n';
  }
  return fullText;
};

/** Monedas sin centavos en la práctica: el punto/coma con 3 dígitos es separador de miles. */
const MONEDAS_SIN_CENTAVOS = ['COP', 'CLP'];

export interface OpcionesMonto {
  /** Moneda activa ('COP' | 'CLP' | 'USD' | ...). Por defecto 'COP'. */
  moneda?: string;
  /** Interpreta sufijos como "k", "mil", "M", "MM" o "millones" (lo usa el chat). */
  multiplicadores?: boolean;
}

/** Moneda activa según el país de la app ('CL' -> CLP; 'CO' y el resto -> COP). */
export const monedaDePais = (pais?: string): 'COP' | 'CLP' => (pais === 'CL' ? 'CLP' : 'COP');

/**
 * Convierte un monto escrito como texto (o número) a número, según la moneda activa.
 *
 * Reglas:
 * 1. Si hay punto Y coma, el que aparece al final es el decimal y el otro es de miles
 *    ('1.234,56' y '1,234.56' valen 1234.56 en cualquier moneda).
 * 2. Si un mismo separador aparece más de una vez, siempre es de miles ('1.234.567').
 * 3. Si aparece una sola vez:
 *    - COP/CLP (sin centavos): un grupo final de exactamente 3 dígitos es de miles
 *      ('1.234' y '1,234' valen 1234); con otra cantidad de dígitos es decimal ('45,5' = 45.5).
 *    - Otras monedas (p. ej. USD): el punto es decimal ('1.234' = 1.234) y la coma es de miles
 *      si tiene 3 dígitos detrás ('1,234' = 1234), o decimal en otro caso ('45,5' = 45.5).
 * 4. COP/CLP se redondean a entero; el resto de monedas conserva 2 decimales.
 * 5. Negativo con '-' al inicio o entre paréntesis. Devuelve NaN si no hay dígitos.
 */
export const normalizarMonto = (valor: any, opciones?: OpcionesMonto | string): number => {
  const opts: OpcionesMonto = typeof opciones === 'string' ? { moneda: opciones } : opciones || {};
  const moneda = (opts.moneda || 'COP').toUpperCase();
  const sinCentavos = MONEDAS_SIN_CENTAVOS.includes(moneda);
  const redondear = (n: number) => (sinCentavos ? Math.round(n) : Math.round(n * 100) / 100);

  if (valor === null || valor === undefined) return NaN;
  if (typeof valor === 'number') {
    if (!isFinite(valor)) return NaN;
    return redondear(valor);
  }
  if (typeof valor !== 'string') {
    valor = String(valor);
  }
  const raw = valor.trim();
  if (!raw) return NaN;
  const lowercase = raw.toLowerCase();

  let multiplicador = 1;
  if (opts.multiplicadores) {
    if (lowercase.includes('mill') || lowercase.includes('mm') || (lowercase.includes('m') && !lowercase.includes('mil'))) {
      multiplicador = 1000000;
    } else if (lowercase.includes('k') || lowercase.includes('mil')) {
      multiplicador = 1000;
    }
  }

  const esNegativo = /^\(.*\)$/.test(raw) || /^-/.test(raw);
  // quita TODO menos digitos, punto y coma
  let s = raw.replace(/[^0-9.,]/g, '');
  if (!s) return NaN;
  if (s.includes('.') && s.includes(',')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes('.')) {
    const parts = s.split('.');
    if (multiplicador > 1 && parts.length === 2) {
      // "1.5 M": el punto es decimal
    } else if (parts.length > 2) {
      s = s.replace(/\./g, '');
    } else if (sinCentavos && parts[1].length === 3) {
      s = s.replace(/\./g, '');
    }
  } else if (s.includes(',')) {
    const parts = s.split(',');
    if (multiplicador > 1 && parts.length === 2) {
      s = s.replace(',', '.');
    } else if (parts.length > 2) {
      s = s.replace(/,/g, '');
    } else if (parts[1].length === 3) {
      s = s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
  }
  let n = parseFloat(s);
  if (isNaN(n)) {
    // ultimo recurso: extraer solo digitos
    const soloDigitos = raw.replace(/\D/g, '');
    if (soloDigitos) n = parseInt(soloDigitos, 10);
  }
  if (isNaN(n)) return NaN;
  n = redondear(n * multiplicador);
  if (esNegativo) n = -Math.abs(n);
  return n;
};

/** Convierte un libro de Excel (.xlsx/.xls) en CSV usando solo la primera hoja. */
export const spreadsheetToCsv = async (data: ArrayBuffer): Promise<string> => {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(data, { type: 'array' });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_csv(worksheet);
};
