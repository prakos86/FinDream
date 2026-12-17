import React from 'react';
import { RetrasoAparicion } from '../cargaDiferida';
import { EsqueletoSueno } from './EsqueletoSueno';

/**
 * Marcador mientras se descarga el código de Movimientos. Sigue el estilo de EsqueletoSueno (tarjeta blanca
 * rounded-3xl con borde y barras internas), con la forma aproximada de Movimientos: totales, filtros y lista.
 * Aparece solo si la descarga tarda más de 150 ms, para no dar un destello.
 */
export const EsqueletoPestana: React.FC<{ idioma: string }> = ({ idioma }) => {
  const es = idioma !== 'EN';
  return (
    <RetrasoAparicion>
      {/* Mismo margen de 20 px que el contenido de la pantalla, para que la tarjeta no salte (UX retest PR #56, N1) */}
      <div className="p-5">
      <div role="status" aria-busy="true" aria-live="polite" className="space-y-4" data-testid="esqueleto-pestana">
        <span className="sr-only">{es ? 'Cargando…' : 'Loading…'}</span>
        <div aria-hidden="true" className="space-y-4">
          <div className="bg-white rounded-3xl p-6 shadow-md border border-slate-200 space-y-4 animate-pulse motion-reduce:animate-none">
            <div className="h-3 w-28 rounded-full bg-slate-200" />
            <div className="h-8 w-1/2 rounded-full bg-slate-200" />
            <div className="flex gap-3">
              <div className="h-16 flex-1 rounded-2xl bg-slate-100" />
              <div className="h-16 flex-1 rounded-2xl bg-slate-100" />
            </div>
          </div>
          <div className="flex gap-2 animate-pulse motion-reduce:animate-none">
            <div className="h-9 w-20 rounded-full bg-slate-200" />
            <div className="h-9 w-20 rounded-full bg-slate-200" />
            <div className="h-9 w-20 rounded-full bg-slate-200" />
          </div>
          <div className="bg-white rounded-3xl p-5 shadow-md border border-slate-200 space-y-4 animate-pulse motion-reduce:animate-none">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 rounded-full bg-slate-200" />
                  <div className="h-3 w-1/3 rounded-full bg-slate-100" />
                </div>
                <div className="h-4 w-16 rounded-full bg-slate-200" />
              </div>
            ))}
          </div>
        </div>
      </div>
      </div>
    </RetrasoAparicion>
  );
};

/** Respaldo de Sueños: el mismo esqueleto del sueño que se usa mientras llegan los datos, para que no cambie de forma. */
export const EsqueletoSuenoDiferido: React.FC<{ idioma: string }> = ({ idioma }) => (
  <RetrasoAparicion>
    <div className="p-5">
      <EsqueletoSueno idioma={idioma} />
    </div>
  </RetrasoAparicion>
);
