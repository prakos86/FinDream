import { useState, useEffect } from "react";
import { UF_API_URL, ValorUF, parsearRespuestaUF, valorUFRespaldo } from "../uf";

const CACHE_KEY = "findream_uf_v1";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas (la UF cambia una vez al día)

interface UFCache {
  valor: number;
  fecha: string;
  timestamp: number;
}

const leerCache = (): UFCache | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UFCache;
    return Number.isFinite(parsed?.valor) && parsed.valor > 0 ? parsed : null;
  } catch {
    return null;
  }
};

/**
 * Valor oficial de la UF. Mismo patrón que useExchangeRate: cache en localStorage + fetch + respaldo.
 * Orden de respaldo: API -> último valor guardado (aunque esté vencido) -> constante aproximada.
 * Solo consulta la red si `habilitado` (Chile) para no hacer llamadas innecesarias en Colombia.
 */
export const useUF = (habilitado: boolean) => {
  const [uf, setUf] = useState<ValorUF | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!habilitado) return;
    const cache = leerCache();
    if (cache && Date.now() - cache.timestamp < CACHE_TTL_MS) {
      setUf({ valor: cache.valor, fecha: cache.fecha, esRespaldo: false });
      return;
    }
    let cancelado = false;
    setLoading(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    fetch(UF_API_URL, { signal: controller.signal })
      .then(r => {
        if (!r.ok) throw new Error(`UF HTTP ${r.status}`);
        return r.json();
      })
      .then(data => {
        const parsed = parsearRespuestaUF(data);
        if (!parsed) throw new Error("Formato UF inesperado");
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ valor: parsed.valor, fecha: parsed.fecha, timestamp: Date.now() }));
        } catch {}
        if (!cancelado) setUf(parsed);
      })
      .catch(() => {
        if (cancelado) return;
        // Respaldo: último valor guardado de la API (aunque esté vencido) o constante aproximada
        if (cache) setUf({ valor: cache.valor, fecha: cache.fecha, esRespaldo: false });
        else setUf(valorUFRespaldo());
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!cancelado) setLoading(false);
      });
    return () => { cancelado = true; clearTimeout(timeout); controller.abort(); };
  }, [habilitado]);

  return { uf, loading };
};
