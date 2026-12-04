/**
 * Detección rápida de "cerraste la ventana de Google" (QA A1/Sheets).
 * Firebase tarda 5–15 s en notar que se cerró el popup (COOP bloquea window.closed),
 * y luego salía un error genérico. Cuando la ventana principal recupera el foco y el
 * popup no respondió en `esperaMs`, se considera cancelado.
 */
export class PopupCanceladoError extends Error {
  code = 'auth/popup-closed-by-user';
  constructor() {
    super('popup-closed-by-user');
  }
}

export const esCancelacionPopup = (e: unknown): boolean => {
  const code = (e as { code?: string } | null)?.code || '';
  return e instanceof PopupCanceladoError ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/user-cancelled';
};

export function conCancelacionRapida<T>(
  promesa: Promise<T>,
  opciones: { esperaMs?: number; ventana?: Pick<Window, 'addEventListener' | 'removeEventListener'> } = {}
): Promise<T> {
  const esperaMs = opciones.esperaMs ?? 4000;
  const ventana = opciones.ventana ?? (typeof window !== 'undefined' ? window : undefined);
  if (!ventana) return promesa;
  return new Promise<T>((resolve, reject) => {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    let terminado = false;
    const limpiar = () => {
      terminado = true;
      if (temporizador) clearTimeout(temporizador);
      ventana.removeEventListener('focus', alVolver);
    };
    function alVolver() {
      if (terminado) return;
      if (temporizador) clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        if (terminado) return;
        limpiar();
        reject(new PopupCanceladoError());
      }, esperaMs);
    }
    ventana.addEventListener('focus', alVolver);
    promesa.then(
      v => { if (!terminado) { limpiar(); resolve(v); } },
      e => { if (!terminado) { limpiar(); reject(e); } }
    );
  });
}
