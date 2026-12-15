// Textos (ES / EN) de «Reportar un problema».
import type { ErrorReporte, TipoReporte } from './soporte';
import { MAX_DESCRIPCION } from './soporte';

export type IdiomaSoporte = 'ES' | 'EN';

export const textosSoporte = (idioma: IdiomaSoporte) => {
  const es = idioma !== 'EN';
  const tipos: Record<TipoReporte, string> = es
    ? { error: 'Algo no funciona', duda: 'Otra cosa', sugerencia: 'Sugerencia' }
    : { error: "Something isn't working", duda: 'Something else', sugerencia: 'Suggestion' };
  const errores: Record<ErrorReporte, string> = es
    ? {
        SIN_SESION: 'Inicia sesión para enviar un reporte.',
        LIMITE: 'Ya enviaste varios reportes hoy. Podrás enviar otro mañana.',
        DATOS: 'Revisa tu mensaje: escribe qué pasó (máximo 2.000 caracteres).',
        NO_DISPONIBLE: 'No pudimos recibir tu reporte por ahora. Inténtalo de nuevo en unos minutos.',
        RED: 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.',
      }
    : {
        SIN_SESION: 'Sign in to send a report.',
        LIMITE: "You've already sent several reports today. You can send another tomorrow.",
        DATOS: 'Check your message: tell us what happened (up to 2,000 characters).',
        NO_DISPONIBLE: "We couldn't receive your report right now. Try again in a few minutes.",
        RED: "Couldn't send it. Check your connection and try again.",
      };
  return {
    tipos,
    errores,
    titulo: es ? 'Ayuda y comentarios' : 'Help & feedback',
    entrada: es ? 'Reportar un problema' : 'Report a problem',
    sinSesion: es ? 'Para reportar un problema, inicia sesión con tu cuenta.' : 'To report a problem, sign in to your account.',
    vacio: es ? 'Escribe qué pasó para poder enviar el reporte.' : 'Tell us what happened to send the report.',
    largo: es ? 'Acorta tu mensaje a 2.000 caracteres.' : 'Shorten your message to 2,000 characters.',
    queTipo: es ? '¿Qué quieres contarnos?' : 'What would you like to tell us?',
    etiquetaDescripcion: es ? 'Cuéntanos qué pasó' : 'Tell us what happened',
    placeholder: es
      ? 'Describe qué estabas haciendo y qué esperabas que pasara.'
      : 'Describe what you were doing and what you expected to happen.',
    contador: (n: number) => `${n}/${MAX_DESCRIPCION}`,
    contacto: es ? 'Pueden contactarme por correo' : 'You may contact me by email',
    contactoAyuda: es
      ? 'Usaremos el correo de tu cuenta. Si no lo marcas, no lo guardamos.'
      : "We'll use your account email. If you leave it unchecked, we don't save it.",
    privacidad: es
      ? 'Enviamos tu mensaje, la pantalla en la que estabas, el idioma, el país, la versión de la app, el tipo de dispositivo y la fecha. El reporte queda asociado a tu cuenta. Tu correo solo se guarda si marcas la casilla de arriba. No enviamos tus movimientos, saldos ni datos bancarios. No escribas contraseñas ni datos de tarjetas.'
      : "We send your message, the screen you were on, the language, the country, the app version, your device type and the date. The report is linked to your account. Your email is only saved if you check the box above. We don't send your transactions, balances or bank details. Please don't type passwords or card numbers.",
    enviar: es ? 'Enviar reporte' : 'Send report',
    enviando: es ? 'Enviando…' : 'Sending…',
    exito: es ? '¡Gracias! Recibimos tu reporte y lo vamos a revisar.' : "Thank you! We received your report and we'll review it.",
    enviarOtro: es ? 'Enviar otro reporte' : 'Send another report',
  };
};
