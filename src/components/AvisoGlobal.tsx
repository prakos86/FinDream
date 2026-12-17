import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, AlertTriangle, X } from 'lucide-react';

/** Duración por defecto del aviso global (la que ya usaba `triggerDynamicIsland`). */
export const DURACION_AVISO_MS = 4500;
/** Duración del aviso de modo local en `useFirestore`. */
export const DURACION_AVISO_LOCAL_MS = 8000;

export type AvisoNotch = { text: string; subtext: string; isPositive: boolean; /** Aviso informativo: sin icono de alerta (p. ej. tope diario de IA). */ neutro?: boolean };

export type TriggerAviso = (text: string, subtext: string, isPositive: boolean, durationMs?: number, opciones?: { neutro?: boolean }) => void;

/**
 * Estado y temporizador de los avisos globales (la "Dynamic Island").
 * Un aviso nuevo cancela el cierre del anterior, para que no desaparezca antes de tiempo.
 */
export function useAvisoGlobal() {
  const [aviso, setAviso] = useState<AvisoNotch | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limpiarTimeout = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => limpiarTimeout, [limpiarTimeout]);

  const cerrar = useCallback(() => {
    limpiarTimeout();
    setAviso(null);
  }, [limpiarTimeout]);

  const triggerDynamicIsland = useCallback<TriggerAviso>((text, subtext, isPositive, durationMs = DURACION_AVISO_MS, opciones) => {
    limpiarTimeout();
    setAviso({ text, subtext, isPositive, neutro: opciones?.neutro === true });
    timeoutRef.current = setTimeout(() => {
      setAviso(null);
      timeoutRef.current = null;
    }, durationMs);
  }, [limpiarTimeout]);

  return { aviso, triggerDynamicIsland, cerrar };
}

interface AvisoGlobalProps {
  aviso: AvisoNotch | null;
  onCerrar?: () => void;
  etiquetaCerrar?: string;
}

/** Pastilla compacta en la parte superior: se lee bien sobre el fondo claro de la app y el bloqueo oscuro. */
export const AvisoGlobal: React.FC<AvisoGlobalProps> = ({
  aviso,
  onCerrar,
  etiquetaCerrar = 'Cerrar',
}) => {
  if (!aviso) return null;
  const positivo = aviso.isPositive;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="aviso-global"
      data-positivo={positivo ? 'si' : 'no'}
      className={`pointer-events-auto flex items-start gap-2 w-full px-3.5 py-2.5 rounded-2xl shadow-xl border backdrop-blur-md animate-fade-in ${
        positivo || aviso.neutro
          ? 'bg-slate-900/95 border-teal-400/40 text-white'
          : 'bg-slate-900/95 border-rose-400/40 text-white'
      }`}
    >
      {aviso.neutro
        ? null
        : positivo
          ? <Check className="w-4 h-4 mt-0.5 shrink-0 text-teal-300" aria-hidden="true" />
          : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />}
      <div className="flex-1 min-w-0">
        <p className="text-xs font-black leading-tight">{aviso.text}</p>
        {aviso.subtext
          ? <p className="text-[11px] font-medium leading-snug text-white/80 mt-0.5">{aviso.subtext}</p>
          : null}
      </div>
      {onCerrar
        ? (
          <button
            type="button"
            aria-label={etiquetaCerrar}
            onClick={onCerrar}
            className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer shrink-0 text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )
        : null}
    </div>
  );
};

interface CapaAvisosProps {
  aviso: AvisoNotch | null;
  onCerrarAviso: () => void;
  etiquetaCerrar?: string;
  children?: React.ReactNode;
}

/**
 * Capa superior compartida: el aviso global va primero y, debajo, los toasts de presupuesto
 * (sin duplicarlos ni superponerlos). Deja libres las esquinas de la cabecera (logo y "Mi Cuenta").
 */
export const CapaAvisos: React.FC<CapaAvisosProps> = ({
  aviso,
  onCerrarAviso,
  etiquetaCerrar,
  children,
}) => {
  if (!aviso && !children) return null;
  return (
    <div
      data-testid="capa-avisos"
      className="absolute top-[calc(4.75rem+env(safe-area-inset-top,0px))] inset-x-0 z-[10000] flex flex-col items-center gap-2 px-12 pointer-events-none lg:inset-x-auto lg:right-6 lg:top-20 lg:w-96 lg:px-0 lg:items-end"
      style={{ paddingTop: 'max(0.25rem, env(safe-area-inset-top, 0px))' }}
    >
      <div className="w-full max-w-sm space-y-2 flex flex-col items-center">
        <AvisoGlobal aviso={aviso} onCerrar={onCerrarAviso} etiquetaCerrar={etiquetaCerrar} />
        {children}
      </div>
    </div>
  );
};
