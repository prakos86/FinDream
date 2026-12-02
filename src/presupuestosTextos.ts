import type { MonedaPais } from './movimientos';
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
    limitePlaceholder: 'E.g. 800,000',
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

export const CLAVES_TEXTO_PRESUPUESTO = Object.keys(TEXTOS.ES) as ClaveTextoPresupuesto[];
export const TEXTOS_PRESUPUESTO = TEXTOS;

/** Formato de dinero de la moneda (igual que la tendencia mensual); con balances ocultos devuelve asteriscos. */
export const formatoMoneda = (n: number, moneda: MonedaPais, ocultar = false): string =>
  ocultar
    ? '******'
    : n.toLocaleString(moneda === 'CLP' ? 'es-CL' : 'es-CO', { style: 'currency', currency: moneda, maximumFractionDigits: 0 });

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
