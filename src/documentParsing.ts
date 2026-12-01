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

export const normalizarMonto = (valor: any): number => {
  if (valor === null || valor === undefined) return NaN;
  if (typeof valor === "number") {
    if (!isFinite(valor)) return NaN;
    return Math.round(valor);
  }
  if (typeof valor !== "string") {
    valor = String(valor);
  }
  let raw = valor.trim();
  if (!raw) return NaN;
  const esNegativo = /^\(.*\)$/.test(raw) || /^-/.test(raw);
  // quita TODO menos digitos, punto y coma
  let s = raw.replace(/[^0-9.,]/g, "");
  if (!s) return NaN;
  if (s.includes(".") && s.includes(",")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (s.includes(".")) {
    const parts = s.split(".");
    // Si hay mas de un punto -> todos son miles
    if (parts.length > 2) s = s.replace(/\./g, "");
    // Si el ultimo grupo tiene 3 digitos exactos -> separador de miles
    else if (parts[parts.length - 1].length === 3) s = s.replace(/\./g, "");
  } else if (s.includes(",")) {
    const parts = s.split(",");
    if (parts.length > 2) s = s.replace(/,/g, "");
    else if (parts[parts.length - 1].length === 3) s = s.replace(/,/g, "");
    else s = s.replace(",", ".");
  }
  let n = parseFloat(s);
  if (isNaN(n)) {
    // ultimo recurso: extraer solo digitos
    const soloDigitos = raw.replace(/\D/g, "");
    if (soloDigitos) n = parseInt(soloDigitos, 10);
  }
  if (isNaN(n)) return NaN;
  n = Math.round(n);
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
