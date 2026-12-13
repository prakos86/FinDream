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
 * Plan de la cuenta (prueba, código de amigos y familia, o de pago).
 * - El plan lo escribe solo el servidor (api/planes/*); aquí se LEE de users/{uid} y, si todavía no existe, se le pide
 *   al servidor que inicie el mes de prueba.
 * - El interruptor de solo lectura es config/planes.soloLectura (apagado por defecto). Mientras esté apagado,
 *   `estado.bloqueaEscritura` es siempre false, aunque el plan haya vencido.
 * - Si el servidor no responde (p. ej. un entorno sin credenciales) se muestra una fecha aproximada y nunca se bloquea.
 */
export function usePlan({ uid, camposDoc, creacionAuth }: Opciones) {
  const [soloLectura, setSoloLectura] = useState(false);
  const [camposServidor, setCamposServidor] = useState<CamposPlan | null>(null);
  const [servidorDisponible, setServidorDisponible] = useState<boolean | null>(null);
  const [ahora, setAhora] = useState(() => new Date());
  const iniciadoPara = useRef<string | null>(null);

  // El reloj avanza cada minuto: la cuenta regresiva y el vencimiento se actualizan sin recargar.
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Otra cuenta: se olvida lo del servidor de la anterior.
  useEffect(() => {
    setCamposServidor(null);
    setServidorDisponible(null);
    iniciadoPara.current = null;
  }, [uid]);

  // Interruptor global de solo lectura.
  useEffect(() => {
    if (!uid) { setSoloLectura(false); return; }
    let cancelado = false;
    (async () => {
      try {
        const { db } = await import('../firebase');
        const { doc, getDoc } = await import('firebase/firestore');
        const snap = await getDoc(doc(db, 'config', 'planes'));
        if (!cancelado) setSoloLectura(snap.exists() && snap.get('soloLectura') === true);
      } catch {
        if (!cancelado) setSoloLectura(false); // ante la duda, no bloquear
      }
    })();
    return () => { cancelado = true; };
  }, [uid]);

  // Cuando llega un plan válido del documento, es la fuente (las respuestas del servidor ya quedaron reflejadas allí).
  const planDelDoc = planValido(camposDoc);
  useEffect(() => { if (planDelDoc) setCamposServidor(null); }, [planDelDoc?.plan, planDelDoc?.planHasta.getTime(), planDelDoc?.codigoCanjeado]);

  // Perfil leído y sin plan: el servidor inicia la prueba (una sola vez).
  useEffect(() => {
    if (!uid || camposDoc === undefined || planDelDoc || iniciadoPara.current === uid) return;
    iniciadoPara.current = uid;
    let cancelado = false;
    (async () => {
      for (let intento = 0; intento <= REINTENTOS_SIN_PERFIL && !cancelado; intento++) {
        try {
          const res = await apiFetch('/api/planes/estado', { method: 'POST', body: '{}' });
          if (res.status === 503 || res.status === 401) { if (!cancelado) setServidorDisponible(false); return; }
          const data = await res.json().catch(() => null);
          if (!res.ok || !data) { if (!cancelado) setServidorDisponible(false); return; }
          if (data.estado === 'sin_perfil') {
            await new Promise(r => setTimeout(r, ESPERA_SIN_PERFIL_MS));
            continue;
          }
          if (!cancelado) {
            setServidorDisponible(true);
            if (typeof data.soloLectura === 'boolean') setSoloLectura(data.soloLectura);
            setCamposServidor({ plan: data.plan, planHasta: data.planHasta, codigoCanjeado: data.codigoCanjeado });
          }
          return;
        } catch {
          if (!cancelado) setServidorDisponible(false);
          return;
        }
      }
    })();
    return () => { cancelado = true; };
  }, [uid, camposDoc === undefined, Boolean(planDelDoc)]);

  const campos: CamposPlan | null = camposServidor ?? (planDelDoc ? camposDoc! : null);

  // Fecha aproximada solo si el servidor no pudo confirmar nada.
  const aproximado = useMemo<CamposPlan | null>(() => {
    if (campos || servidorDisponible !== false) return null;
    const creada = aFecha(creacionAuth);
    return creada ? { plan: 'prueba', planHasta: agregarMeses(creada, MESES_PRUEBA) } : null;
  }, [campos, servidorDisponible, creacionAuth]);

  const provisional = !campos && Boolean(aproximado);
  const estado: EstadoPlan = estadoDelPlan(campos ?? aproximado, ahora, provisional ? false : soloLectura);
  const codigoCanjeado = planValido(campos)?.codigoCanjeado ?? null;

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

  return { estado, provisional, servidorDisponible, codigoCanjeado, soloLectura, canjear };
}
