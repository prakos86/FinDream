/**
 * Primer uso guiado (revisión UX 1, A3): país → primer sueño → primer movimiento → Mi Ruta.
 * Se muestra una sola vez por usuario y solo a cuentas nuevas; las cuentas existentes nunca lo ven.
 */
import type { Transaccion, TipoMovimiento } from './types';
import { descripcionPorDefecto, CATEGORIA_POR_DEFECTO } from './formularioMovimiento';
import { formatearNumero } from './formatoMoneda';

export type PasoPrimerUso = 'pais' | 'sueno' | 'movimiento' | 'listo';
export const PASOS_PRIMER_USO: PasoPrimerUso[] = ['pais', 'sueno', 'movimiento', 'listo'];

/** Clave por usuario en localStorage (la marca también se guarda en `users/{uid}.primerUsoCompletado`). */
export const clavePrimerUso = (uid: string): string => `findream_primer_uso_v1_${uid}`;

/** Una cuenta es «nueva» si se creó hace menos de 7 días (Firebase Auth `metadata.creationTime`). */
export const DIAS_CUENTA_NUEVA = 7;

export const esCuentaNueva = (creationTime: string | undefined | null, ahora: Date = new Date()): boolean => {
  if (!creationTime) return false;
  const t = new Date(creationTime).getTime();
  if (isNaN(t)) return false;
  return ahora.getTime() - t < DIAS_CUENTA_NUEVA * 24 * 60 * 60 * 1000;
};

export interface EstadoPrimerUso {
  /** Hay sesión real (no anónima). */
  conSesion: boolean;
  /** Ya llegó el primer snapshot de Firestore del país activo. */
  datosCargados: boolean;
  /** Marca local o en Firestore de que ya se completó o se saltó. */
  yaCompletado: boolean;
  /** `metadata.creationTime` de la cuenta. */
  creationTime?: string | null;
  cantidadMovimientos: number;
  cantidadSuenos: number;
}

/**
 * Mostrar el primer uso solo si: hay sesión, los datos ya cargaron, no se completó antes,
 * la cuenta es nueva y todavía no tiene movimientos ni sueños (así nunca interrumpe a quien ya usa la app).
 */
export const debeMostrarPrimerUso = (e: EstadoPrimerUso, ahora: Date = new Date()): boolean =>
  e.conSesion &&
  e.datosCargados &&
  !e.yaCompletado &&
  esCuentaNueva(e.creationTime, ahora) &&
  e.cantidadMovimientos === 0 &&
  e.cantidadSuenos === 0;

/** Movimiento del paso 3 (sin cuotas ni campos avanzados). */
export const movimientoPrimerUso = (
  datos: { tipo: TipoMovimiento; monto: number; categoria?: string; descripcion?: string; fecha: string },
  pais: 'CO' | 'CL',
  id: string = `trx-${Date.now()}`
): Transaccion => {
  const categoria = datos.tipo === 'Gasto' ? (datos.categoria || CATEGORIA_POR_DEFECTO) : undefined;
  return {
    id,
    tipo: datos.tipo,
    monto: Math.round(datos.monto),
    categoria,
    fecha: datos.fecha,
    descripcion: (datos.descripcion || '').trim() || descripcionPorDefecto(datos.tipo, categoria),
    formaPago: 'Efectivo',
    paisMoneda: pais === 'CL' ? 'CLP' : 'COP',
  };
};

/**
 * Qué hace el botón principal del paso 2 (sueño). Si el sueño ya se guardó y la persona volvió
 * desde el paso 3, no se crea otro sueño: solo se continúa (QA dic 11, baja: sueño duplicado).
 */
export const accionBotonSueno = (suenoGuardado: boolean): 'crear' | 'continuar' => (suenoGuardado ? 'continuar' : 'crear');

export type Idioma = 'ES' | 'EN';

export const TEXTOS_PRIMER_USO = {
  ES: {
    dialogo: 'Primeros pasos en FinDream',
    progreso: (n: number, total: number) => `Paso ${n} de ${total}`,
    saltar: 'Saltar el tutorial',
    saltarPaso: 'Saltar este paso',
    volver: 'Volver',
    continuar: 'Continuar',
    ej: 'Ej.',
    cargando: 'Cargando tus datos…',
    paisTitulo: '¿Dónde manejas tu plata?',
    paisTexto: 'Usamos la moneda y las opciones de tu país. Puedes cambiarlo después desde el encabezado o en Mi Cuenta › Preferencias.',
    paisCO: 'Colombia (COP)',
    paisCL: 'Chile (CLP)',
    suenoTitulo: 'Cuéntanos tu primer sueño',
    suenoTexto: 'Ponle nombre, cuánto cuesta y cuánto puedes guardar al mes.',
    suenoNombre: 'Nombre del sueño',
    suenoNombreEj: 'Ej. Viaje a Cartagena',
    suenoNombreEjCL: 'Ej. Viaje a Puerto Varas',
    suenoMeta: 'Cuánto cuesta',
    suenoMensual: 'Cuánto puedes ahorrar al mes',
    suenoPlan: (monto: string, duracion: string) => `Con ${monto} al mes lo logras en ${duracion}.`,
    suenoFalta: 'Escribe el nombre del sueño, cuánto cuesta y cuánto ahorras al mes.',
    suenoGuardar: 'Guardar mi sueño',
    suenoGuardado: 'Tu sueño ya está guardado.',
    movTitulo: 'Registra tu primer movimiento',
    movTexto: 'Un gasto de hoy o tu ingreso del mes. Así empiezas a ver tu plata.',
    gasto: 'Gasto',
    ingreso: 'Ingreso',
    tipo: 'Tipo de movimiento',
    monto: 'Monto',
    categoria: 'Categoría',
    descripcion: 'Descripción (opcional)',
    descripcionEj: 'Ej. Almuerzo',
    movFalta: 'Escribe un monto mayor que cero.',
    movGuardar: 'Guardar movimiento',
    listoTitulo: '¡Listo! Ya empezaste',
    listoTexto: 'Ahora te llevamos a Mi Ruta: ahí ves tus próximos pasos, de tus gastos a tus sueños.',
    irRuta: 'Ir a Mi Ruta',
  },
  EN: {
    dialogo: 'Getting started with FinDream',
    progreso: (n: number, total: number) => `Step ${n} of ${total}`,
    saltar: 'Skip the tutorial',
    saltarPaso: 'Skip this step',
    volver: 'Back',
    continuar: 'Continue',
    ej: 'e.g.',
    cargando: 'Loading your data…',
    paisTitulo: 'Where do you manage your money?',
    paisTexto: "We use your country's currency and options. You can change it later from the header or in My Account › Preferences.",
    paisCO: 'Colombia (COP)',
    paisCL: 'Chile (CLP)',
    suenoTitulo: 'Tell us your first dream',
    suenoTexto: 'Give it a name, what it costs and how much you can save each month.',
    suenoNombre: 'Dream name',
    suenoNombreEj: 'E.g. Trip to Cartagena',
    suenoNombreEjCL: 'E.g. Trip to Puerto Varas',
    suenoMeta: 'What it costs',
    suenoMensual: 'How much you can save per month',
    suenoPlan: (monto: string, duracion: string) => `Saving ${monto} a month, you get there in ${duracion}.`,
    suenoFalta: "Enter the dream's name, what it costs and what you save each month.",
    suenoGuardar: 'Save my dream',
    suenoGuardado: 'Your dream is already saved.',
    movTitulo: 'Log your first expense or income',
    movTexto: "An expense from today or this month's income. That's how you start seeing your money.",
    gasto: 'Expense',
    ingreso: 'Income',
    tipo: 'Expense or income',
    monto: 'Amount',
    categoria: 'Category',
    descripcion: 'Description (optional)',
    descripcionEj: 'E.g. Lunch',
    movFalta: 'Enter an amount greater than zero.',
    movGuardar: 'Save',
    listoTitulo: "Done! You're on your way",
    listoTexto: 'Now we take you to My Path: your next steps, from your spending to your dreams.',
    irRuta: 'Go to My Path',
  },
} as const;

/**
 * Ejemplo de monto para placeholders: prefijo según idioma («Ej.» / «e.g.») y el número con el formato
 * único de pesos de la app (punto de miles también en EN, QA M13), igual al que muestra el campo al escribir.
 */
export const ejemploMonto = (n: number, idioma: Idioma): string =>
  `${idioma === 'EN' ? 'e.g.' : 'Ej.'} ${formatearNumero(n)}`;

export const textosPrimerUso = (idioma: Idioma) => TEXTOS_PRIMER_USO[idioma] ?? TEXTOS_PRIMER_USO.ES;
