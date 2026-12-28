import { useEffect, useRef } from 'react';

const FOCUSABLES = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Foco inicial, trampa de Tab y restauración al cerrar. Escape solo actúa si `onEscape` está definido. */
export const useDialogoAccesible = (
  abierto: boolean,
  onEscape?: () => void,
  opts?: { restaurarFoco?: boolean; focoInicial?: () => HTMLElement | null },
) => {
  const ref = useRef<HTMLDivElement>(null);
  const previo = useRef<HTMLElement | null>(null);
  const restaurarFoco = opts?.restaurarFoco !== false;
  const focoInicial = opts?.focoInicial;

  useEffect(() => {
    if (!abierto) return;
    previo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const nodo = ref.current;
    const lista = () => Array.from(nodo?.querySelectorAll<HTMLElement>(FOCUSABLES) ?? []);
    const primero = focoInicial?.() ?? lista()[0] ?? nodo;
    primero?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onEscape?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = lista();
      if (!items.length) {
        e.preventDefault();
        nodo?.focus();
        return;
      }
      const first = items[0] as HTMLElement;
      const last = items[items.length - 1] as HTMLElement;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (restaurarFoco) previo.current?.focus?.();
    };
  }, [abierto, onEscape, restaurarFoco, focoInicial]);

  return ref;
};
