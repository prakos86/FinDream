import type { GastoRecurrente, Transaccion } from './types';

/** Días de pago típicos de una quincena. 30 equivale a "fin de mes" (en febrero cae el 28/29). */
export const DIAS_QUINCENA_DEFECTO: number[] = [15, 30];

/** Ingreso recurrente nuevo: Mensual con un solo día, el 30 (fin de mes) (ronda QA #28). */
export const FRECUENCIA_INGRESO_DEFECTO = 'Mensual' as const;
export const DIAS_INGRESO_DEFECTO: number[] = [30];

/**
 * Días de pago al cambiar de frecuencia en el formulario (ronda QA #28):
 * - Mensual deja un solo día (antes quedaban 15 y 30 y decía «2 veces al mes») y conserva el que la persona eligió:
 *   el que tenía en Mensual antes de pasar a Quincenal; si no hay, el 30 (fin de mes) cuando está; si no, el primero.
 * - Quincenal sugiere 15 y 30 si aún no hay dos días.
 * - Semanal y Bimestral conservan los días.
 */
export const diasAlCambiarFrecuencia = (
  frecuencia: GastoRecurrente['frecuencia'],
  diasPago?: number[],
  diaMensualPrevio?: number,
): number[] => {
  const dias = diasPago || [];
  if (frecuencia === 'Mensual') {
    if (dias.length === 0) return [...DIAS_INGRESO_DEFECTO];
    // Conserva el día que la persona ya había elegido (Mensual → Quincenal → Mensual no lo pierde) y, si no hay,
    // el día de fin de mes (30) cuando está entre los días actuales: pasar de 15 y 30 a Mensual dejaba el 15.
    const previo = Number.isInteger(diaMensualPrevio) && (diaMensualPrevio as number) >= 1 && (diaMensualPrevio as number) <= 31 ? (diaMensualPrevio as number) : undefined;
    if (dias.length === 1) return [dias[0]];
    const sugeridos = dias.length === DIAS_QUINCENA_DEFECTO.length && DIAS_QUINCENA_DEFECTO.every((d, i) => d === dias[i]);
    if (previo !== undefined && (sugeridos || dias.includes(previo))) return [previo];
    if (dias.includes(DIAS_INGRESO_DEFECTO[0])) return [DIAS_INGRESO_DEFECTO[0]];
    return [dias[0]];
  }
  if (frecuencia === 'Quincenal' && dias.length < 2) return [...DIAS_QUINCENA_DEFECTO];
  return dias;
};

/** Tipo efectivo de un recurrente. Los registros anteriores a esta función no tienen el campo: son gastos. */
export const tipoRecurrente = (g: Pick<GastoRecurrente, 'tipo'>): 'Gasto' | 'Ingreso' =>
  g.tipo === 'Ingreso' ? 'Ingreso' : 'Gasto';

export const ultimoDiaDelMes = (anio: number, mes0: number): number =>
  new Date(anio, mes0 + 1, 0).getDate();

/** YYYY-MM-DD en hora local (toISOString usaría UTC y puede adelantar el día). */
export const fechaLocalISO = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * ¿Hoy toca registrar según los días de pago configurados?
 * Un día configurado mayor al último día del mes cuenta como "fin de mes":
 * por ejemplo 30 o 31 se registran el 28 de febrero (o 29 en bisiestos) y el 30 de abril.
 */
export const coincideDiaPago = (diasPago: number[], hoy: Date): boolean => {
  const diaHoy = hoy.getDate();
  const ultimo = ultimoDiaDelMes(hoy.getFullYear(), hoy.getMonth());
  return (diasPago || []).some(d => d === diaHoy || (diaHoy === ultimo && d > ultimo));
};

/** Condiciones para que el auto-registro genere hoy la transacción de un recurrente. */
export const debeRegistrarseHoy = (
  g: GastoRecurrente,
  hoy: Date,
  monedaActiva: 'CLP' | 'COP'
): boolean =>
  g.activo &&
  g.autoRegistrar &&
  g.paisMoneda === monedaActiva &&
  coincideDiaPago(g.diasPago, hoy) &&
  g.ultimoRegistro !== fechaLocalISO(hoy);

/**
 * Crea la transacción de un recurrente (gasto o ingreso).
 * Los gastos conservan el comportamiento anterior (monto negativo, con categoría);
 * los ingresos van en positivo y sin categoría, igual que los ingresos manuales.
 */
export const crearTransaccionRecurrente = (g: GastoRecurrente, fechaISO: string): Transaccion => {
  const esIngreso = tipoRecurrente(g) === 'Ingreso';
  const tx: Transaccion = {
    id: `rec-${g.id}-${fechaISO}`,
    descripcion: g.nombre,
    monto: esIngreso ? Math.abs(g.monto) : -Math.abs(g.monto),
    fecha: fechaISO,
    formaPago: g.metodoPago,
    tipo: esIngreso ? 'Ingreso' : 'Gasto',
    esRecurrente: true,
    idRecurrente: g.id,
    paisMoneda: g.paisMoneda,
  };
  if (!esIngreso) tx.categoria = g.categoria;
  return tx;
};

/** Días de pago únicos y válidos (1–31), en orden. */
export const diasPagoUnicos = (diasPago?: number[]): number[] =>
  [...new Set((diasPago || []).filter(d => Number.isInteger(d) && d >= 1 && d <= 31))].sort((a, b) => a - b);

/**
 * Alterna un día en la lista de cobro/pago.
 * Debe quedar al menos un día: si solo queda uno y se vuelve a tocar, no se quita.
 */
export const alternarDiaPago = (diasPago: number[] | undefined, dia: number): number[] => {
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) return diasPagoUnicos(diasPago);
  const actual = diasPagoUnicos(diasPago);
  if (actual.includes(dia)) {
    if (actual.length === 1) return actual;
    return actual.filter(d => d !== dia);
  }
  return [...actual, dia].sort((a, b) => a - b);
};

/**
 * Veces por mes que se registra un recurrente (para normalizar el total mensual).
 * En Mensual y Quincenal el factor es la cantidad de días elegidos: una quincena
 * de $2.000.000 con solo el día 30 cuenta 1× ($2.000.000), no 2×.
 * Si no hay días, se usa el valor típico de la frecuencia (quincenal = 2, mensual = 1).
 * Semanal y bimestral siguen la frecuencia (no se basan en días del mes).
 */
export const factorMensual = (frecuencia: GastoRecurrente['frecuencia'], diasPago?: number[]): number => {
  const dias = diasPagoUnicos(diasPago).length;
  switch (frecuencia) {
    case 'Semanal': return 4.33;
    case 'Bimestral': return 0.5;
    case 'Quincenal': return dias > 0 ? dias : 2;
    default: return dias > 0 ? dias : 1;
  }
};

/** Total mensual normalizado de los recurrentes activos de un tipo y moneda. */
export const totalMensualRecurrentes = (
  lista: GastoRecurrente[],
  tipo: 'Gasto' | 'Ingreso',
  moneda: 'CLP' | 'COP'
): number =>
  lista
    .filter(g => g.activo && g.paisMoneda === moneda && tipoRecurrente(g) === tipo)
    .reduce((sum, g) => sum + g.monto * factorMensual(g.frecuencia, g.diasPago), 0);

/** Día efectivo de pago en un mes: un día mayor al último del mes se recorta (30 → 28 en febrero). */
export const diaEfectivoEnMes = (dia: number, anio: number, mes0: number): number =>
  Math.min(dia, ultimoDiaDelMes(anio, mes0));

/**
 * Próxima fecha de pago (incluye hoy, para poder mostrar "HOY") respetando el fin de mes.
 */
export const proximaFechaPago = (diasPago: number[], hoy: Date = new Date()): Date => {
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dias = [...(diasPago?.length ? diasPago : [1])].sort((a, b) => a - b);
  for (let offset = 0; offset < 3; offset++) {
    const ref = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    const candidatas = dias
      .map(d => new Date(ref.getFullYear(), ref.getMonth(), diaEfectivoEnMes(d, ref.getFullYear(), ref.getMonth())))
      .filter(f => f.getTime() >= base.getTime())
      .sort((a, b) => a.getTime() - b.getTime());
    if (candidatas.length > 0) return candidatas[0];
  }
  return base;
};

/** País de un recurrente; sin paisMoneda (datos antiguos) se asume Colombia, como en delPais. */
const monedaDeRecurrente = (g: { paisMoneda?: string } | null | undefined): string => g?.paisMoneda || 'COP';

/**
 * Recurrentes leídos del documento único users/{uid} (cuentas que no son la del administrador).
 * Se cargan TODOS, de ambos países: la pantalla filtra por país al mostrarlos, y lo que se guarda
 * después es esta misma lista completa. Antes se filtraban aquí por el país activo y el siguiente
 * guardado escribía la lista recortada encima del documento, borrando los del otro país (QA C1).
 */
export const recurrentesDelDocumento = (raw: unknown): GastoRecurrente[] =>
  Array.isArray(raw) ? raw.filter(g => g && typeof g === 'object') as GastoRecurrente[] : [];

/**
 * Lista que se escribe en users/{uid}.gastosRecurrentes: la lista nueva más los recurrentes
 * de OTROS países que ya estaban guardados y no vienen en ella. Así, aunque alguna pantalla
 * entregue solo los del país activo, nunca se borran los del otro país (QA C1).
 * Borrar sigue funcionando para el país activo: lo que falta de ese país se da por eliminado.
 * Sin lista guardada conocida (aún no llega el primer snapshot) se escribe la lista tal cual.
 */
export const conservarRecurrentesDeOtrosPaises = (
  lista: GastoRecurrente[],
  guardados: GastoRecurrente[] | null | undefined,
  monedaActiva: 'COP' | 'CLP'
): GastoRecurrente[] => {
  if (!Array.isArray(guardados) || guardados.length === 0) return lista;
  const idsNuevos = new Set(lista.map(g => g?.id));
  const otrosPaises = guardados.filter(g =>
    g && monedaDeRecurrente(g) !== monedaActiva && !idsNuevos.has(g.id)
  );
  return otrosPaises.length === 0 ? lista : [...lista, ...otrosPaises];
};
