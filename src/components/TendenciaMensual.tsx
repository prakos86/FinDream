import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, TrendingUp } from 'lucide-react';
import { Transaccion } from '../types';
import { serieMensual, MonedaPais } from '../movimientos';
import { aniosDisponibles, exportarAnioAExcel } from '../exportarAnio';

interface TendenciaMensualProps {
  transacciones: Transaccion[];
  moneda: MonedaPais;
  hideBalances: boolean;
  onExportResultado?: (ok: boolean, mensaje: string) => void;
}

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const abreviar = (n: number): string => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace('.', ',')} M`;
  if (abs >= 1_000) return `${Math.round(n / 1_000)} mil`;
  return String(Math.round(n));
};

/** Tendencia mensual de ingresos vs gastos (6 o 12 meses) y exportación del año a Excel. */
export const TendenciaMensual: React.FC<TendenciaMensualProps> = ({ transacciones, moneda, hideBalances, onExportResultado }) => {
  const [meses, setMeses] = useState<6 | 12>(6);
  const anios = useMemo(() => aniosDisponibles(transacciones, moneda), [transacciones, moneda]);
  const [anioExport, setAnioExport] = useState<number>(() => new Date().getFullYear());
  const [exportando, setExportando] = useState(false);

  const datos = useMemo(
    () => serieMensual(transacciones, meses, moneda).map(p => ({
      mes: `${MESES_CORTOS[p.mes0]}${meses === 12 ? ` ${String(p.anio).slice(2)}` : ''}`,
      Ingresos: p.ingresos,
      Gastos: p.gastos,
    })),
    [transacciones, meses, moneda]
  );
  const hayDatos = datos.some(d => d.Ingresos > 0 || d.Gastos > 0);

  const formato = (n: number) =>
    hideBalances ? '******' : n.toLocaleString(moneda === 'CLP' ? 'es-CL' : 'es-CO', { style: 'currency', currency: moneda, maximumFractionDigits: 0 });

  const exportar = async () => {
    setExportando(true);
    try {
      const n = await exportarAnioAExcel(transacciones, anioExport, moneda);
      onExportResultado?.(true, n > 0 ? `Se exportaron ${n} movimientos de ${anioExport}` : `No hay movimientos en ${anioExport}; se descargó el archivo vacío`);
    } catch (e) {
      console.error('No se pudo exportar a Excel', e);
      onExportResultado?.(false, 'No se pudo generar el archivo de Excel');
    } finally {
      setExportando(false);
    }
  };

  return (
    <div id="tendencia-mensual" className="bg-white p-4 rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-gray-100 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-indigo-600" /> Tendencia mensual
        </h3>
        <div className="flex bg-gray-100 p-0.5 rounded-lg">
          {([6, 12] as const).map(n => (
            <button
              key={n}
              type="button"
              onClick={() => setMeses(n)}
              className={`px-2.5 py-1 text-[10px] font-black rounded-md cursor-pointer transition-colors ${meses === n ? 'bg-[#312E81] text-white' : 'text-gray-600'}`}
            >
              {n} meses
            </button>
          ))}
        </div>
      </div>

      {hayDatos ? (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={datos} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#6B7280' }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 10, fill: '#6B7280' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => (hideBalances ? '' : abreviar(v))}
              />
              <Tooltip formatter={(v: number) => formato(v)} cursor={{ fill: 'rgba(99,102,241,0.06)' }} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="Ingresos" fill="#10B981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Gastos" fill="#EF4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 text-center py-8 font-medium">
          Aún no hay movimientos en los últimos {meses} meses.
        </p>
      )}

      <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
        <select
          aria-label="Año a exportar"
          value={anioExport}
          onChange={e => setAnioExport(Number(e.target.value))}
          className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 outline-none cursor-pointer"
        >
          {anios.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <button
          id="btn-exportar-excel"
          type="button"
          disabled={exportando}
          onClick={exportar}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-black uppercase tracking-wide rounded-lg cursor-pointer transition active:scale-95"
        >
          <Download className="w-3.5 h-3.5" />
          {exportando ? 'Generando...' : `Exportar ${anioExport} a Excel`}
        </button>
      </div>
    </div>
  );
};
