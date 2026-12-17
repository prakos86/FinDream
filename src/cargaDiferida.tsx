import React from 'react';

/**
 * Carga diferida de pantallas (PR #56): React.lazy que se puede volver a intentar y un límite de errores con
 * «Reintentar». Si la descarga del código falla (sin conexión y sin copia en caché, o versión nueva publicada y el
 * archivo anterior ya no existe), antes la pantalla podía quedar en blanco.
 */

/** URL del archivo que no se pudo cargar, si el navegador la incluye en el mensaje (Chrome y Firefox sí; Safari no). */
export const urlDeErrorDeCarga = (e: unknown): string | null => {
  const msg = String((e as any)?.message ?? e ?? '');
  const m = msg.match(/https?:\/\/[^\s'")]+\.m?js(?:\?[^\s'")]*)?/i);
  return m ? m[0] : null;
};

/** Si no hay URL en el error, se busca entre los recursos descargados el archivo de esa pantalla (p. ej. «SuenosPanel-xxxx.js»). */
export const urlDeRecurso = (prefijo: string | undefined): string | null => {
  if (!prefijo || typeof performance === 'undefined' || !performance.getEntriesByType) return null;
  const lista = performance.getEntriesByType('resource').map(r => r.name).filter(n => new RegExp('/' + prefijo + '-[^/]*\\.js(\\?|$)').test(n));
  return lista.length ? lista[lista.length - 1] : null;
};

/** Si el código no llega ni falla en este tiempo, se muestra el aviso con «Reintentar» (UX retest PR #56, N7). */
export const TIEMPO_MAX_CARGA_MS = 15000;

export const conLimiteDeTiempo = <R,>(p: Promise<R>, ms: number = TIEMPO_MAX_CARGA_MS): Promise<R> =>
  new Promise<R>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Tiempo de carga agotado (timeout) al descargar la pantalla')), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });

/** ¿El error viene de descargar el código (o de que tardó demasiado)? Si no, es un error al mostrar la pantalla. */
export const esErrorDeCargaDeCodigo = (e: unknown): boolean => {
  const msg = String((e as any)?.message ?? e ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk|ChunkLoadError|timeout/i.test(msg);
};

/** No precargar con ahorro de datos activado o en redes 2G (UX retest PR #56, N3). */
export const convienePrecargar = (nav: any = typeof navigator !== 'undefined' ? navigator : undefined): boolean => {
  const c = nav?.connection;
  if (!c) return true;
  if (c.saveData) return false;
  return !/(^|-)2g$/.test(String(c.effectiveType ?? ''));
};

export const conConsulta = (url: string, intento: number): string => {
  const base = url.split('?')[0];
  return base + '?reintento=' + intento;
};

/** ¿El archivo ya no existe en el servidor (versión nueva publicada)? Un fallo de red o un 503 sin conexión no cuentan. */
export const archivoNoExiste = async (url: string | null): Promise<boolean> => {
  if (!url || typeof fetch !== 'function') return false;
  try {
    const r = await fetch(url.split('?')[0], { method: 'GET', cache: 'no-store' });
    // Si el archivo no existe, algunos servidores devuelven index.html (200) en su lugar: tampoco es JavaScript.
    const tipo = r.headers?.get?.('content-type') || '';
    return r.status === 404 || r.status === 410 || (r.status === 200 && /text\/html/i.test(tipo));
  } catch {
    return false;
  }
};

const importarUrl = (url: string): Promise<any> => new Function('u', 'return import(u)')(url);

export interface CargaDiferida<T extends React.ComponentType<any>> {
  Componente: React.LazyExoticComponent<T>;
  /**
   * Componente estable que en cada render usa el lazy vigente. Hay que usarlo en el JSX: el elemento
   * <carga.Componente /> queda guardado en los hijos del límite de errores y, al reintentar, seguiría usando
   * el lazy anterior con el fallo guardado (QA retest PR #56).
   */
  Vista: React.ComponentType<any>;
  /** Vuelve a pedir el código (React.lazy guarda el fallo; hace falta una instancia nueva). */
  reintentar: () => void;
  /**
   * Antes de reintentar: si el último fallo fue porque el archivo ya no existe (404, versión nueva), guarda la pestaña
   * y recarga la página para traer la versión actual. Si no, devuelve false y se reintenta en la misma pantalla.
   */
  recargarSiNoExiste: () => Promise<boolean>;
  precargar: () => void;
}

export function crearCargaDiferida<T extends React.ComponentType<any>>(
  cargar: () => Promise<{ default: T }>,
  prefijoArchivo?: string,
): CargaDiferida<T> {
  let promesa: Promise<{ default: T }> | null = null;
  let intentos = 0;
  let ultimoError: unknown = null;
  const obtener = () => {
    if (!promesa) {
      const url = intentos > 0 ? (urlDeErrorDeCarga(ultimoError) || urlDeRecurso(prefijoArchivo)) : null;
      // El navegador recuerda un módulo que falló y no lo vuelve a pedir: en el reintento se pide con otra URL (?reintento=N).
      promesa = conLimiteDeTiempo(url ? importarUrl(conConsulta(url, intentos)).then(m => ({ default: (m.default ?? m) as T })) : cargar());
      promesa.catch((e) => { ultimoError = e; promesa = null; });
    }
    return promesa;
  };
  const carga = {
    Componente: React.lazy(obtener),
    reintentar: () => { intentos += 1; promesa = null; carga.Componente = React.lazy(obtener); },
    recargarSiNoExiste: async () => {
      const url = urlDeErrorDeCarga(ultimoError) || urlDeRecurso(prefijoArchivo);
      if (!(await archivoNoExiste(url))) return false;
      try { window.location.reload(); return true; } catch { return false; }
    },
    precargar: () => { obtener().catch(() => {}); },
  };
  const resultado = carga as unknown as CargaDiferida<T>;
  resultado.Vista = (props: any) => React.createElement(carga.Componente, props);
  return resultado;
}

export const CLAVE_PESTANA_RECARGA = 'findream_pestana_tras_recarga';

/** Guarda la pestaña activa antes de recargar por un archivo viejo, para volver a ella. */
export const guardarPestanaParaRecarga = (pestana: string): void => {
  try { sessionStorage.setItem(CLAVE_PESTANA_RECARGA, pestana); } catch { /* sin sessionStorage */ }
};

/** Devuelve la pestaña guardada (una sola vez) si es válida. */
export const tomarPestanaTrasRecarga = (validas: readonly string[]): string | null => {
  try {
    const p = sessionStorage.getItem(CLAVE_PESTANA_RECARGA);
    if (p === null) return null;
    sessionStorage.removeItem(CLAVE_PESTANA_RECARGA);
    return validas.includes(p) ? p : null;
  } catch {
    return null;
  }
};

interface LimiteProps {
  idioma: string;
  /** Pestaña activa, para volver a ella si hay que recargar. */
  pestana?: string;
  /** Se llama al pulsar «Reintentar», antes de volver a renderizar. */
  onReintentar: () => void;
  /** true si el archivo ya no existe (404) y se recargó la página. */
  recargarSiNoExiste?: () => Promise<boolean>;
  children: React.ReactNode;
}
interface LimiteState { error: unknown | null; fallos: number }

export class LimiteCargaPantalla extends React.Component<LimiteProps, LimiteState> {
  state: LimiteState = { error: null, fallos: 0 };

  static getDerivedStateFromError(error: unknown): Partial<LimiteState> {
    return { error };
  }

  reintentarEnSitio = (fallos: number) => {
    (this as any).props.onReintentar();
    (this as any).setState({ error: null, fallos });
  };

  reintentar = () => {
    const fallos = this.state.fallos + 1;
    const props = (this as any).props;
    // El primer «Reintentar» siempre vuelve a pedir el código en la misma pantalla (QA PR #56: antes recargaba y caía en Movimientos).
    // Desde el segundo, si el archivo ya no existe (404 tras publicar una versión), se recarga y se vuelve a esta pestaña.
    if (fallos >= 2 && typeof props.recargarSiNoExiste === 'function') {
      props.recargarSiNoExiste().then((recargo: boolean) => { if (!recargo) this.reintentarEnSitio(fallos); });
      return;
    }
    this.reintentarEnSitio(fallos);
  };

  render() {
    if (this.state.error === null) return (this as any).props.children;
    const es = (this as any).props.idioma !== 'EN';
    const deCarga = esErrorDeCargaDeCodigo(this.state.error);
    return (
      <div role="alert" data-testid="error-carga-pantalla" className="mx-5 mt-5 bg-white rounded-3xl p-6 shadow-md border border-slate-200 text-center space-y-4">
        <p className="text-sm font-semibold text-slate-700">
          {deCarga
            ? (es ? 'No pudimos cargar esta pantalla. Revisa tu conexión e inténtalo de nuevo.' : "We couldn't load this screen. Check your connection and try again.")
            : (es ? 'Algo salió mal al mostrar esta pantalla.' : 'Something went wrong showing this screen.')}
        </p>
        <button
          type="button"
          onClick={this.reintentar}
          className="min-h-[44px] px-6 rounded-xl bg-[#00796B] text-white text-xs font-black uppercase tracking-wide cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00796B]/40 focus-visible:ring-offset-2"
        >
          {es ? 'Reintentar' : 'Try again'}
        </button>
      </div>
    );
  }
}

/** Pinta a sus hijos solo si siguen montados tras ms; si la carga termina antes, no se ve ningún destello. */
export const RetrasoAparicion: React.FC<{ ms?: number; children: React.ReactNode }> = ({ ms = 150, children }) => {
  const [visible, setVisible] = React.useState(ms <= 0);
  React.useEffect(() => {
    const t = setTimeout(() => setVisible(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return visible ? <>{children}</> : null;
};

/** Precarga cuando el navegador queda libre (o tras 2,5 s si no hay requestIdleCallback, p. ej. Safari). */
export const precargarEnReposo = (fn: () => void): (() => void) => {
  const w = window as any;
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(fn, { timeout: 4000 });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(fn, 2500);
  return () => window.clearTimeout(id);
};
