import React from 'react';

/**
 * Carga diferida de pantallas (PR #56): React.lazy que se puede volver a intentar y un límite de errores con
 * «Reintentar». Si la descarga del código falla (sin conexión y sin copia en caché, o versión nueva publicada y el
 * archivo anterior ya no existe), antes la pantalla podía quedar en blanco.
 */

export const esErrorDeChunkViejo = (e: unknown): boolean => {
  const msg = String((e as any)?.message ?? e ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading chunk|ChunkLoadError/i.test(msg);
};

export interface CargaDiferida<T extends React.ComponentType<any>> {
  Componente: React.LazyExoticComponent<T>;
  /** Vuelve a pedir el código (React.lazy guarda el fallo; hace falta una instancia nueva). */
  reintentar: () => void;
  precargar: () => void;
}

export function crearCargaDiferida<T extends React.ComponentType<any>>(cargar: () => Promise<{ default: T }>): CargaDiferida<T> {
  let promesa: Promise<{ default: T }> | null = null;
  const obtener = () => {
    if (!promesa) {
      promesa = cargar();
      // Si falla, se olvida para que el siguiente intento vuelva a descargar.
      promesa.catch(() => { promesa = null; });
    }
    return promesa;
  };
  const carga: CargaDiferida<T> = {
    Componente: React.lazy(obtener),
    reintentar: () => { promesa = null; carga.Componente = React.lazy(obtener); },
    precargar: () => { obtener().catch(() => {}); },
  };
  return carga;
}

interface LimiteProps {
  idioma: string;
  /** Se llama al pulsar «Reintentar», antes de volver a renderizar. */
  onReintentar: () => void;
  children: React.ReactNode;
}
interface LimiteState { error: unknown | null; fallos: number }

export class LimiteCargaPantalla extends React.Component<LimiteProps, LimiteState> {
  state: LimiteState = { error: null, fallos: 0 };

  static getDerivedStateFromError(error: unknown): Partial<LimiteState> {
    return { error };
  }

  reintentar = () => {
    const fallos = this.state.fallos + 1;
    // Segundo fallo seguido, o archivo de una versión anterior que ya no existe: recargar trae la versión actual.
    if (fallos >= 2 || esErrorDeChunkViejo(this.state.error)) {
      try {
        const clave = 'findream_recarga_chunk';
        if (!sessionStorage.getItem(clave)) {
          sessionStorage.setItem(clave, '1');
          window.location.reload();
          return;
        }
        sessionStorage.removeItem(clave);
      } catch { /* sin sessionStorage: se reintenta sin recargar */ }
    }
    (this as any).props.onReintentar();
    (this as any).setState({ error: null, fallos });
  };

  render() {
    if (this.state.error === null) return (this as any).props.children;
    const es = (this as any).props.idioma !== 'EN';
    return (
      <div role="alert" data-testid="error-carga-pantalla" className="mx-4 mt-4 bg-white rounded-3xl p-6 shadow-md border border-slate-200 text-center space-y-4">
        <p className="text-sm font-semibold text-slate-700">
          {es ? 'No pudimos cargar esta pantalla. Revisa tu conexión e inténtalo de nuevo.' : "We couldn't load this screen. Check your connection and try again."}
        </p>
        <button
          type="button"
          onClick={this.reintentar}
          className="min-h-[44px] px-6 rounded-xl bg-[#00796B] text-white text-xs font-black uppercase tracking-wide cursor-pointer"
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
