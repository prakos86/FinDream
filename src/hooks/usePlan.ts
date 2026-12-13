import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../apiClient';
import {
  agregarMeses,
  aFecha,
  estadoDelPlan,
  MESES_PRUEBA,
  normalizarCodigo,
  planValido,
  type CamposPlan,
  type EstadoPlan,
} from '../planes';
import type { ErrorCodigo } from '../planesTextos';

export type ResultadoCanjeCliente =
  | { ok: true; meses: number; planHasta: Date }
  | { ok: false; error: ErrorCodigo };

interface Opciones {
  /** uid de la cuenta con sesión real; null para invitados (sin planes). */
  uid: string | null;
  /** Campos del plan leídos de users/{uid}; undefined = aún no se lee el perfil. */
  camposDoc: CamposPlan | undefined;
  /** metadata.creationTime de Firebase Auth: solo para una fecha aproximada si el servidor no responde. */
  creacionAuth?: string | null;
}

const REINTENTOS_SIN_PERFIL = 4;
const ESPERA_SIN_PERFIL_MS = 3000;

/**
 * Plan de la cuenta (prueba, código de amigos y familia, o de pago) detrás del interruptor del SERVIDOR.
 * - Los planes están APAGADOS por defecto (config/planes.activos). Mientras `activos` no sea true —incluso mientras se
 *   consulta, o si el servidor no responde— el estado es «sin plan»: nunca bloquea, no hay prueba ni contador, y la
 *   interfaz no muestra planes ni precios. Solo el campo del código sigue disponible (el servidor responde que se activará
 *   más adelante y no consume usos).
 * - Encendido: el plan lo escribe solo el servidor (api/planes/*); aquí se LEE de users/{uid} y, si todavía no existe,
 *   se le pide al servidor que inicie el mes de prueba. El solo lectura (config/planes.soloLectura) llega en la respuesta
 *   del servidor; el cliente ya no lee config/* de Firestore.
 */
export function usePlan({ uid, camposDoc, creacionAuth }: Opciones) {
  /** null = aún no se sabe (se trata como apagado). */
  const [activos, setActivos] = useState<boolean | null>(null);
  const [soloLectura, setSoloLectura] = useState(false);
  const [camposServidor, setCamposServidor] = useState<CamposPlan | null>(null);
  const [servidorDisponible, setServidorDisponible] = useState<boolean | null>(null);
  const [ahora, setAhora] = useState(() => new Date());
  const iniciadoPara = useRef<string | null>(null);
  const encendido = activos === true;

  // El reloj avanza cada minuto (solo con planes encendidos): la cuenta regresiva y el vencimiento se actualizan sin recargar.
  useEffect(() => {
    if (!encendido) return;
    const t = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(t);
  }, [encendido]);

  // Otra cuenta: se olvida lo del servidor de la anterior.
  useEffect(() => {
    setActivos(null);
    setSoloLectura(false);
    setCamposServidor(null);
    setServidorDisponible(null);
    iniciadoPara.current = null;
  }, [uid]);

  // Cuando llega un plan válido del documento, es la fuente (las respuestas del servidor ya quedaron reflejadas allí).
  const planDelDoc = planValido(camposDoc);
  useEffect(() => { if (planDelDoc) setCamposServidor(null); }, [planDelDoc?.plan, planDelDoc?.planHasta.getTime(), planDelDoc?.codigoCanjeado]);

  // Perfil leído: se le pregunta una vez al servidor si los planes están encendidos (y, si lo están, se inicia la prueba).
  useEffect(() => {
    if (!uid || camposDoc === undefined || iniciadoPara.current === uid) return;
    iniciadoPara.current = uid;
    let cancelado = false;
    (async () => {
      for (let intento = 0; intento <= REINTENTOS_SIN_PERFIL && !cancelado; intento++) {
        try {
          const res = await apiFetch('/api/planes/estado', { method: 'POST', body: '{}' });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data || data.activos !== true) {
            // Apagado (lo normal), sin sesión o servidor sin respuesta: acceso completo, sin plan.
            if (!cancelado) { setActivos(false); setServidorDisponible(res.ok && Boolean(data)); }
            return;
          }
          if (data.estado === 'sin_perfil') {
            await new Promise(r => setTimeout(r, ESPERA_SIN_PERFIL_MS));
            continue;
          }
          if (!cancelado) {
            setActivos(true);
            setServidorDisponible(true);
            if (typeof data.soloLectura === 'boolean') setSoloLectura(data.soloLectura);
            setCamposServidor({ plan: data.plan, planHasta: data.planHasta, codigoCanjeado: data.codigoCanjeado });
          }
          return;
        } catch {
          if (!cancelado) { setActivos(false); setServidorDisponible(false); }
          return;
        }
      }
    })();
    return () => { cancelado = true; };
  }, [uid, camposDoc === undefined]);

  const campos: CamposPlan | null = encendido ? (camposServidor ?? (planDelDoc ? camposDoc! : null)) : null;

  // Fecha aproximada solo si los planes están encendidos y el servidor no pudo confirmar nada.
  const aproximado = useMemo<CamposPlan | null>(() => {
    if (!encendido || campos || servidorDisponible !== false) return null;
    const creada = aFecha(creacionAuth);
    return creada ? { plan: 'prueba', planHasta: agregarMeses(creada, MESES_PRUEBA) } : null;
  }, [encendido, campos, servidorDisponible, creacionAuth]);

  const provisional = !campos && Boolean(aproximado);
  const estado: EstadoPlan = encendido
    ? estadoDelPlan(campos ?? aproximado, ahora, provisional ? false : soloLectura)
    : estadoDelPlan(null, ahora, false); // apagado: sin plan, nunca solo lectura
  const codigoCanjeado = encendido ? (planValido(campos)?.codigoCanjeado ?? null) : null;

  const canjear = useCallback(async (codigo: string): Promise<ResultadoCanjeCliente> => {
    const normalizado = normalizarCodigo(codigo);
    if (!normalizado) return { ok: false, error: 'FORMATO' };
    if (!uid) return { ok: false, error: 'SIN_SESION' };
    try {
      const res = await apiFetch('/api/planes/canjear', { method: 'POST', body: JSON.stringify({ codigo: normalizado }) });
      if (res.status === 401) return { ok: false, error: 'SIN_SESION' };
      if (res.status === 503) return { ok: false, error: 'NO_DISPONIBLE' };
      if (res.status === 429) return { ok: false, error: 'DEMASIADOS' };
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        const planHasta = aFecha(data.planHasta);
        if (!planHasta) return { ok: false, error: 'RED' };
        setActivos(true);
        setServidorDisponible(true);
        setCamposServidor({ plan: data.plan, planHasta: data.planHasta, codigoCanjeado: data.codigoCanjeado });
        return { ok: true, meses: Number(data.meses) || 0, planHasta };
      }
      if (typeof data?.codigo === 'string') return { ok: false, error: data.codigo as ErrorCodigo };
      return { ok: false, error: 'RED' };
    } catch {
      return { ok: false, error: 'RED' };
    }
  }, [uid]);

  return { activos: encendido, estado, provisional, servidorDisponible, codigoCanjeado, soloLectura: encendido && soloLectura, canjear };
}
