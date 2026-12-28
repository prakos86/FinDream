import React, { useMemo, useState } from 'react';
import { FinDreamLogo } from './FinDreamLogo';
import { markdownLegalAHtml } from '../legal/markdownLegal';
import { textoPrivacidad } from '../legal/privacidad';
import { documentoDeRuta, idiomaDeRutaLegal, rutaPrivacidad, rutaTerminos } from '../legal/rutas';
import { textosLegalesUi } from '../legal/uiTextos';
import { textoTerminos } from '../legal/terminos';
import type { IdiomaLegal } from '../legal/versiones';

const idiomaInicial = (): IdiomaLegal => {
  if (typeof window === 'undefined') return 'ES';
  try {
    const guardado = localStorage.getItem('findream_language');
    if (guardado === 'EN' || guardado === 'ES') {
      const deRuta = idiomaDeRutaLegal(window.location.pathname, guardado);
      // /terms y /privacy abren en inglés; /terminos y /privacidad respetan el idioma guardado si existe.
      if (window.location.pathname === '/terms' || window.location.pathname === '/privacy') return 'EN';
      return deRuta === 'ES' && guardado === 'EN' ? 'EN' : deRuta;
    }
  } catch { /* sin almacenamiento */ }
  return idiomaDeRutaLegal(typeof window !== 'undefined' ? window.location.pathname : '/terminos');
};

export const PaginaLegal: React.FC = () => {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/terminos';
  const doc = documentoDeRuta(pathname);
  const [idioma, setIdioma] = useState<IdiomaLegal>(idiomaInicial);
  const t = textosLegalesUi(idioma);
  const html = useMemo(
    () => markdownLegalAHtml(doc === 'privacidad' ? textoPrivacidad(idioma) : textoTerminos(idioma)),
    [doc, idioma],
  );

  const cambiarIdioma = (nuevo: IdiomaLegal) => {
    setIdioma(nuevo);
    try { localStorage.setItem('findream_language', nuevo); } catch { /* sin almacenamiento */ }
    const destino = doc === 'privacidad' ? rutaPrivacidad(nuevo) : rutaTerminos(nuevo);
    if (typeof window !== 'undefined' && window.location.pathname !== destino) {
      window.history.replaceState({}, '', destino);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-800" data-testid="pagina-legal">
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-2 min-w-0" data-testid="volver-app">
            <span className="h-8 w-8 shrink-0 overflow-hidden flex items-center justify-center">
              <FinDreamLogo size="sm" variant="icon-only" animated={false} />
            </span>
            <span className="text-xs font-black text-teal-800 truncate">{t.volverApp}</span>
          </a>
          <div className="flex items-center gap-1" role="group" aria-label={t.idioma}>
            {(['ES', 'EN'] as const).map(op => (
              <button
                key={op}
                type="button"
                data-testid={`idioma-${op}`}
                aria-pressed={idioma === op}
                onClick={() => cambiarIdioma(op)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer ${idioma === op ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'}`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>
        <nav className="max-w-3xl mx-auto px-4 pb-3 flex flex-wrap gap-3 text-[11px] font-bold">
          <a href={rutaTerminos(idioma)} className={doc === 'terminos' ? 'text-teal-800 underline' : 'text-slate-600'}>{t.terminos}</a>
          <a href={rutaPrivacidad(idioma)} className={doc === 'privacidad' ? 'text-teal-800 underline' : 'text-slate-600'}>{t.privacidad}</a>
        </nav>
      </header>
      <main
        className="max-w-3xl mx-auto px-4 py-6 legal-cuerpo"
        data-testid="texto-legal"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <footer className="max-w-3xl mx-auto px-4 pb-10 text-[11px] text-slate-500">
        <a href="/" className="font-bold text-teal-800 underline">{t.volverApp}</a>
        {' · '}
        <a href={`mailto:privacidad@findream.app`} className="underline">privacidad@findream.app</a>
      </footer>
      <style>{`
        .legal-cuerpo h1 { font-size: 1.35rem; font-weight: 900; line-height: 1.3; margin: 0 0 0.75rem; color: #0f172a; }
        .legal-cuerpo h2 { font-size: 1rem; font-weight: 800; margin: 1.4rem 0 0.5rem; color: #0f172a; }
        .legal-cuerpo p, .legal-cuerpo li { font-size: 0.9rem; line-height: 1.55; margin: 0.4rem 0; }
        .legal-cuerpo ul, .legal-cuerpo ol { padding-left: 1.2rem; margin: 0.4rem 0 0.8rem; }
        .legal-cuerpo strong { font-weight: 800; }
        .legal-cuerpo code { font-size: 0.82rem; background: #f1f5f9; padding: 0.05rem 0.3rem; border-radius: 0.3rem; }
        .legal-cuerpo .tabla-legal { overflow-x: auto; margin: 0.6rem 0 1rem; }
        .legal-cuerpo table { width: 100%; border-collapse: collapse; font-size: 0.78rem; }
        .legal-cuerpo th, .legal-cuerpo td { border: 1px solid #e2e8f0; padding: 0.4rem 0.5rem; text-align: left; vertical-align: top; }
        .legal-cuerpo th { background: #f8fafc; font-weight: 800; }
      `}</style>
    </div>
  );
};
