// Ejecución del cron de notificaciones push, con dependencias inyectables para probarla sin red.
import type { AlertaPresupuesto } from '../../../src/presupuestos.js';
import { payloadDeAlerta, planificarDocumento, type DocSuscripcion, type PayloadPush, type PlanDocumento } from './logica.js';

export interface DepsCron {
  hoy: Date;
  /** Todas las suscripciones (id del documento + datos). */
  listarSuscripciones: () => Promise<Array<{ id: string; data: DocSuscripcion }>>;
  /** Rutas de los documentos de datos de un usuario que existen (users/{uid}, users/{uid}/paises/CO|CL). */
  documentosDeUsuario: (uid: string) => Promise<string[]>;
  /**
   * Lee el documento en una transacción, llama a `planificar` y guarda `actualizacion` en la misma transacción.
   * Devuelve las alertas del último intento (la transacción puede reintentarse).
   */
  enTransaccion: (ruta: string, planificar: (data: Record<string, any> | undefined) => PlanDocumento) => Promise<AlertaPresupuesto[]>;
  /** Envía una notificación. `expirada` = la suscripción ya no existe (404/410) y hay que borrarla. */
  enviar: (sub: DocSuscripcion, payload: PayloadPush) => Promise<'ok' | 'expirada' | 'error'>;
  borrarSuscripcion: (id: string) => Promise<void>;
  log?: (msg: string) => void;
}

export interface ResumenCron {
  usuarios: number;
  documentos: number;
  alertas: number;
  enviadas: number;
  fallidas: number;
  expiradas: number;
}

export const ejecutarCron = async (deps: DepsCron): Promise<ResumenCron> => {
  const resumen: ResumenCron = { usuarios: 0, documentos: 0, alertas: 0, enviadas: 0, fallidas: 0, expiradas: 0 };
  const subs = await deps.listarSuscripciones();
  const porUsuario = new Map<string, Array<{ id: string; data: DocSuscripcion }>>();
  for (const s of subs) {
    if (!s.data?.uid || !s.data?.endpoint) continue;
    const l = porUsuario.get(s.data.uid) ?? [];
    l.push(s);
    porUsuario.set(s.data.uid, l);
  }
  for (const [uid, suscripciones] of porUsuario) {
    resumen.usuarios++;
    let vivas = suscripciones;
    for (const ruta of await deps.documentosDeUsuario(uid)) {
      resumen.documentos++;
      let alertas: AlertaPresupuesto[] = [];
      try {
        // Primero se marca (transacción) y después se envía: si dos ejecuciones coinciden, solo una ve la alerta.
        alertas = await deps.enTransaccion(ruta, data => planificarDocumento(data, deps.hoy));
      } catch (e: any) {
        deps.log?.(`[push-cron] transacción fallida en ${ruta}: ${e?.message ?? e}`);
        continue;
      }
      resumen.alertas += alertas.length;
      for (const alerta of alertas) {
        const siguen: typeof vivas = [];
        for (const s of vivas) {
          const r = await deps.enviar(s.data, payloadDeAlerta(alerta, s.data.idioma === 'EN' ? 'EN' : 'ES', s.data.ocultarMontos !== false));
          if (r === 'ok') { resumen.enviadas++; siguen.push(s); }
          else if (r === 'expirada') { resumen.expiradas++; await deps.borrarSuscripcion(s.id).catch(() => {}); }
          else { resumen.fallidas++; siguen.push(s); }
        }
        vivas = siguen;
      }
    }
  }
  return resumen;
};
