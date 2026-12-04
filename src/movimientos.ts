import type { Transaccion } from './types';

export type MonedaPais = 'CLP' | 'COP';

/** Moneda de una transacción; las antiguas sin `paisMoneda` se asumen de Colombia (igual que el resto de la app). */
export const monedaDeTransaccion = (t: Pick<Transaccion, 'paisMoneda'>): MonedaPais => t.paisMoneda || 'COP';

/** Año-mes ("2026-03") de una fecha ISO o YYYY-MM-DD. Devuelve '' si no se puede leer. */
export const claveMes = (fecha: string): string => {
  const m = (fecha || '').match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}` : '';
};

const sumarMeses = (anio: number, mes0: number, n: number): { anio: number; mes0: number } => {
  const total = anio * 12 + mes0 + n;
  return { anio: Math.floor(total / 12), mes0: ((total % 12) + 12) % 12 };
};

/**
 * Expande las compras en cuotas "legacy" (una transacción con cuotasTotal > 1 y sin idCuotaPrincipal)
 * en una transacción por mes, igual que hace el filtro principal de la app.
 */
export const expandirCuotasLegacy = (items: Transaccion[]): Transaccion[] => {
  const out: Transaccion[] = [];
  for (const item of items) {
    if (item.cuotasTotal && item.cuotasTotal > 1 && !item.idCuotaPrincipal) {
      const m = (item.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!m) { out.push(item); continue; }
      const anio = Number(m[1]);
      const mes0 = Number(m[2]) - 1;
      const dia = m[3];
      for (let i = 1; i <= item.cuotasTotal; i++) {
        const { anio: a, mes0: mm } = sumarMeses(anio, mes0, i - 1);
        out.push({
          ...item,
          id: `${item.id}-cuota-${i}`,
          fecha: `${a}-${String(mm + 1).padStart(2, '0')}-${dia}`,
          cuotaActual: i,
          monto: Math.round(item.monto / item.cuotasTotal),
          montoOriginal: Math.round(item.monto / item.cuotasTotal),
          montoTotalCompra: item.monto,
          idCuotaPrincipal: `legacy-${item.id}`,
        });
      }
    } else {
      out.push(item);
    }
  }
  return out;
};

export interface PuntoTendencia {
  clave: string; // YYYY-MM
  anio: number;
  mes0: number; // 0-11
  ingresos: number;
  gastos: number;
  balance: number;
}

/**
 * Serie mensual de ingresos vs gastos de los últimos `meses` meses (incluye el mes de `hoy`),
 * solo de la moneda indicada. Los meses sin movimientos salen con 0 para que el gráfico no tenga huecos.
 */
export const serieMensual = (
  transacciones: Transaccion[],
  meses: number,
  moneda: MonedaPais,
  hoy: Date = new Date()
): PuntoTendencia[] => {
  const n = Math.max(1, Math.floor(meses));
  const puntos: PuntoTendencia[] = [];
  const indice = new Map<string, PuntoTendencia>();
  for (let i = n - 1; i >= 0; i--) {
    const { anio, mes0 } = sumarMeses(hoy.getFullYear(), hoy.getMonth(), -i);
    const clave = `${anio}-${String(mes0 + 1).padStart(2, '0')}`;
    const p: PuntoTendencia = { clave, anio, mes0, ingresos: 0, gastos: 0, balance: 0 };
    puntos.push(p);
    indice.set(clave, p);
  }
  for (const t of expandirCuotasLegacy(transacciones)) {
    if (monedaDeTransaccion(t) !== moneda) continue;
    const p = indice.get(claveMes(t.fecha));
    if (!p) continue;
    const monto = Math.abs(Number(t.monto) || 0);
    if (t.tipo === 'Ingreso') p.ingresos += monto;
    else if (t.tipo === 'Gasto') p.gastos += monto;
  }
  for (const p of puntos) p.balance = p.ingresos - p.gastos;
  return puntos;
};

/**
 * Separa los movimientos del país activo (los que "Limpiar datos" borra) del resto, que se conserva.
 * Los registros antiguos sin `paisMoneda` cuentan como de Colombia.
 */
export const separarMovimientosPorPais = (
  transacciones: Transaccion[],
  moneda: MonedaPais
): { conservar: Transaccion[]; borrar: Transaccion[] } => {
  const conservar: Transaccion[] = [];
  const borrar: Transaccion[] = [];
  for (const t of transacciones) (monedaDeTransaccion(t) === moneda ? borrar : conservar).push(t);
  return { conservar, borrar };
};
