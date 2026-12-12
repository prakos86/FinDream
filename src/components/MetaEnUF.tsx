import React from 'react';
import { ValorUF, clpAUF, ufACLP } from '../uf';

interface MetaEnUFProps {
  /** Valor vigente de la UF; null mientras carga. */
  valorUF: ValorUF | null;
  /** Meta en UF actual (null/undefined = la meta se maneja en pesos). */
  metaUF: number | null | undefined;
  /** Meta actual en pesos: al activar el modo UF se convierte a UF para no perder lo que ya escribió. */
  metaCLPActual?: number;
  /** Se llama al cambiar: metaUF null = volver a pesos; si no, también entrega su equivalente en CLP
   *  (null al activar el modo, para no alterar la meta en pesos hasta que el usuario edite las UF). */
  onChange: (metaUF: number | null, metaCLP: number | null) => void;
  /** Idioma de la interfaz (QA M13). */
  idioma?: 'ES' | 'EN';
  /** Estilo para tarjetas oscuras (sueño seleccionado). */
  oscuro?: boolean;
}

/**
 * Selector "definir la meta en UF" + conversión a pesos chilenos con el valor oficial de la UF.
 * Solo se renderiza en Chile (quien lo usa decide cuándo mostrarlo).
 */
export const MetaEnUF: React.FC<MetaEnUFProps> = ({ valorUF, metaUF, metaCLPActual, onChange, oscuro = false, idioma = 'ES' }) => {
  const es = idioma !== 'EN';
  const activo = metaUF !== null && metaUF !== undefined;
  const texto = oscuro ? 'text-indigo-100' : 'text-slate-600';
  const inputCls = oscuro
    ? 'bg-indigo-900/40 text-white border-indigo-400/30 border'
    : 'bg-white text-slate-800 border border-slate-300 focus:border-indigo-400';

  const alternar = (on: boolean) => {
    if (!on) return onChange(null, null);
    const inicial = valorUF && metaCLPActual ? clpAUF(metaCLPActual, valorUF.valor) : 0;
    onChange(inicial > 0 ? inicial : 1, null);
  };

  return (
    <div className="space-y-1.5" onClick={e => e.stopPropagation()}>
      <label className={`flex items-center gap-2 text-[10.5px] font-black cursor-pointer ${texto}`}>
        <input
          type="checkbox"
          checked={activo}
          onChange={e => alternar(e.target.checked)}
          className="accent-teal-600"
        />
        {es ? '🇨🇱 Definir el costo en UF' : '🇨🇱 Set the cost in UF'}
      </label>
      {activo && (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-black ${texto}`}>UF</span>
            <input
              type="number"
              min={0.01}
              step="0.01"
              inputMode="decimal"
              aria-label={es ? 'Costo en UF' : 'Cost in UF'}
              value={metaUF || ''}
              onChange={e => {
                const uf = Math.max(0, Number(e.target.value));
                onChange(uf, valorUF ? ufACLP(uf, valorUF.valor) : null);
              }}
              className={`w-full rounded-lg px-2.5 py-2 text-xs font-bold focus:outline-none shadow-inner ${inputCls}`}
            />
          </div>
          <p className={`text-[11px] font-semibold ${texto}`}>
            {valorUF
              ? `≈ $${ufACLP(metaUF || 0, valorUF.valor).toLocaleString('es-CL')} CLP · 1 UF = $${valorUF.valor.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${valorUF.fecha ? ` (${valorUF.fecha})` : ''}`
              : (es ? 'Cargando el valor de la UF...' : 'Loading the UF value...')}
            {valorUF?.esRespaldo && (es ? ' · valor aproximado (sin conexión a mindicador.cl)' : ' · approximate value (no connection to mindicador.cl)')}
          </p>
        </div>
      )}
    </div>
  );
};
