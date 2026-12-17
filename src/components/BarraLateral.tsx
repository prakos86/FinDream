import React, { useState } from 'react';
import { Navigation, Wallet, Cloud, Sparkles, Plus, X } from 'lucide-react';
import { FinDreamLogo } from './FinDreamLogo';
import { PESTANAS_PRINCIPALES, type PestanaPrincipal, type Idioma } from '../navegacion';
import type { TipoMovimiento } from '../types';

/**
 * Barra lateral de escritorio (JAR-29, fase 1 de ux-escritorio.md). Solo existe desde lg (≥1024 px):
 * 72 px con iconos en lg y 240 px con etiquetas en xl. En móvil y en el marco de teléfono (<1024 px)
 * lleva «hidden», así que no cambia nada.
 * Reemplaza en escritorio a la barra inferior, al «+» flotante y al «+» flotante de Recurrentes.
 */
export interface BarraLateralProps {
  idioma: Idioma;
  pestanaActiva: PestanaPrincipal['id'];
  onPestana: (id: PestanaPrincipal['id']) => void;
  onAgregar: () => void;
  onNuevoRecurrente: (tipo: TipoMovimiento) => void;
  onMiCuenta: () => void;
  etiquetaMiCuenta: string;
  inicialUsuario: string;
  /** Sugerencia «Prueba importar tu extracto»: en escritorio sale junto al «+» de la barra. */
  sugerencia?: { texto: string; etiquetaCerrar: string; onCerrar: () => void } | null;
}

const ICONOS = { Navigation, Wallet, Cloud, Sparkles } as const;

export const TEXTOS_BARRA = {
  ES: {
    nav: 'Navegación principal',
    agregar: 'Agregar movimiento',
    recurrente: 'Agregar gasto o ingreso fijo',
    menuRecurrente: 'Nuevo recurrente',
    gastoFijo: '+ Gasto fijo',
    ingresoFijo: '+ Ingreso fijo',
  },
  EN: {
    nav: 'Main navigation',
    agregar: 'Add transaction',
    recurrente: 'Add fixed expense or income',
    menuRecurrente: 'New recurring',
    gastoFijo: '+ Fixed expense',
    ingresoFijo: '+ Fixed income',
  },
} as const;

// Anillo de foco visible para teclado (UX, opcional en fase 1)
const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00897B] focus-visible:ring-offset-2';

export const BarraLateral: React.FC<BarraLateralProps> = ({
  idioma,
  pestanaActiva,
  onPestana,
  onAgregar,
  onNuevoRecurrente,
  onMiCuenta,
  etiquetaMiCuenta,
  inicialUsuario,
  sugerencia,
}) => {
  const tx = TEXTOS_BARRA[idioma];
  const [menuRecurrente, setMenuRecurrente] = useState(false);
  return (
    <aside
      id="barra-lateral"
      data-testid="barra-lateral"
      className="hidden lg:flex lg:flex-col absolute left-0 inset-y-0 z-30 w-[72px] xl:w-60 bg-white border-r border-gray-100 py-5 px-3 xl:px-4 gap-5"
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5 justify-center xl:justify-start xl:px-1">
        <div className="relative w-11 h-11 flex items-center justify-center bg-white rounded-xl border border-teal-100 p-0.5 flex-shrink-0 shadow-xs">
          <FinDreamLogo size="sm" variant="icon-only" animated={false} idPrefijo="fd-barra" />
        </div>
        <span className="hidden xl:inline text-lg font-black tracking-tight text-gray-950">FinDream</span>
      </div>

      {/* Acción principal y acción secundaria (Recurrentes) */}
      <div className="flex flex-col gap-2">
        <div className="relative">
          <button
            type="button"
            id="barra-agregar"
            data-testid="barra-agregar"
            onClick={onAgregar}
            aria-label={tx.agregar}
            title={tx.agregar}
            className={'w-full h-12 rounded-2xl bg-[#0d9488] hover:bg-[#0b7f75] text-white flex items-center justify-center xl:justify-start gap-2 xl:px-4 shadow-md active:scale-95 transition cursor-pointer select-none ' + FOCO}
          >
            <Plus className="w-6 h-6 stroke-[3px] flex-shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline text-sm font-black whitespace-nowrap">{tx.agregar}</span>
          </button>
          {sugerencia && (
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50" data-testid="barra-sugerencia">
              <div role="status" className="relative bg-[#312E81] text-white text-[11px] font-black pl-4 pr-1.5 py-1.5 rounded-2xl shadow-xl whitespace-nowrap border border-indigo-700 flex items-center gap-1.5">
                {sugerencia.texto}
                <button
                  type="button"
                  onClick={sugerencia.onCerrar}
                  aria-label={sugerencia.etiquetaCerrar}
                  className={'ml-1 w-6 h-6 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center cursor-pointer ' + FOCO}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-[#312E81] rotate-45 border-l border-b border-indigo-700" />
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            id="barra-recurrente"
            data-testid="barra-recurrente"
            aria-haspopup="menu"
            aria-expanded={menuRecurrente}
            aria-label={tx.recurrente}
            title={tx.recurrente}
            onClick={() => setMenuRecurrente(v => !v)}
            className={'w-full h-10 rounded-2xl border border-[#0d9488]/40 bg-white hover:bg-teal-50 text-[#00796B] flex items-center justify-center xl:justify-start gap-2 xl:px-4 transition cursor-pointer select-none ' + FOCO}
          >
            <Plus className={'w-5 h-5 stroke-[3px] flex-shrink-0 transition-transform ' + (menuRecurrente ? 'rotate-45' : '')} aria-hidden="true" />
            <span className="hidden xl:inline text-xs font-black text-left leading-tight">{tx.recurrente}</span>
          </button>
          {menuRecurrente && (
            <div role="menu" aria-label={tx.menuRecurrente} className="absolute left-full top-0 ml-3 z-50 flex flex-col gap-2 p-1.5 rounded-2xl bg-white shadow-xl ring-1 ring-slate-200">
              <button type="button" role="menuitem" id="barra-gasto-fijo"
                onClick={() => { setMenuRecurrente(false); onNuevoRecurrente('Gasto'); }}
                className={'min-h-[44px] px-4 py-2 rounded-full bg-[#312E81] text-white text-xs font-black shadow-lg cursor-pointer whitespace-nowrap ' + FOCO}>
                {tx.gastoFijo}
              </button>
              <button type="button" role="menuitem" id="barra-ingreso-fijo"
                onClick={() => { setMenuRecurrente(false); onNuevoRecurrente('Ingreso'); }}
                className={'min-h-[44px] px-4 py-2 rounded-full bg-[#00897B] text-white text-xs font-black shadow-lg cursor-pointer whitespace-nowrap ' + FOCO}>
                {tx.ingresoFijo}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Las 4 pestañas */}
      <nav aria-label={tx.nav} className="flex flex-col gap-1">
        {PESTANAS_PRINCIPALES.map(tab => {
          const activa = pestanaActiva === tab.id;
          const etiqueta = tab.etiqueta[idioma];
          const Icono = ICONOS[tab.icono];
          return (
            <button
              key={tab.id}
              id={'barra-tab-' + tab.id}
              type="button"
              aria-label={etiqueta}
              title={etiqueta}
              aria-current={activa ? 'page' : undefined}
              onClick={() => onPestana(tab.id)}
              className={'w-full h-11 rounded-xl flex items-center justify-center xl:justify-start gap-3 xl:px-3 transition cursor-pointer select-none ' + FOCO + ' ' + (activa ? 'bg-teal-50 text-[#00796B]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800')}
            >
              <Icono className="w-5.5 h-5.5 stroke-[2.5px] flex-shrink-0" aria-hidden="true" />
              <span className={'hidden xl:inline text-sm whitespace-nowrap ' + (activa ? 'font-black' : 'font-bold')} lang={idioma === 'ES' ? 'es' : 'en'}>{etiqueta}</span>
            </button>
          );
        })}
      </nav>

      {/* Mi Cuenta abajo */}
      <button
        type="button"
        data-testid="barra-mi-cuenta"
        aria-label={etiquetaMiCuenta}
        title={etiquetaMiCuenta}
        onClick={onMiCuenta}
        className={'mt-auto w-full h-12 rounded-xl flex items-center justify-center xl:justify-start gap-3 xl:px-3 text-[#00796B] hover:bg-teal-50 transition cursor-pointer select-none ' + FOCO}
      >
        <span className="w-8 h-8 rounded-full bg-[#00897B] text-white flex items-center justify-center font-bold text-sm flex-shrink-0" aria-hidden="true">{inicialUsuario}</span>
        <span className="hidden xl:inline text-sm font-black whitespace-nowrap">{etiquetaMiCuenta}</span>
      </button>
    </aside>
  );
};
