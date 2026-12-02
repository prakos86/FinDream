/**
 * Unidad de Fomento (UF) de Chile.
 * Valor oficial diario (Banco Central / CMF) publicado por la API pública y gratuita mindicador.cl:
 *   https://mindicador.cl/api/uf  ->  { serie: [{ fecha: '2026-12-01T03:00:00.000Z', valor: 41446.78 }] }
 */
export const UF_API_URL = 'https://mindicador.cl/api/uf';

/**
 * Valor de respaldo si la API no responde y no hay un valor guardado.
 * Es el valor publicado el 01-12-2026; la UF sube cada día (~0,03%), por eso la app
 * avisa cuando usa este valor ("aproximado").
 */
export const UF_VALOR_RESPALDO = 41446.78;
export const UF_FECHA_RESPALDO = '2026-12-01';

export interface ValorUF {
  valor: number; // pesos chilenos por 1 UF
  fecha: string; // YYYY-MM-DD de la UF
  esRespaldo: boolean; // true si no viene de la API (ni de un valor guardado de la API)
}

/** Lee la respuesta de mindicador.cl. Devuelve null si el formato no es el esperado. */
export const parsearRespuestaUF = (json: unknown): ValorUF | null => {
  const serie = (json as { serie?: unknown })?.serie;
  if (!Array.isArray(serie) || serie.length === 0) return null;
  const item = serie[0] as { fecha?: unknown; valor?: unknown };
  const valor = Number(item?.valor);
  if (!Number.isFinite(valor) || valor <= 0) return null;
  const fecha = typeof item.fecha === 'string' ? item.fecha.substring(0, 10) : '';
  return { valor, fecha, esRespaldo: false };
};

export const valorUFRespaldo = (): ValorUF => ({
  valor: UF_VALOR_RESPALDO,
  fecha: UF_FECHA_RESPALDO,
  esRespaldo: true,
});

/** UF -> CLP (pesos enteros). */
export const ufACLP = (uf: number, valorUF: number): number =>
  Number.isFinite(uf) && Number.isFinite(valorUF) && uf > 0 && valorUF > 0 ? Math.round(uf * valorUF) : 0;

/** CLP -> UF (2 decimales). */
export const clpAUF = (clp: number, valorUF: number): number =>
  Number.isFinite(clp) && Number.isFinite(valorUF) && clp > 0 && valorUF > 0
    ? Math.round((clp / valorUF) * 100) / 100
    : 0;

/** Formato "UF 1.234,56" (es-CL), sin decimales sobrantes. */
export const formatearUF = (uf: number): string =>
  `UF ${uf.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
