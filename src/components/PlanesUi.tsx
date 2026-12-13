import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CalendarClock, Sparkles, X } from 'lucide-react';
import { formatearPrecio, ofertasDePais, type EstadoPlan, type PaisPlan, type Plan } from '../planes';
import { textosPlanes, type Idioma } from '../planesTextos';
import type { ResultadoCanjeCliente } from '../hooks/usePlan';
import { CodigoCanje } from './CodigoCanje';

const enPortal = (nodo: React.ReactElement) =>
  typeof document !== 'undefined' ? createPortal(nodo, document.body) : nodo;

interface EstadoUi {
  idioma: Idioma;
  estado: EstadoPlan;
  /** Fecha aproximada (el servidor no confirmó el plan). */
  provisional: boolean;
}

/** Línea de estado: «Prueba · Te quedan 23 días» / «Tu plan terminó». */
export const ResumenPlan: React.FC<EstadoUi> = ({ idioma, estado, provisional }) => {
  const t = textosPlanes(idioma);
  if (!estado.conPlan || !estado.plan || !estado.planHasta) {
    return <p className="text-xs font-bold text-slate-500">{t.revisando}</p>;
  }
  const vencido = estado.vencido;
  return (
    <div className="space-y-1" data-testid="resumen-plan">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black uppercase tracking-wide">
          {t.nombresPlan[estado.plan]}
        </span>
        <span className={`text-sm font-black ${vencido ? 'text-rose-700' : 'text-slate-900'}`}>
          {vencido ? t.planTermino : t.quedan(estado.diasRestantes ?? 0)}
        </span>
      </div>
      <p className="text-[11px] font-medium text-slate-500">
        {vencido ? t.terminoEl(estado.planHasta) : t.terminaEl(estado.planHasta)}
      </p>
      {provisional && <p className="text-[11px] font-medium text-amber-700">{t.aproximado}</p>}
    </div>
  );
};

interface TarjetaPlanProps extends EstadoUi {
  codigoCanjeado: string | null;
  onCanjear: (codigo: string) => Promise<ResultadoCanjeCliente>;
  onVerPlanes: () => void;
}

/** Sección «Mi plan» de Mi Cuenta: estado, cuenta regresiva, «Ver planes» y el campo del código. */
export const TarjetaPlan: React.FC<TarjetaPlanProps> = ({ idioma, estado, provisional, codigoCanjeado, onCanjear, onVerPlanes }) => {
  const t = textosPlanes(idioma);
  return (
    <section id="mi-plan-card" aria-label={t.miPlan} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-sm text-left">
      <h4 className="flex items-center gap-1.5 text-[11px] font-black text-slate-500 uppercase tracking-wider">
        <CalendarClock className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
        {t.miPlan}
      </h4>
      <ResumenPlan idioma={idioma} estado={estado} provisional={provisional} />
      <button
        type="button"
        onClick={onVerPlanes}
        className="w-full min-h-[44px] rounded-xl border border-teal-200 bg-teal-50 text-[#00796B] text-xs font-black uppercase tracking-wide cursor-pointer hover:bg-teal-100 transition"
      >
        {t.verPlanes}
      </button>
      <div className="pt-3.5 border-t border-slate-100">
        <CodigoCanje idioma={idioma} idBase="cuenta" codigoCanjeado={codigoCanjeado} onCanjear={onCanjear} />
      </div>
    </section>
  );
};

interface PlanesPantallaProps extends EstadoUi {
  abierto: boolean;
  onCerrar: () => void;
  pais: PaisPlan;
  codigoCanjeado: string | null;
  onCanjear: (codigo: string) => Promise<ResultadoCanjeCliente>;
}

/** Pantalla de planes: precios de lista por país, equivalente por mes y ahorro. «Pagar» aún no cobra. */
export const PlanesPantalla: React.FC<PlanesPantallaProps> = ({ abierto, onCerrar, pais, idioma, estado, provisional, codigoCanjeado, onCanjear }) => {
  const t = textosPlanes(idioma);
  const [avisoPago, setAvisoPago] = useState<Plan | null>(null);
  useEffect(() => { if (!abierto) setAvisoPago(null); }, [abierto]);
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abierto, onCerrar]);
  if (!abierto) return null;

  const ofertas = ofertasDePais(pais);
  const moneda = ofertas[0].moneda;

  return enPortal(
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={t.tituloPlanes} id="planes-pantalla">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[3px]" onClick={onCerrar} aria-hidden="true" />
      <div className="relative w-full sm:max-w-md bg-[#f4f5f9] rounded-t-[30px] sm:rounded-[30px] max-h-[94%] overflow-y-auto no-scrollbar shadow-2xl border-t border-slate-100 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-4 text-left">
        <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto flex-shrink-0" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[19px] font-black text-slate-900 tracking-tight leading-tight">{t.tituloPlanes}</h3>
            <p className="text-xs font-medium text-slate-600 mt-1">{t.subtituloPlanes}</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label={t.cerrar} className="w-10 h-10 -mr-1 -mt-1 flex-shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200/60 cursor-pointer">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <ResumenPlan idioma={idioma} estado={estado} provisional={provisional} />
        </div>

        <div className="space-y-3">
          {ofertas.map(o => (
            <div key={o.plan} data-plan={o.plan} className={`bg-white rounded-2xl border p-4 shadow-sm space-y-2 ${o.plan === 'anual' ? 'border-teal-300 ring-1 ring-teal-200' : 'border-slate-200'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900">{t.nombresPlan[o.plan]}</p>
                  <p className="text-[11px] font-medium text-slate-500">{t.meses(o.meses)}</p>
                </div>
                {o.ahorroPct > 0 && (
                  <span className="flex-shrink-0 px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black whitespace-nowrap">{t.ahorras(o.ahorroPct)}</span>
                )}
              </div>
              <p className="text-[26px] leading-none font-black text-slate-900 tracking-tight">{formatearPrecio(o.moneda, o.precio)}</p>
              <p className="text-xs font-bold text-slate-600">
                {o.meses === 1 ? t.alMesMensual(formatearPrecio(o.moneda, o.porMes)) : t.alMes(formatearPrecio(o.moneda, o.porMes))}
              </p>
              {o.ahorroMonto > 0 && (
                <p className="text-[11px] font-bold text-teal-700">{t.ahorroMonto(formatearPrecio(o.moneda, o.ahorroMonto))}</p>
              )}
              <button
                type="button"
                onClick={() => setAvisoPago(o.plan)}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-teal-700 to-indigo-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer active:scale-[0.98] transition"
              >
                {t.pagar}
              </button>
              {avisoPago === o.plan && (
                <p role="status" className="flex items-start gap-2 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                  <Sparkles className="w-4 h-4 flex-shrink-0 mt-px" aria-hidden="true" />
                  <span className="min-w-0 break-words">{t.pagosProximamente}</span>
                </p>
              )}
            </div>
          ))}
        </div>

        <p className="text-[11px] font-medium text-slate-500">{t.precioPais(moneda)}</p>
        {estado.soloLecturaActivo && <p className="text-[11px] font-medium text-slate-500">{t.notaSoloLectura}</p>}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <CodigoCanje idioma={idioma} idBase="planes" codigoCanjeado={codigoCanjeado} onCanjear={onCanjear} />
        </div>
      </div>
    </div>
  );
};

interface BannerPlanProps {
  idioma: Idioma;
  estado: EstadoPlan;
  onVerPlanes: () => void;
}

/**
 * Banner bajo el encabezado. Plan terminado con solo lectura encendida: aviso fijo (sin cerrar).
 * Quedan 7 días o menos: aviso suave que se puede ocultar. Con el interruptor apagado no hay bloqueo ni aviso de fin.
 */
export const BannerPlan: React.FC<BannerPlanProps> = ({ idioma, estado, onVerPlanes }) => {
  const t = textosPlanes(idioma);
  const [oculto, setOculto] = useState(false);
  if (estado.bloqueaEscritura) {
    return (
      <div role="alert" id="banner-solo-lectura" className="flex-shrink-0 flex items-center gap-2.5 px-4 py-2.5 bg-rose-50 border-b border-rose-200">
        <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-rose-800 leading-tight">{t.bannerTerminoTitulo}</p>
          <p className="text-[11px] font-medium text-rose-700 leading-snug">{t.bannerTerminoTexto}</p>
        </div>
        <button type="button" onClick={onVerPlanes} className="flex-shrink-0 min-h-[40px] px-3 rounded-xl bg-rose-600 text-white text-[11px] font-black uppercase tracking-wide cursor-pointer">
          {t.verPlanes}
        </button>
      </div>
    );
  }
  if (estado.conPlan && estado.porVencer && !oculto) {
    return (
      <div role="status" id="banner-prueba-por-vencer" className="flex-shrink-0 flex items-center gap-2.5 px-4 py-2 bg-amber-50 border-b border-amber-200">
        <CalendarClock className="w-4 h-4 text-amber-700 flex-shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-xs font-black text-amber-900 leading-tight">{t.bannerPorVencer(estado.diasRestantes ?? 0)}</p>
        <button type="button" onClick={onVerPlanes} className="flex-shrink-0 min-h-[40px] px-3 rounded-xl bg-amber-600 text-white text-[11px] font-black uppercase tracking-wide cursor-pointer">
          {t.verPlanes}
        </button>
        <button type="button" onClick={() => setOculto(true)} aria-label={t.ocultarAviso} className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-amber-700 cursor-pointer">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }
  return null;
};
