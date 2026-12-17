import React from 'react';

/**
 * Esqueleto de la pestaña Sueños mientras llegan los datos de la nube.
 * Antes aparecía «Registrar tu Primer Sueño» unos segundos aunque la persona ya tuviera uno guardado.
 */
export const EsqueletoSueno: React.FC<{ idioma: string }> = ({ idioma }) => {
  const es = idioma !== 'EN';
  return (
    <div
      id="sueno-cargando"
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="space-y-5"
    >
      <span className="sr-only">{es ? 'Cargando tu sueño…' : 'Loading your dream…'}</span>
      <div className="bg-white rounded-3xl p-6 shadow-md border border-slate-200 space-y-4 animate-pulse motion-reduce:animate-none" aria-hidden="true">
        <div className="h-3 w-28 rounded-full bg-slate-200" />
        <div className="h-5 w-3/4 rounded-full bg-slate-200" />
        <div className="h-3 w-full rounded-full bg-slate-100" />
        <div className="h-3 w-5/6 rounded-full bg-slate-100" />
        <div className="h-40 w-full rounded-2xl bg-slate-100" />
        <div className="flex gap-3">
          <div className="h-12 flex-1 rounded-2xl bg-slate-100" />
          <div className="h-12 flex-1 rounded-2xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
};
