import type { AlertaPresupuesto } from './presupuestos';
import { mensajeAlerta, textoPresupuesto, type Idioma } from './presupuestosTextos';

/**
 * Notificaciones del sistema para las alertas de presupuesto (80% y 100%).
 *
 * Diseño:
 * - Las alertas las sigue calculando `avanzarAlertas` (una vez por presupuesto, umbral y mes); aquí solo se decide
 *   si además se muestra una notificación del sistema y cómo se arma. Los avisos dentro de la app no cambian.
 * - La preferencia (activada o no) se guarda en este dispositivo (localStorage, por usuario): el permiso de
 *   notificaciones también es por dispositivo/navegador, así que no hay nada que sincronizar con Firestore.
 * - Se muestra con `registration.showNotification` del service worker (obligatorio en Android/iOS; funciona en escritorio).
 * - Sin Web Push de servidor: la notificación solo sale cuando la app tiene código corriendo (pestaña o PWA abierta,
 *   aunque sea en segundo plano). Ver README / PR para lo que haría falta para push real.
 *
 * Todo el acceso al navegador entra por un objeto `EntornoNotificaciones` para poder probarlo sin navegador.
 */

export type PermisoNotificacion = 'default' | 'granted' | 'denied';

/** Por qué no se pueden usar las notificaciones (o `disponible`). */
export type SoporteNotificaciones = 'disponible' | 'no-soportado' | 'ios-instalar';

export type Visibilidad = 'visible' | 'hidden';

/** Ruta a la que lleva tocar la notificación; la app la entiende y abre Balance > Presupuestos. */
export const RUTA_ABRIR_BALANCE = '/?abrir=balance';
export const MENSAJE_ABRIR_BALANCE = 'findream:abrir-balance';
export const PARAM_ABRIR = 'abrir';

const PREFIJO_PREF = 'findream_notif_presupuesto_v1:';

export interface RegistroServiceWorker {
  showNotification: (titulo: string, opciones?: NotificationOptions) => Promise<void>;
}

export interface EntornoNotificaciones {
  /** `Notification.permission`, o `null` si el navegador no tiene la API. */
  permiso: PermisoNotificacion | null;
  pedirPermiso: () => Promise<PermisoNotificacion>;
  tieneServiceWorker: boolean;
  /** Registro activo del service worker (espera a que esté listo; `null` si no hay). */
  registro: () => Promise<RegistroServiceWorker | null>;
  esIOS: boolean;
  /** App instalada en la pantalla de inicio (display-mode standalone). */
  instalada: boolean;
  visibilidad: Visibilidad;
}

/** Lee el entorno real del navegador (seguro en SSR / Node: devuelve "no soportado"). */
export const entornoDelNavegador = (): EntornoNotificaciones => {
  const w = (typeof window === 'undefined' ? undefined : window) as (Window & { Notification?: typeof Notification }) | undefined;
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const tieneNotification = !!w && typeof w.Notification !== 'undefined';
  const ua = nav?.userAgent ?? '';
  const esIOS = /iPad|iPhone|iPod/.test(ua) || (nav?.platform === 'MacIntel' && (nav?.maxTouchPoints ?? 0) > 1);
  let instalada = false;
  try {
    instalada = !!(nav as (Navigator & { standalone?: boolean }) | undefined)?.standalone
      || !!w?.matchMedia?.('(display-mode: standalone)').matches;
  } catch { /* sin matchMedia */ }
  return {
    permiso: tieneNotification ? (w!.Notification!.permission as PermisoNotificacion) : null,
    pedirPermiso: async () => {
      if (!tieneNotification) return 'denied';
      try { return (await w!.Notification!.requestPermission()) as PermisoNotificacion; } catch { return 'denied'; }
    },
    tieneServiceWorker: !!nav && 'serviceWorker' in nav,
    registro: async () => {
      if (!nav || !('serviceWorker' in nav)) return null;
      try { return (await nav.serviceWorker.ready) as unknown as RegistroServiceWorker; } catch { return null; }
    },
    esIOS,
    instalada,
    visibilidad: typeof document !== 'undefined' && document.visibilityState === 'hidden' ? 'hidden' : 'visible',
  };
};

/**
 * ¿Se pueden usar notificaciones en este dispositivo?
 * - iPhone/iPad: solo con la app instalada en la pantalla de inicio (iOS 16.4 o más). En Safari normal no existe la API.
 * - Navegadores sin Notification o sin service worker: no soportado (la app sigue usando los avisos internos).
 */
export const soporteNotificaciones = (e: Pick<EntornoNotificaciones, 'permiso' | 'tieneServiceWorker' | 'esIOS' | 'instalada'>): SoporteNotificaciones => {
  if (e.esIOS && !e.instalada) return 'ios-instalar';
  if (e.permiso === null || !e.tieneServiceWorker) return 'no-soportado';
  return 'disponible';
};

// ---------------------------------------------------------------------------
// Preferencia (por dispositivo y por usuario)
// ---------------------------------------------------------------------------

export interface AlmacenSimple {
  getItem: (k: string) => string | null;
  setItem: (k: string, v: string) => void;
  removeItem: (k: string) => void;
}

export const clavePreferencia = (uid: string | null | undefined): string => `${PREFIJO_PREF}${uid || 'local'}`;

export const leerPreferencia = (almacen: Pick<AlmacenSimple, 'getItem'> | null, uid: string | null | undefined): boolean => {
  try { return almacen?.getItem(clavePreferencia(uid)) === 'true'; } catch { return false; }
};

export const guardarPreferencia = (almacen: Pick<AlmacenSimple, 'setItem' | 'removeItem'> | null, uid: string | null | undefined, activada: boolean): void => {
  try {
    if (activada) almacen?.setItem(clavePreferencia(uid), 'true');
    else almacen?.removeItem(clavePreferencia(uid));
  } catch { /* almacenamiento bloqueado: la preferencia vale solo esta sesión */ }
};

// ---------------------------------------------------------------------------
// Decidir y armar la notificación
// ---------------------------------------------------------------------------

/**
 * ¿Hay que mostrar notificación del sistema? Solo si el usuario la activó, el permiso está concedido y la app
 * no está a la vista (si está abierta y visible ya sale el aviso dentro de la app y sería duplicado).
 */
export const debeNotificarSistema = (activada: boolean, permiso: PermisoNotificacion | null, visibilidad: Visibilidad): boolean =>
  activada && permiso === 'granted' && visibilidad === 'hidden';

export interface DatosNotificacion {
  titulo: string;
  opciones: NotificationOptions & { data: { url: string; clave: string } };
}

/** Texto y opciones de la notificación de una alerta (misma redacción que el aviso dentro de la app). */
export const construirNotificacion = (
  alerta: AlertaPresupuesto,
  idioma: Idioma,
  opciones: { nombreCategoria?: string; ocultar?: boolean } = {}
): DatosNotificacion => {
  const { titulo, detalle } = mensajeAlerta(alerta, idioma, opciones);
  return {
    titulo,
    opciones: {
      body: detalle,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      lang: idioma === 'EN' ? 'en' : 'es',
      // Misma etiqueta = una sola notificación por alerta, aunque se intente mostrar dos veces.
      tag: `findream-presupuesto-${alerta.clave}`,
      data: { url: RUTA_ABRIR_BALANCE, clave: alerta.clave },
    },
  };
};

/** Texto de la notificación de prueba del botón "Enviar prueba". */
export const notificacionDePrueba = (idioma: Idioma): DatosNotificacion => ({
  titulo: textoPresupuesto(idioma, 'notifPruebaTitulo'),
  opciones: {
    body: textoPresupuesto(idioma, 'notifPruebaCuerpo'),
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    lang: idioma === 'EN' ? 'en' : 'es',
    tag: 'findream-presupuesto-prueba',
    data: { url: RUTA_ABRIR_BALANCE, clave: 'prueba' },
  },
});

/** Muestra una notificación por el service worker. Devuelve `false` (sin lanzar) si no se pudo. */
export const mostrarNotificacion = async (e: Pick<EntornoNotificaciones, 'registro'>, datos: DatosNotificacion): Promise<boolean> => {
  try {
    const reg = await e.registro();
    if (!reg) return false;
    await reg.showNotification(datos.titulo, datos.opciones);
    return true;
  } catch {
    return false;
  }
};

export interface ResultadoActivacion {
  activada: boolean;
  permiso: PermisoNotificacion | null;
  /** Motivo si no quedó activada. */
  motivo?: SoporteNotificaciones | 'permiso-denegado' | 'permiso-pendiente';
}

/**
 * Activa las notificaciones: pide el permiso solo cuando el usuario toca el botón (llamar desde un clic).
 * Si el permiso ya estaba bloqueado no vuelve a preguntar y avisa cómo desbloquearlo.
 */
export const activarNotificaciones = async (e: EntornoNotificaciones): Promise<ResultadoActivacion> => {
  const soporte = soporteNotificaciones(e);
  if (soporte !== 'disponible') return { activada: false, permiso: e.permiso, motivo: soporte };
  if (e.permiso === 'denied') return { activada: false, permiso: 'denied', motivo: 'permiso-denegado' };
  const permiso = e.permiso === 'granted' ? 'granted' : await e.pedirPermiso();
  if (permiso === 'granted') return { activada: true, permiso };
  return { activada: false, permiso, motivo: permiso === 'denied' ? 'permiso-denegado' : 'permiso-pendiente' };
};

// ---------------------------------------------------------------------------
// Deep link al tocar la notificación
// ---------------------------------------------------------------------------

/** ¿La URL pide abrir Balance (viene de tocar una notificación)? */
export const pideAbrirBalance = (busqueda: string): boolean => {
  try { return new URLSearchParams(busqueda).get(PARAM_ABRIR) === 'balance'; } catch { return false; }
};

/** Quita el parámetro de apertura para que recargar la página no repita la navegación. */
export const limpiarParametroAbrir = (busqueda: string): string => {
  try {
    const p = new URLSearchParams(busqueda);
    p.delete(PARAM_ABRIR);
    const s = p.toString();
    return s ? `?${s}` : '';
  } catch { return ''; }
};
