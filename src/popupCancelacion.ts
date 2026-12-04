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

export interface MensajeSheets { titulo: string; texto: string }

/**
 * Mensaje específico cuando falla la conexión con Google (QA ronda 2: salía siempre «No se pudo leer de Google Sheets»).
 * `msDesdeInicio` distingue una ventana que se cerró al instante (dominio no autorizado / bloqueada) de una cancelada por la persona.
 */
export const mensajeErrorGoogle = (e: unknown, idioma: 'ES' | 'EN', msDesdeInicio: number): MensajeSheets | null => {
  const es = idioma === 'ES';
  const code = (e as { code?: string } | null)?.code || '';
  if (code === 'auth/unauthorized-domain') {
    return es
      ? { titulo: 'Dominio no autorizado', texto: 'Google no permite iniciar sesión desde esta dirección (pasa en vistas previas). Abre la app en fin-dream.vercel.app.' }
      : { titulo: 'Domain not authorized', texto: 'Google sign-in is not allowed from this address (it happens on previews). Open the app at fin-dream.vercel.app.' };
  }
  if (code === 'auth/popup-blocked') {
    return es
      ? { titulo: 'Ventana bloqueada', texto: 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes de este sitio e inténtalo de nuevo.' }
      : { titulo: 'Pop-up blocked', texto: 'The browser blocked the Google window. Allow pop-ups for this site and try again.' };
  }
  if (code === 'auth/network-request-failed') {
    return es
      ? { titulo: 'Sin conexión', texto: 'No hay conexión con Google. Revisa tu internet e inténtalo de nuevo.' }
      : { titulo: 'No connection', texto: 'Could not reach Google. Check your internet and try again.' };
  }
  if (esCancelacionPopup(e)) {
    return msDesdeInicio < 1500
      ? (es
        ? { titulo: 'La ventana de Google se cerró', texto: 'Se cerró al instante: puede que este dominio no esté autorizado o el navegador la bloqueó. Prueba en fin-dream.vercel.app.' }
        : { titulo: 'The Google window closed', texto: 'It closed right away: this domain may not be authorized or the browser blocked it. Try at fin-dream.vercel.app.' })
      : (es
        ? { titulo: 'Cancelado', texto: 'Cerraste la ventana de Google; no se importó nada.' }
        : { titulo: 'Canceled', texto: 'You closed the Google window; nothing was imported.' });
  }
  return null;
};
