// «Reportar un problema» (Mi Cuenta): tipos, límites, armado de la solicitud y envío a /api/soporte/reportar.
// Lo comparten el cliente y el servidor (api/_lib/soporte). Nunca se adjuntan movimientos, saldos, montos ni tokens:
// solo el mensaje del usuario y un contexto técnico mínimo.

export const TIPOS_REPORTE = ['error', 'duda', 'sugerencia'] as const;
export type TipoReporte = (typeof TIPOS_REPORTE)[number];

export const MAX_DESCRIPCION = 2000;
/** Reportes por usuario y día (hora de Bogotá). */
export const LIMITE_DIARIO_REPORTES = 5;
export const RUTA_REPORTE = '/api/soporte/reportar';

export type IdiomaReporte = 'ES' | 'EN';
export type PaisReporte = 'CO' | 'CL';

export interface SolicitudReporte {
  tipo: TipoReporte;
  descripcion: string;
  /** Casilla «Pueden contactarme por correo»: el servidor usa el correo de la sesión, nunca uno enviado por el cliente. */
  contactoPorCorreo: boolean;
  /** Pantalla (pestaña) en la que estaba el usuario. */
  pantalla: string;
  idioma: IdiomaReporte;
  version: string;
  pais: PaisReporte;
}

declare const __APP_VERSION__: string | undefined;

/** Versión de la app: los 7 primeros caracteres del commit con el que se compiló (`dev` en desarrollo y pruebas). */
export const versionApp = (): string =>
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

export const descripcionValida = (texto: string): boolean => {
  const t = texto.trim();
  return t.length > 0 && Array.from(t).length <= MAX_DESCRIPCION;
};

export const armarSolicitud = (d: {
  tipo: TipoReporte;
  descripcion: string;
  contactoPorCorreo: boolean;
  pantalla: string;
  idioma: IdiomaReporte;
  pais: PaisReporte;
  version?: string;
}): SolicitudReporte => ({
  tipo: d.tipo,
  descripcion: d.descripcion.trim(),
  contactoPorCorreo: d.contactoPorCorreo === true,
  pantalla: d.pantalla,
  idioma: d.idioma === 'EN' ? 'EN' : 'ES',
  version: d.version ?? versionApp(),
  pais: d.pais === 'CL' ? 'CL' : 'CO',
});

export type ErrorReporte = 'SIN_SESION' | 'LIMITE' | 'DATOS' | 'NO_DISPONIBLE' | 'RED';
export type ResultadoReporte = { ok: true } | { ok: false; error: ErrorReporte };

type FetchApi = (input: string, init?: RequestInit) => Promise<Response>;

/** Envía el reporte. `fetchApi` es apiFetch (agrega el ID token de Firebase). Nunca lanza. */
export const enviarReporte = async (fetchApi: FetchApi, solicitud: SolicitudReporte): Promise<ResultadoReporte> => {
  try {
    const res = await fetchApi(RUTA_REPORTE, { method: 'POST', body: JSON.stringify(solicitud) });
    if (res.ok) return { ok: true };
    if (res.status === 401) return { ok: false, error: 'SIN_SESION' };
    if (res.status === 429) return { ok: false, error: 'LIMITE' };
    if (res.status === 400) return { ok: false, error: 'DATOS' };
    return { ok: false, error: 'NO_DISPONIBLE' };
  } catch {
    return { ok: false, error: 'RED' };
  }
};
