import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlertaPresupuesto } from '../presupuestos';
import type { ClaveTextoPresupuesto, Idioma } from '../presupuestosTextos';
import {
  activarNotificaciones,
  construirNotificacion,
  debeNotificarSistema,
  entornoDelNavegador,
  guardarPreferencia,
  leerPreferencia,
  mostrarNotificacion,
  notificacionDePrueba,
  soporteNotificaciones,
  type PermisoNotificacion,
  type SoporteNotificaciones,
} from '../notificacionesPresupuesto';
import { darDeBajaPush, depsPushNavegador, sincronizarPush, type EstadoPush } from '../pushServidor';

const almacenLocal = (): Storage | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

export interface OpcionesTextoAlerta { nombreCategoria?: string; ocultar?: boolean }

export interface NotificacionesPresupuesto {
  soporte: SoporteNotificaciones;
  /** Activadas por el usuario Y con permiso concedido (si bloquea el permiso en el navegador, queda en `false`). */
  activa: boolean;
  /** Mensaje de estado para mostrar bajo el botón (clave de texto), o `null`. */
  mensaje: ClaveTextoPresupuesto | null;
  activar: () => Promise<void>;
  desactivar: () => void;
  probar: (idioma: Idioma) => Promise<void>;
  /**
   * Muestra notificación del sistema para alertas nuevas (solo si está activa y la app no está a la vista).
   * Devuelve las claves que NO llegaron al usuario (app en segundo plano y sin notificación local), para
   * que el servidor las entregue por push.
   */
  notificar: (alertas: AlertaPresupuesto[], idioma: Idioma, opcionesDe: (a: AlertaPresupuesto) => OpcionesTextoAlerta) => Promise<string[]>;
  /** Estado de las notificaciones con la app cerrada (push del servidor). */
  push: EstadoPush;
}

/**
 * Estado y acciones de las notificaciones de presupuesto de este dispositivo.
 * La preferencia se guarda en localStorage por usuario; el permiso lo maneja el navegador.
 */
export const useNotificacionesPresupuesto = (
  uid: string | null | undefined,
  preferencias: { idioma: Idioma; ocultarMontos: boolean } = { idioma: 'ES', ocultarMontos: true }
): NotificacionesPresupuesto => {
  const [preferencia, setPreferencia] = useState<boolean>(() => leerPreferencia(almacenLocal(), uid));
  const [permiso, setPermiso] = useState<PermisoNotificacion | null>(() => entornoDelNavegador().permiso);
  const [soporte, setSoporte] = useState<SoporteNotificaciones>(() => soporteNotificaciones(entornoDelNavegador()));
  const [mensaje, setMensaje] = useState<ClaveTextoPresupuesto | null>(null);

  const [push, setPush] = useState<EstadoPush>('inactivo');

  const activaRef = useRef(false);
  const activa = preferencia && permiso === 'granted';
  activaRef.current = activa;

  // Push del servidor: se (re)sincroniza al activar, al iniciar sesión y si cambian idioma u ocultar montos.
  // Solo con sesión (el endpoint exige ID token). Sin llave / sin soporte / servidor sin configurar => solo local.
  const { idioma, ocultarMontos } = preferencias;
  useEffect(() => {
    if (!activa || !uid) { setPush('inactivo'); return; }
    let cancelado = false;
    void sincronizarPush(depsPushNavegador(), { idioma, ocultarMontos }).then(e => { if (!cancelado) setPush(e); });
    return () => { cancelado = true; };
  }, [activa, uid, idioma, ocultarMontos]);

  // Las confirmaciones ("Prueba enviada", "Desactivadas") se borran solas; los errores se quedan.
  useEffect(() => {
    if (mensaje !== 'notifPruebaEnviada' && mensaje !== 'notifDesactivadas') return;
    const t = setTimeout(() => setMensaje(m => (m === mensaje ? null : m)), 8000);
    return () => clearTimeout(t);
  }, [mensaje]);

  // Al cambiar de usuario se lee su preferencia.
  useEffect(() => { setPreferencia(leerPreferencia(almacenLocal(), uid)); setMensaje(null); }, [uid]);

  // El permiso o la instalación pueden cambiar fuera de la app (ajustes del navegador): se relee al volver a verla.
  useEffect(() => {
    const releer = () => {
      const e = entornoDelNavegador();
      setPermiso(e.permiso);
      setSoporte(soporteNotificaciones(e));
    };
    document.addEventListener('visibilitychange', releer);
    return () => document.removeEventListener('visibilitychange', releer);
  }, []);

  const activar = useCallback(async () => {
    const e = entornoDelNavegador();
    const r = await activarNotificaciones(e);
    setPermiso(r.permiso);
    setSoporte(soporteNotificaciones(e));
    if (r.activada) {
      guardarPreferencia(almacenLocal(), uid, true);
      setPreferencia(true);
      setMensaje(null);
      return;
    }
    setMensaje(
      r.motivo === 'ios-instalar' ? 'notifIosInstalar'
        : r.motivo === 'no-soportado' ? 'notifNoSoportado'
        : r.motivo === 'permiso-denegado' ? 'notifBloqueadas'
        : 'notifPendiente'
    );
  }, [uid]);

  const desactivar = useCallback(() => {
    void darDeBajaPush(depsPushNavegador());
    guardarPreferencia(almacenLocal(), uid, false);
    setPreferencia(false);
    setMensaje('notifDesactivadas');
  }, [uid]);

  const probar = useCallback(async (idioma: Idioma) => {
    // Feedback visible en la app: la notificación del sistema puede no verse (No molestar, foco, etc.). QA M5.
    setMensaje('notifEnviando');
    const ok = await mostrarNotificacion(entornoDelNavegador(), notificacionDePrueba(idioma));
    setMensaje(ok ? 'notifPruebaEnviada' : 'notifError');
  }, []);

  const notificar = useCallback<NotificacionesPresupuesto['notificar']>(async (alertas, idioma, opcionesDe) => {
    if (alertas.length === 0) return [];
    const e = entornoDelNavegador();
    if (e.visibilidad === 'visible') return []; // el aviso interno ya se ve en pantalla
    if (!debeNotificarSistema(activaRef.current, e.permiso, e.visibilidad)) return alertas.map(a => a.clave);
    const resultados = await Promise.all(
      alertas.map(a => mostrarNotificacion(e, construirNotificacion(a, idioma, opcionesDe(a))))
    );
    return alertas.filter((_, i) => !resultados[i]).map(a => a.clave);
  }, []);

  return { soporte, activa, mensaje, activar, desactivar, probar, notificar, push };
};
