import React from 'react';
import { Sueno, Transaccion } from '../types';
import { mesesParaMeta, restanteSueno } from '../suenos';

interface DreamSavingsInsightsProps {
  dream: Sueno;
  transacciones: Transaccion[];
  selectedLanguage: 'ES' | 'EN';
  /** Ahorro mensual disponible estimado (promedio histórico × % destinado a este sueño). */
  ahorroPotencial: number;
  /** Ahorro mensual del plan del sueño (cuota manual o ahorro real). La proyección usa ESTE valor. */
  ahorroPlan: number;
}

export const DreamSavingsInsights: React.FC<DreamSavingsInsightsProps> = ({
  dream,
  transacciones,
  selectedLanguage,
  ahorroPotencial,
  ahorroPlan,
}) => {
  // Proyección con el PLAN del sueño (misma regla que la curva y la recomendación; ver src/suenos.ts)
  const restante = restanteSueno(dream);
  const cumplido = restante <= 0 && (Number(dream.meta) || 0) > 0;
  const meses = mesesParaMeta(restante, ahorroPlan);
  const mesesFaltantes = meses === null ? 999 : meses;

  const fechaProyectada = new Date();
  if (mesesFaltantes !== 999) {
    fechaProyectada.setMonth(fechaProyectada.getMonth() + mesesFaltantes);
  }

  // En buen camino: el plan llega a la meta y no pide más de lo que en promedio te sobra cada mes.
  const planSuperaPotencial = ahorroPotencial > 0 && ahorroPlan > ahorroPotencial;
  const estaEnBuenCamino = mesesFaltantes !== 999 && !planSuperaPotencial;

  const getFormattedMonth = (d: Date) => {
    return d.toLocaleDateString(selectedLanguage === 'ES' ? 'es-CO' : 'en-US', {
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <div id={`dream-insights-${dream.id}`} className="bg-gradient-to-br from-teal-50 to-indigo-50 rounded-2xl p-4 border border-teal-100 text-left mt-2">
      <h4 className="text-[11px] font-black uppercase text-slate-800 tracking-wider mb-3">
        {selectedLanguage === 'ES' ? `Análisis de: ${dream.nombre}` : `ANALYSIS OF: ${dream.nombre}`}
      </h4>

      {/* Tarjetas de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-3.5">
        {/* Tarjeta de Superavit */}
        <div className="bg-white rounded-xl p-3 border-l-4 border-teal-500 shadow-xs">
          <p className="text-[11px] font-bold text-slate-600 mb-0.5">
            {selectedLanguage === 'ES' ? 'Tu plan' : 'Your plan'}
          </p>
          <p className="text-lg font-black text-teal-600">
            ${Math.round(ahorroPlan).toLocaleString('es-CO')}<span className="text-xs font-bold">{selectedLanguage === 'ES' ? '/mes' : '/mo'}</span>
          </p>
          <p className="text-[9px] font-semibold text-slate-600 mt-0.5">
            {selectedLanguage === 'ES'
              ? `Ahorro disponible estimado: $${Math.max(0, ahorroPotencial).toLocaleString('es-CO')}/mes`
              : `Estimated available savings: $${Math.max(0, ahorroPotencial).toLocaleString('es-CO')}/mo`}
          </p>
        </div>

        {/* Proyeccion */}
        <div className="bg-white rounded-xl p-3 border-l-4 border-indigo-500 shadow-xs">
          <p className="text-[11px] font-bold text-slate-600 mb-0.5">
            {selectedLanguage === 'ES' ? 'Fecha proyectada' : 'Projected date'}
          </p>
          <p className="text-sm font-black text-indigo-600">
            {cumplido
              ? (selectedLanguage === 'ES' ? '¡Sueño cumplido!' : 'Dream achieved!')
              : mesesFaltantes === 999 
              ? (selectedLanguage === 'ES' ? 'Indefinida' : 'Undefined')
              : getFormattedMonth(fechaProyectada)}
          </p>
          {!cumplido && mesesFaltantes !== 999 && (
            <p className="text-[9px] font-semibold text-slate-600 mt-0.5">
              {selectedLanguage === 'ES'
                ? `En aprox. ${mesesFaltantes} ${mesesFaltantes === 1 ? 'mes' : 'meses'}`
                : `In approx. ${mesesFaltantes} ${mesesFaltantes === 1 ? 'month' : 'months'}`}
            </p>
          )}
        </div>
      </div>

      {/* Tarjeta de Estado IA */}
      <div className={`rounded-xl p-3 text-white ${
        cumplido || estaEnBuenCamino
          ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
          : 'bg-gradient-to-r from-orange-400 to-rose-500'
      }`}>
        <p className="text-xs font-black mb-1 flex items-center gap-1.5">
          {cumplido
            ? (selectedLanguage === 'ES' ? '🎉 ¡Sueño cumplido!' : '🎉 Dream achieved!')
            : estaEnBuenCamino
            ? (selectedLanguage === 'ES' ? '✅ Vas en buen camino' : '✅ On track')
            : (selectedLanguage === 'ES' ? '⚠️ Ajusta tu plan' : '⚠️ Needs adjustment')}
        </p>
        <p className="text-[11px] font-bold leading-relaxed opacity-95">
          {cumplido
            ? (selectedLanguage === 'ES' ? 'Ya alcanzaste la meta de este sueño.' : 'You already reached this dream\'s goal.')
            : estaEnBuenCamino
            ? (selectedLanguage === 'ES'
                ? `Con tu plan llegas a tu sueño en ${mesesFaltantes} ${mesesFaltantes === 1 ? 'mes' : 'meses'}`
                : `With your plan you reach your dream in ${mesesFaltantes} ${mesesFaltantes === 1 ? 'month' : 'months'}`)
            : planSuperaPotencial
              ? (selectedLanguage === 'ES'
                  ? 'Tu plan pide más de lo que en promedio te sobra cada mes. Baja la cuota o reduce gastos.'
                  : 'Your plan asks for more than you usually have left each month. Lower it or cut expenses.')
              : (selectedLanguage === 'ES'
                  ? 'Define un ahorro mensual mayor que $0 para alcanzar tu sueño'
                  : 'Set a monthly saving above $0 to reach your dream')}
        </p>
      </div>
    </div>
  );
};
