import React from 'react';

/** Marcador mientras se descarga el código de una pestaña (Movimientos o Sueños). Sin texto: dura muy poco. */
export const EsqueletoPestana: React.FC = () => (
  <div aria-busy="true" aria-live="polite" className="space-y-3 px-4 pt-4 animate-pulse">
    <div className="h-28 rounded-2xl bg-slate-200/70" />
    <div className="h-16 rounded-2xl bg-slate-200/60" />
    <div className="h-16 rounded-2xl bg-slate-200/50" />
  </div>
);
