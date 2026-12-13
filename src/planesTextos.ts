// Textos (ES / EN) de planes, prueba, código de amigos y familia, y solo lectura.
import type { ErrorCanje, Plan, PlanPago } from './planes';

export type Idioma = 'ES' | 'EN';

/** Errores del canje de código: los del servidor más los del cliente. */
export type ErrorCodigo = ErrorCanje | 'FORMATO' | 'NO_DISPONIBLE' | 'SIN_SESION' | 'DEMASIADOS' | 'RED' | 'PLANES_APAGADOS';

const MESES_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** «13 ene 2027» / «Jan 13, 2027», en hora de Bogotá y sin depender de los datos de idioma del navegador. */
export const fechaLarga = (d: Date, idioma: Idioma): string => {
  const b = new Date(d.getTime() - 5 * 60 * 60 * 1000);
  const dia = b.getUTCDate();
  const anio = b.getUTCFullYear();
  return idioma === 'EN' ? `${MESES_EN[b.getUTCMonth()]} ${dia}, ${anio}` : `${dia} ${MESES_ES[b.getUTCMonth()]} ${anio}`;
};

export const textosPlanes = (idioma: Idioma) => {
  const es = idioma !== 'EN';
  const dias = (n: number) => (es ? (n === 1 ? '1 día' : `${n} días`) : n === 1 ? '1 day' : `${n} days`);
  const nombresPlan: Record<Plan, string> = es
    ? { prueba: 'Prueba', familia: 'Amigos y familia', mensual: 'Mensual', trimestral: 'Trimestral', anual: 'Anual' }
    : { prueba: 'Trial', familia: 'Friends & family', mensual: 'Monthly', trimestral: 'Quarterly', anual: 'Annual' };
  const errores: Record<ErrorCodigo, string> = es
    ? {
        CODIGO_NO_VALIDO: 'Ese código no es válido.',
        CODIGO_VENCIDO: 'Ese código ya venció.',
        CUPO_AGOTADO: 'Ese código ya alcanzó su cupo.',
        YA_USO_CODIGO: 'Esta cuenta ya canjeó un código.',
        PLAN_PAGO_ACTIVO: 'Ya tienes un plan de pago vigente.',
        SIN_PERFIL: 'Tu perfil aún no está listo. Inténtalo de nuevo en unos segundos.',
        FORMATO: 'Escribe un código válido (letras y números).',
        NO_DISPONIBLE: 'Los códigos no están disponibles por ahora. Inténtalo más tarde.',
        SIN_SESION: 'Inicia sesión para canjear un código.',
        DEMASIADOS: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
        RED: 'No se pudo canjear el código. Revisa tu conexión e inténtalo de nuevo.',
        PLANES_APAGADOS: 'Los códigos se podrán usar más adelante, cuando lancemos los planes. No guardamos el código que escribiste. Por ahora FinDream es gratis.',
      }
    : {
        CODIGO_NO_VALIDO: 'That code is not valid.',
        CODIGO_VENCIDO: 'That code has expired.',
        CUPO_AGOTADO: 'That code has reached its limit.',
        YA_USO_CODIGO: 'This account has already redeemed a code.',
        PLAN_PAGO_ACTIVO: 'You already have an active paid plan.',
        SIN_PERFIL: 'Your profile is not ready yet. Try again in a few seconds.',
        FORMATO: 'Enter a valid code (letters and numbers).',
        NO_DISPONIBLE: "Codes aren't available right now. Try again later.",
        SIN_SESION: 'Sign in to redeem a code.',
        DEMASIADOS: 'Too many attempts. Wait a few minutes and try again.',
        RED: 'Could not redeem the code. Check your connection and try again.',
        PLANES_APAGADOS: "Codes will work later, when we launch plans. We don't save the code you entered. For now FinDream is free.",
      };
  return {
    nombresPlan,
    errores,
    dias,
    fecha: (d: Date) => fechaLarga(d, idioma),
    // Mi Cuenta
    miPlan: es ? 'Mi plan' : 'My plan',
    verPlanes: es ? 'Ver planes' : 'See plans',
    revisando: es ? 'Revisando tu plan…' : 'Checking your plan…',
    sinDatosPlan: es ? 'Tu plan aparecerá aquí en unos segundos.' : 'Your plan will show up here in a few seconds.',
    quedan: (n: number) => (es ? `Te quedan ${dias(n)}` : `${dias(n)} left`),
    terminaEl: (d: Date) => (es ? `Termina el ${fechaLarga(d, idioma)}` : `Ends on ${fechaLarga(d, idioma)}`),
    terminoEl: (d: Date) => (es ? `Terminó el ${fechaLarga(d, idioma)}` : `Ended on ${fechaLarga(d, idioma)}`),
    planTermino: es ? 'Tu plan terminó' : 'Your plan has ended',
    aproximado: es ? 'No pudimos actualizar tu plan. Te mostramos una fecha aproximada.' : "We couldn't update your plan. We're showing an approximate date.",
    // Código
    tienesCodigo: es ? '¿Tienes un código?' : 'Have a code?',
    codigosNoActivos: es ? 'Los códigos todavía no están activos.' : "Codes aren't active yet.",
    placeholderCodigo: es ? 'Escribe tu código' : 'Enter your code',
    canjear: es ? 'Canjear' : 'Redeem',
    canjeando: es ? 'Canjeando…' : 'Redeeming…',
    codigoCanjeado: (c: string) => (es ? `Código canjeado: ${c}` : `Code redeemed: ${c}`),
    exitoCodigo: (meses: number, hasta: Date) =>
      es
        ? `Listo: sumaste ${meses} ${meses === 1 ? 'mes' : 'meses'}. Tu plan llega hasta el ${fechaLarga(hasta, idioma)}.`
        : `Done: you added ${meses} ${meses === 1 ? 'month' : 'months'}. Your plan runs until ${fechaLarga(hasta, idioma)}.`,
    // Pantalla de planes
    tituloPlanes: es ? 'Planes de FinDream' : 'FinDream plans',
    subtituloPlanes: es ? 'Compara los planes y sus precios.' : 'Compare the plans and their prices.',
    avisoPagos: es ? 'Los pagos llegarán pronto. Por ahora no se cobra nada.' : 'Payments are coming soon. Nothing is charged for now.',
    incluyeTodo: es
      ? 'Todos los planes incluyen FinDream completo: movimientos, recurrentes, sueños y Finn.'
      : 'All plans include the full FinDream: transactions, recurring items, dreams and Finn.',
    pruebaSinCosto: es ? 'Tu primer mes no tiene costo y no pedimos tarjeta.' : 'Your first month has no cost and we do not ask for a card.',
    despuesPrueba: (soloLectura: boolean) =>
      soloLectura
        ? (es
            ? 'Si tu plan termina, podrás seguir viendo todos tus datos, pero no agregar ni editar movimientos, recurrentes o sueños.'
            : 'If your plan ends, you will still be able to see all your data, but not add or edit transactions, recurring items or dreams.')
        : (es ? 'Si tu plan termina, por ahora puedes seguir usando FinDream.' : 'If your plan ends, for now you can keep using FinDream.'),
    codigoSuma: es
      ? '¿Tienes un código? Canjéalo aquí abajo. Sus meses se suman a tu plan.'
      : 'Have a code? Redeem it below. Its months are added to your plan.',
    recomendado: es ? 'Recomendado' : 'Recommended',
    periodo: (plan: PlanPago, monto: string) =>
      plan === 'mensual' ? (es ? 'al mes' : 'per month')
        : plan === 'trimestral' ? (es ? `${monto} cada 3 meses` : `${monto} every 3 months`)
          : (es ? `${monto} al año, en un solo pago` : `${monto} per year, one payment`),
    cerrar: es ? 'Cerrar' : 'Close',
    meses: (n: number) => (es ? (n === 1 ? '1 mes' : `${n} meses`) : n === 1 ? '1 month' : `${n} months`),
    alMes: (monto: string) => (es ? `≈ ${monto} al mes` : `≈ ${monto} per month`),
    ahorras: (pct: number) => (es ? `Ahorras ${pct} %` : `Save ${pct}%`),
    ahorroMonto: (monto: string) => (es ? `Pagas ${monto} menos que mes a mes` : `You pay ${monto} less than month by month`),
    precioPais: (moneda: string) => moneda === 'CLP'
      ? (es ? 'Precios en pesos chilenos (CLP).' : 'Prices in Chilean pesos (CLP).')
      : (es ? 'Precios en pesos colombianos (COP).' : 'Prices in Colombian pesos (COP).'),
    // Banners y avisos
    bannerTerminoTitulo: es ? 'Tu plan terminó' : 'Your plan has ended',
    bannerTerminoTexto: es
      ? 'Puedes ver todos tus datos, pero no agregar ni editar movimientos, recurrentes o sueños. ¿Tienes un código? Canjéalo para seguir.'
      : 'You can see all your data, but you cannot add or edit transactions, recurring items or dreams. Have a code? Redeem it to continue.',
    bannerPorVencer: (plan: Plan | null, n: number, soloLectura: boolean) => {
      const inicio = !plan || plan === 'prueba'
        ? (es ? `Tu prueba termina en ${dias(n)}` : `Your trial ends in ${dias(n)}`)
        : (es ? `Tu plan ${nombresPlan[plan]} termina en ${dias(n)}` : `Your ${nombresPlan[plan]} plan ends in ${dias(n)}`);
      const despues = soloLectura
        ? (es ? 'Después podrás ver tus datos, pero no agregar ni editar.' : 'Afterwards you will be able to see your data, but not add or edit.')
        : (es ? 'Mira los planes.' : 'See the plans.');
      return `${inicio}. ${despues}`;
    },
    avisoBloqueoTitulo: es ? 'Plan terminado' : 'Plan ended',
    avisoBloqueoTexto: es ? 'Pronto podrás elegir un plan. ¿Tienes un código? Canjéalo en Mi Cuenta.' : "You'll be able to choose a plan soon. Have a code? Redeem it in My account.",
    ocultarAviso: es ? 'Ocultar aviso' : 'Dismiss',
  };
};
