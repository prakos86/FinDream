import React from 'react';
import { rutaPrivacidad, rutaTerminos } from '../legal/rutas';
import { textosLegalesUi } from '../legal/uiTextos';
import type { IdiomaLegal } from '../legal/versiones';

interface Props {
  idioma: IdiomaLegal;
  marcada: boolean;
  onChange: (v: boolean) => void;
  id?: string;
}

export const CasillaLegal: React.FC<Props> = ({ idioma, marcada, onChange, id = 'casilla-legal' }) => {
  const t = textosLegalesUi(idioma);
  return (
    <label htmlFor={id} className="flex items-start gap-2 min-h-[44px] py-2 text-[11px] leading-snug text-slate-700 font-medium cursor-pointer" data-testid="casilla-legal">
      <input
        id={id}
        type="checkbox"
        checked={marcada}
        onChange={e => onChange(e.target.checked)}
        className="mt-0.5 w-5 h-5 accent-teal-700 shrink-0"
      />
      <span>
        {t.casillaAntes}
        <a href={rutaTerminos(idioma)} target="_blank" rel="noopener noreferrer" className="font-bold text-teal-800 underline">{t.terminos}</a>
        {t.casillaMedio}
        <a href={rutaPrivacidad(idioma)} target="_blank" rel="noopener noreferrer" className="font-bold text-teal-800 underline">{t.privacidad}</a>
        {t.casillaDespues}
      </span>
    </label>
  );
};
