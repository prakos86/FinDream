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
  /** Muestra notificación del sistema para alertas nuevas (solo si está activa y la app no está a la vista). */
  notificar: (alertas: AlertaPresupuesto[], idioma: Idioma, opcionesDe: (a: AlertaPresupuesto) => OpcionesTextoAlerta) => void;
}

/**
 * Estado y acciones de las notificaciones de presupuesto de este dispositivo.
 * La preferencia se guarda en localStorage por usuario; el permiso lo maneja el navegador.
 */
export const useNotificacionesPresupuesto = (uid: string | null | undefined): NotificacionesPresupuesto => {
  const [preferencia, setPreferencia] = useState<boolean>(() => leerPreferencia(almacenLocal(), uid));
  const [permiso, setPermiso] = useState<PermisoNotificacion | null>(() => entornoDelNavegador().permiso);
  const [soporte, setSoporte] = useState<SoporteNotificaciones>(() => soporteNotificaciones(entornoDelNavegador()));
  const [mensaje, setMensaje] = useState<ClaveTextoPresupuesto | null>(null);

  const activaRef = useRef(false);
  const activa = preferencia && permiso === 'granted';
  activaRef.current = activa;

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
    guardarPreferencia(almacenLocal(), uid, false);
    setPreferencia(false);
    setMensaje(null);
  }, [uid]);

  const probar = useCallback(async (idioma: Idioma) => {
    const ok = await mostrarNotificacion(entornoDelNavegador(), notificacionDePrueba(idioma));
    setMensaje(ok ? null : 'notifError');
  }, []);

  const notificar = useCallback<NotificacionesPresupuesto['notificar']>((alertas, idioma, opcionesDe) => {
    if (alertas.length === 0) return;
    const e = entornoDelNavegador();
    if (!debeNotificarSistema(activaRef.current, e.permiso, e.visibilidad)) return;
    for (const a of alertas) {
      void mostrarNotificacion(e, construirNotificacion(a, idioma, opcionesDe(a)));
    }
  }, []);

  return { soporte, activa, mensaje, activar, desactivar, probar, notificar };
};
