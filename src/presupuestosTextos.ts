import type { MonedaPais } from './movimientos';
import { formatearDinero } from './formatoMoneda.js';
import type { AlertaPresupuesto } from './presupuestos';

export type Idioma = 'ES' | 'EN';

/** Textos de la sección Presupuestos (ES/EN). Los textos con `{x}` se completan con `llenar`. */
const TEXTOS = {
  ES: {
    titulo: 'Presupuestos del mes',
    diasRestantes: '{n} días restantes',
    unDiaRestante: '1 día restante',
    global: 'Presupuesto global',
    globalDesc: 'Todos los gastos del mes',
    globalNombre: 'tus gastos totales',
    vacio: 'Aún no tienes presupuestos. Define cuánto quieres gastar al mes por categoría o en total y te avisamos al llegar al 80% y al pasarte.',
    nuevo: 'Nuevo presupuesto',
    editar: 'Editar',
    eliminar: 'Eliminar',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    categoria: 'Categoría',
    limite: 'Límite mensual',
    limitePlaceholder: 'Ej. 800.000',
    sugerencia: 'Sugerido: {monto} (promedio de {n} meses)',
    sugerenciaUnMes: 'Sugerido: {monto} (según el mes anterior)',
    usarSugerencia: 'Usar',
    errorMonto: 'Escribe un monto mayor que 0.',
    errorCategoria: 'Elige una categoría.',
    todosCreados: 'Ya tienes presupuesto en todas las categorías.',
    gastado: 'Gastado',
    de: 'de',
    restante: 'Quedan {monto}',
    excedidoPor: 'Te pasaste por {monto}',
    porDia: 'Puedes gastar {monto} al día',
    estadoOk: 'Vas bien',
    estadoRiesgo: 'En riesgo',
    estadoExcedido: 'Excedido',
    confirmarTitulo: 'Eliminar presupuesto',
    confirmarMensaje: '¿Eliminar el presupuesto de "{nombre}"? Tus gastos no se tocan.',
    bannerExcedidos: '{n} presupuesto excedido',
    bannerExcedidosPlural: '{n} presupuestos excedidos',
    bannerRiesgo: '{n} en riesgo',
    bannerVer: 'Ver presupuestos',
    alertaRiesgoTitulo: 'Presupuesto al {pct}%',
    alertaRiesgoDetalle: 'Llevas {gastado} de {limite} en {nombre}. Quedan {restante}.',
    alertaExcedidoTitulo: 'Presupuesto excedido',
    alertaExcedidoDetalle: 'Te pasaste por {exceso} en {nombre} (límite {limite}).',
    cerrar: 'Cerrar',
    guardado: 'Presupuesto guardado',
    eliminado: 'Presupuesto eliminado',
    notifTitulo: 'Notificaciones de presupuesto',
    notifDescripcion: 'Recibe una notificación del sistema al llegar al 80% o pasarte de un presupuesto cuando FinDream no esté a la vista.',
    notifActivar: 'Activar notificaciones',
    notifDesactivar: 'Desactivar notificaciones',
    notifActivas: 'Activadas en este dispositivo',
    notifProbar: 'Enviar prueba',
    notifPruebaTitulo: 'FinDream: notificaciones activadas',
    notifPruebaCuerpo: 'Así te avisaremos cuando un presupuesto llegue al 80% o se pase del límite.',
    notifBloqueadas: 'Las notificaciones están bloqueadas para este sitio. Actívalas en los ajustes del navegador o del teléfono y vuelve a intentarlo.',
    notifIosInstalar: 'En iPhone y iPad primero agrega FinDream a la pantalla de inicio (Compartir > Agregar a inicio, iOS 16.4 o más) y ábrela desde ahí.',
    notifNoSoportado: 'Este navegador no permite notificaciones; seguirás viendo los avisos dentro de la app.',
    notifPendiente: 'No diste permiso, así que las notificaciones siguen desactivadas.',
    notifError: 'No se pudo mostrar la notificación de prueba.',
    notifPruebaEnviada: 'Prueba enviada. Si no la ves, revisa que el navegador y el sistema (modo No molestar) permitan notificaciones.',
    notifEnviando: 'Enviando prueba…',
    notifDesactivadas: 'Notificaciones desactivadas en este dispositivo.',
    notifNota: 'Solo avisa mientras la app esté abierta o en segundo plano.',
    notifPushActivo: 'También te avisamos con la app cerrada (revisión una vez al día).',
    notifPushError: 'No pudimos activar los avisos con la app cerrada. Las notificaciones en este dispositivo sí funcionan; vuelve a intentarlo más tarde.',
  },
  EN: {
    titulo: 'Monthly budgets',
    diasRestantes: '{n} days left',
    unDiaRestante: '1 day left',
    global: 'Overall budget',
    globalDesc: 'All spending this month',
    globalNombre: 'your total spending',
    vacio: "You don't have any budgets yet. Set how much you want to spend per month by category or overall, and we'll warn you at 80% and when you go over.",
    nuevo: 'New budget',
    editar: 'Edit',
    eliminar: 'Delete',
    guardar: 'Save',
    cancelar: 'Cancel',
    categoria: 'Category',
    limite: 'Monthly limit',
    limitePlaceholder: 'E.g. 800.000',
    sugerencia: 'Suggested: {monto} (average of {n} months)',
    sugerenciaUnMes: 'Suggested: {monto} (based on last month)',
    usarSugerencia: 'Use',
    errorMonto: 'Enter an amount greater than 0.',
    errorCategoria: 'Choose a category.',
    todosCreados: 'You already have a budget in every category.',
    gastado: 'Spent',
    de: 'of',
    restante: '{monto} left',
    excedidoPor: 'Over by {monto}',
    porDia: 'You can spend {monto} per day',
    estadoOk: 'On track',
    estadoRiesgo: 'At risk',
    estadoExcedido: 'Over budget',
    confirmarTitulo: 'Delete budget',
    confirmarMensaje: 'Delete the budget for "{nombre}"? Your expenses are not affected.',
    bannerExcedidos: '{n} budget exceeded',
    bannerExcedidosPlural: '{n} budgets exceeded',
    bannerRiesgo: '{n} at risk',
    bannerVer: 'View budgets',
    alertaRiesgoTitulo: 'Budget at {pct}%',
    alertaRiesgoDetalle: "You've spent {gastado} of {limite} on {nombre}. {restante} left.",
    alertaExcedidoTitulo: 'Budget exceeded',
    alertaExcedidoDetalle: "You're over by {exceso} on {nombre} (limit {limite}).",
    cerrar: 'Close',
    guardado: 'Budget saved',
    eliminado: 'Budget deleted',
    notifTitulo: 'Budget notifications',
    notifDescripcion: 'Get a system notification when a budget reaches 80% or goes over while FinDream is not in view.',
    notifActivar: 'Turn on notifications',
    notifDesactivar: 'Turn off notifications',
    notifActivas: 'On for this device',
    notifProbar: 'Send test',
    notifPruebaTitulo: 'FinDream: notifications on',
    notifPruebaCuerpo: "This is how we'll let you know when a budget reaches 80% or goes over its limit.",
    notifBloqueadas: 'Notifications are blocked for this site. Turn them on in your browser or phone settings and try again.',
    notifIosInstalar: 'On iPhone and iPad, first add FinDream to your Home Screen (Share > Add to Home Screen, iOS 16.4 or later) and open it from there.',
    notifNoSoportado: "This browser doesn't support notifications; you'll keep seeing in-app alerts.",
    notifPendiente: "You didn't grant permission, so notifications stay off.",
    notifError: "Couldn't show the test notification.",
    notifPruebaEnviada: "Test sent. If you don't see it, check that your browser and system (Do Not Disturb) allow notifications.",
    notifEnviando: 'Sending test…',
    notifDesactivadas: 'Notifications turned off on this device.',
    notifNota: 'Only alerts while the app is open or in the background.',
    notifPushActivo: "We'll also alert you with the app closed (checked once a day).",
    notifPushError: "We couldn't turn on alerts with the app closed. Notifications on this device still work; try again later.",
  },
} as const;

export type ClaveTextoPresupuesto = keyof typeof TEXTOS.ES;

/** Reemplaza `{x}` por los valores dados. */
export const llenar = (plantilla: string, valores: Record<string, string | number> = {}): string =>
  Object.entries(valores).reduce((txt, [k, v]) => txt.split(`{${k}}`).join(String(v)), plantilla);

export const textoPresupuesto = (
  idioma: Idioma,
  clave: ClaveTextoPresupuesto,
  valores?: Record<string, string | number>
): string => llenar(TEXTOS[idioma === 'EN' ? 'EN' : 'ES'][clave] || TEXTOS.ES[clave], valores);

/** Mensajes de estado que son confirmaciones (se pintan en verde, no en ámbar). */
export const MENSAJES_NOTIF_OK: ClaveTextoPresupuesto[] = ['notifPruebaEnviada', 'notifEnviando', 'notifDesactivadas'];

export const CLAVES_TEXTO_PRESUPUESTO = Object.keys(TEXTOS.ES) as ClaveTextoPresupuesto[];
export const TEXTOS_PRESUPUESTO = TEXTOS;

/** Formato de dinero de la moneda (igual que la tendencia mensual); con balances ocultos devuelve asteriscos. */
export const formatoMoneda = (n: number, moneda: MonedaPais, ocultar = false): string =>
  ocultar
    ? '******'
    : formatearDinero(n);

/** Título y detalle de un aviso, listos para mostrar (reutilizable por notificaciones push). */
export const mensajeAlerta = (
  alerta: AlertaPresupuesto,
  idioma: Idioma,
  opciones: { nombreCategoria?: string; ocultar?: boolean } = {}
): { titulo: string; detalle: string } => {
  const { estado } = alerta;
  const moneda = estado.presupuesto.moneda;
  const f = (n: number) => formatoMoneda(n, moneda, opciones.ocultar);
  const nombre = estado.presupuesto.categoria === null
    ? textoPresupuesto(idioma, 'globalNombre')
    : opciones.nombreCategoria || estado.presupuesto.categoria;
  if (alerta.nivel === 'excedido') {
    return {
      titulo: textoPresupuesto(idioma, 'alertaExcedidoTitulo'),
      detalle: textoPresupuesto(idioma, 'alertaExcedidoDetalle', {
        exceso: f(Math.abs(estado.restante)), nombre, limite: f(estado.limite),
      }),
    };
  }
  return {
    titulo: textoPresupuesto(idioma, 'alertaRiesgoTitulo', { pct: estado.porcentaje }),
    detalle: textoPresupuesto(idioma, 'alertaRiesgoDetalle', {
      gastado: f(estado.gastado), limite: f(estado.limite), nombre, restante: f(estado.restante),
    }),
  };
};
