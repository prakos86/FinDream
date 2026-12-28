/**
 * Textos de la portada y del registro (revisión UX 1, A1 y A2).
 * La portada debe explicar en menos de 30 segundos qué es FinDream,
 * y el registro habla de «crear cuenta», nunca de «suscribirse».
 */
export type Idioma = 'ES' | 'EN';

export interface TextosPortada {
  titular: string;
  subtitulo: string;
  beneficios: { icono: string; titulo: string; texto: string }[];
  sello: string;
  crearCuenta: string;
  yaTengoCuenta: string;
  tituloRegistro: string;
  continuarGoogle: string;
  confirmarRegistro: string;
  tituloLogin: string;
  mostrarContrasena: string;
  ocultarContrasena: string;
  cerrar: string;
}

export const TEXTOS_PORTADA: Record<Idioma, TextosPortada> = {
  ES: {
    titular: 'Ordena tus gastos y cumple tus sueños',
    subtitulo: 'Tu plata en un solo lugar y un plan claro para llegar a lo que quieres.',
    beneficios: [
      { icono: '🧾', titulo: 'Registra gastos en segundos', texto: 'Escríbelos, díctalos o importa tu extracto.' },
      { icono: '🎯', titulo: 'Ahorra para tus sueños', texto: 'Dile cuánto cuesta y cuánto ahorras al mes, y mira cuándo llegas.' },
      { icono: '🤖', titulo: 'Finn, tu asistente con IA', texto: 'Te responde con tus propios datos y te dice el siguiente paso.' },
    ],
    sello: 'Gratis · Colombia y Chile',
    crearCuenta: 'Crear cuenta gratis',
    yaTengoCuenta: 'Ya tengo cuenta',
    tituloRegistro: 'Crea tu cuenta gratis',
    continuarGoogle: 'Continuar con Google',
    confirmarRegistro: 'Crear cuenta gratis',
    tituloLogin: 'Entrar a FinDream',
    mostrarContrasena: 'Mostrar contraseña',
    ocultarContrasena: 'Ocultar contraseña',
    cerrar: 'Cerrar',
  },
  EN: {
    titular: 'Organize your spending and reach your dreams',
    subtitulo: 'Your money in one place and a clear plan to get what you want.',
    beneficios: [
      { icono: '🧾', titulo: 'Log expenses in seconds', texto: 'Type them, say them or import your statement.' },
      { icono: '🎯', titulo: 'Save for your dreams', texto: 'Tell it what it costs and what you save each month, and see when you get there.' },
      { icono: '🤖', titulo: 'Finn, your AI assistant', texto: 'Answers with your own data and tells you the next step.' },
    ],
    sello: 'Free · Colombia and Chile',
    crearCuenta: 'Create free account',
    yaTengoCuenta: 'I already have an account',
    tituloRegistro: 'Create your free account',
    continuarGoogle: 'Continue with Google',
    confirmarRegistro: 'Create free account',
    tituloLogin: 'Sign in to FinDream',
    mostrarContrasena: 'Show password',
    ocultarContrasena: 'Hide password',
    cerrar: 'Close',
  },
};

export const textosPortada = (idioma: Idioma): TextosPortada => TEXTOS_PORTADA[idioma] ?? TEXTOS_PORTADA.ES;
