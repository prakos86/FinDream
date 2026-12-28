import React, { useCallback, useEffect, useState } from 'react';
import { resolverAvisoIA, suscribirAvisoIA } from '../legal/iaConsentimiento';
import { rutaPrivacidad } from '../legal/rutas';
import { textosLegalesUi } from '../legal/uiTextos';
import type { IdiomaLegal } from '../legal/versiones';
import { useDialogoAccesible } from './useDialogoAccesible';

export const AvisoIA: React.FC<{ idioma: IdiomaLegal }> = ({ idioma }) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => suscribirAvisoIA(setVisible), []);
  const cerrar = useCallback(() => resolverAvisoIA(false), []);
  const dialogoRef = useDialogoAccesible(visible, cerrar);
  if (!visible) return null;
  const t = textosLegalesUi(idioma);
  return (
    <div className="fixed inset-0 z-[190] bg-slate-900/70 flex items-end sm:items-center justify-center p-4" data-testid="aviso-ia">
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aviso-ia-titulo"
        tabIndex={-1}
        className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-3 outline-none"
      >
        <h2 id="aviso-ia-titulo" className="text-base font-black text-slate-900">{t.iaTitulo}</h2>
        <p className="text-xs text-slate-700 leading-relaxed">{t.iaP1}</p>
        <p className="text-xs text-slate-700 leading-relaxed">
          {t.iaP2a}<strong>{t.iaP2b}</strong>{t.iaP2c}<strong>{t.iaP2d}</strong>{t.iaP2e}
        </p>
        <p className="text-xs text-slate-700">
          {t.iaMas}
          <a href={rutaPrivacidad(idioma)} target="_blank" rel="noopener noreferrer" className="font-bold text-teal-800 underline">{t.privacidad}</a>.
        </p>
        <div className="flex gap-2 pt-1">
          <button type="button" data-testid="ia-ahora-no" onClick={cerrar}
            className="flex-1 min-h-[44px] py-2.5 bg-slate-100 text-slate-800 text-xs font-bold rounded-xl cursor-pointer">
            {t.iaAhoraNo}
          </button>
          <button type="button" data-testid="ia-continuar" onClick={() => resolverAvisoIA(true)}
            className="flex-1 min-h-[44px] py-2.5 bg-teal-700 text-white text-xs font-black rounded-xl cursor-pointer">
            {t.iaContinuar}
          </button>
        </div>
      </div>
    </div>
  );
};
