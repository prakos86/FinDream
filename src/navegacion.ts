/**
 * Navegación (revisión UX 1, A5/M1/M4): 4 pestañas y el «+» central. Al entrar se abre Mi Ruta solo la primera vez; después, Movimientos (src/pestanaEntrada.ts).
 * Las pantallas menos usadas (Suscripciones, Tarjetas y cuentas, Activos) quedan dentro de
 * «Movimientos» como secciones, sin perder ninguna función.
 */
export type Pestana = 'finance' | 'cloud' | 'productos' | 'portafolios' | 'insights' | 'suscripciones' | 'recurrentes' | 'ruta';
export type Idioma = 'ES' | 'EN';

export interface PestanaPrincipal {
  id: 'ruta' | 'finance' | 'cloud' | 'insights';
  etiqueta: Record<Idioma, string>;
  icono: 'Navigation' | 'Wallet' | 'Cloud' | 'Sparkles';
  /** Pantallas que cuentan como «dentro» de esta pestaña (para marcarla activa). */
  incluye: Pestana[];
}

/**
 * Pantalla de inicio al abrir o recargar la app (con sesión iniciada).
 * Antes era Mi Ruta ('ruta', UX 1 A5); ahora es Movimientos ('finance'), donde se registran los gastos.
 */
export const PESTANA_INICIO: Pestana = 'finance';

export const PESTANAS_PRINCIPALES: PestanaPrincipal[] = [
  { id: 'ruta', etiqueta: { ES: 'Inicio', EN: 'Home' }, icono: 'Navigation', incluye: ['ruta'] },
  { id: 'finance', etiqueta: { ES: 'Movimientos', EN: 'Activity' }, icono: 'Wallet', incluye: ['finance', 'recurrentes', 'suscripciones', 'productos', 'portafolios'] },
  { id: 'cloud', etiqueta: { ES: 'Sueños', EN: 'Dreams' }, icono: 'Cloud', incluye: ['cloud'] },
  { id: 'insights', etiqueta: { ES: 'Finn', EN: 'Finn' }, icono: 'Sparkles', incluye: ['insights'] },
];

/** Secciones dentro de «Movimientos». */
export const SECCIONES_MOVIMIENTOS: { tab: Pestana; etiqueta: Record<Idioma, string>; emoji: string }[] = [
  { tab: 'finance', etiqueta: { ES: 'Balance', EN: 'Balance' }, emoji: '📊' },
  { tab: 'suscripciones', etiqueta: { ES: 'Suscripciones', EN: 'Subscriptions' }, emoji: '🔁' },
  { tab: 'productos', etiqueta: { ES: 'Tarjetas', EN: 'Cards' }, emoji: '💳' },
  { tab: 'portafolios', etiqueta: { ES: 'Activos', EN: 'Assets' }, emoji: '📈' },
];

export const pestanaActivaPrincipal = (tab: Pestana): PestanaPrincipal['id'] =>
  PESTANAS_PRINCIPALES.find(p => p.incluye.includes(tab))?.id ?? 'ruta';

/**
 * «pantalla» que se adjunta a «Reportar un problema»: pestaña principal y sección donde estaba el usuario antes de abrir
 * Mi Cuenta (que es una hoja encima, así que activeTab sigue siendo la última pantalla visitada). Ej.: finance/suscripciones.
 */
export const pantallaReporte = (tab: Pestana): string => `${pestanaActivaPrincipal(tab)}/${tab}`;

export const esSeccionDeMovimientos = (tab: Pestana): boolean =>
  SECCIONES_MOVIMIENTOS.some(s => s.tab === tab);

export const TEXTOS_NAV = {
  ES: {
    navPrincipal: 'Navegación principal',
    navMovimientos: 'Secciones de Movimientos',
    preguntaSueno: 'Pregúntale a Finn cómo llegar antes',
    preguntaSuenoTexto: (nombre: string) => `¿Cómo puedo lograr mi sueño «${nombre}» antes?`,
    preguntaBalance: 'Pregúntale a Finn por tus gastos',
    preguntaBalanceTexto: '¿En qué estoy gastando más este mes y dónde puedo ahorrar?',
    soporteTitulo: '¿Dudas sobre la app?',
    soporteTexto: 'Finn también te ayuda con la app: cómo registrar, importar tu extracto, tus sueños o tu cuenta.',
    soporteBoton: 'Hablar con Finn',
    soporteTextoPregunta: 'Tengo una duda sobre cómo usar FinDream: ',
    masFormas: 'Más formas de registrar',
    masFormasDetalle: 'Importar extracto, voz, Google Sheets o suscripción',
    volverFormulario: 'Volver al formulario',
  },
  EN: {
    navPrincipal: 'Main navigation',
    navMovimientos: 'Activity sections',
    preguntaSueno: 'Ask Finn how to get there sooner',
    preguntaSuenoTexto: (nombre: string) => `How can I reach my dream "${nombre}" sooner?`,
    preguntaBalance: 'Ask Finn about your spending',
    preguntaBalanceTexto: 'What am I spending the most on this month, and where can I save?',
    soporteTitulo: 'Questions about the app?',
    soporteTexto: 'Finn also helps with the app: logging, importing your statement, your dreams or your account.',
    soporteBoton: 'Talk to Finn',
    soporteTextoPregunta: 'I have a question about using FinDream: ',
    masFormas: 'More ways to log',
    masFormasDetalle: 'Import statement, voice, Google Sheets or subscription',
    volverFormulario: 'Back to the form',
  },
} as const;

export const textosNav = (idioma: Idioma) => TEXTOS_NAV[idioma] ?? TEXTOS_NAV.ES;

/**
 * ¿Se pinta el tablero? Con la portada (splash/login) encima no: así el lector de pantalla no llega a él
 * y, al cerrar sesión, no se alcanza a ver el sueño del usuario que salió.
 */
export const mostrarTableroConPortada = (portadaVisible: boolean): boolean => !portadaVisible;
