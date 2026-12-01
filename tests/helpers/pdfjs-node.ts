// En las pruebas (Node) se usa la compilacion "legacy" de pdfjs-dist. App usa la URL de un CDN
// como workerSrc, que Node no puede importar; aqui se ignora esa asignacion y pdfjs usa su worker local.
import * as legacy from 'pdfjs-dist/legacy/build/pdf.mjs';

export const getDocument = legacy.getDocument;
export const version = legacy.version;
export const GlobalWorkerOptions = {
  get workerSrc() {
    return legacy.GlobalWorkerOptions.workerSrc;
  },
  set workerSrc(_value: string) {
    /* ignorado en pruebas */
  },
};
