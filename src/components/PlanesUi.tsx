import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CalendarClock, CheckCircle2, Gift, Sparkles, X } from 'lucide-react';
import { formatearPrecio, ofertasDePais, type EstadoPlan, type PaisPlan } from '../planes';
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

interface TarjetaCodigoProps {
  idioma: Idioma;
  onCanjear: (codigo: string) => Promise<ResultadoCanjeCliente>;
}

/** Planes apagados: solo el campo «¿Tienes un código?» en Mi Cuenta (sin estado de plan, precios ni «Ver planes»). */
export const TarjetaCodigo: React.FC<TarjetaCodigoProps> = ({ idioma, onCanjear }) => {
  const t = textosPlanes(idioma);
  return (
    <section id="codigo-card" aria-label={t.tienesCodigo} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm text-left">
      <CodigoCanje idioma={idioma} idBase="cuenta" codigoCanjeado={null} onCanjear={onCanjear} planesApagados />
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

const FOCALIZABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Pantalla de planes: precios de lista por país, equivalente por mes y ahorro. Todavía no hay pagos. */
export const PlanesPantalla: React.FC<PlanesPantallaProps> = ({ abierto, onCerrar, pais, idioma, estado, provisional, codigoCanjeado, onCanjear }) => {
  const t = textosPlanes(idioma);
  const dialogo = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;

  useEffect(() => {
    if (!abierto) return;
    // B6: el foco entra al diálogo al abrir, queda dentro mientras está abierto y vuelve a quien lo abrió al cerrar.
    const anterior = document.activeElement as HTMLElement | null;
    titulo.current?.focus();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { cerrarRef.current(); return; }
      if (e.key !== 'Tab' || !dialogo.current) return;
      const lista = (Array.from(dialogo.current.querySelectorAll(FOCALIZABLES)) as HTMLElement[]).filter(el => el.offsetParent !== null || el === titulo.current);
      if (lista.length === 0) { e.preventDefault(); return; }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const activo = document.activeElement as HTMLElement | null;
      if (!activo || !dialogo.current.contains(activo) || activo === titulo.current) {
        e.preventDefault();
        (e.shiftKey ? ultimo : primero).focus();
      } else if (e.shiftKey && activo === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => {
      window.removeEventListener('keydown', alTeclear);
      if (anterior && typeof anterior.focus === 'function' && document.contains(anterior)) anterior.focus();
    };
  }, [abierto]);
  if (!abierto) return null;

  const ofertas = ofertasDePais(pais);
  const moneda = ofertas[0].moneda;

  return enPortal(
    <div ref={dialogo} className="fixed inset-0 z-[195] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="planes-titulo" id="planes-pantalla">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[3px]" onClick={onCerrar} aria-hidden="true" />
      <div className="relative w-full sm:max-w-md bg-[#f4f5f9] rounded-t-[30px] sm:rounded-[30px] max-h-[94%] overflow-y-auto no-scrollbar shadow-2xl border-t border-slate-100 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-3 text-left">
        <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto flex-shrink-0" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 ref={titulo} tabIndex={-1} id="planes-titulo" className="text-[19px] font-black text-slate-900 tracking-tight leading-tight outline-none">{t.tituloPlanes}</h3>
            <p className="text-xs font-medium text-slate-600 mt-1">{t.subtituloPlanes}</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label={t.cerrar} className="w-11 h-11 -mr-1 -mt-1 flex-shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200/60 cursor-pointer">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <p role="status" id="planes-aviso-pagos" className="flex items-start gap-2 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
          <Sparkles className="w-4 h-4 flex-shrink-0 mt-px" aria-hidden="true" />
          <span className="min-w-0 break-words">{t.avisoPagos}</span>
        </p>

        <div className="space-y-2.5">
          {[...ofertas].sort((x, y) => (y.plan === 'anual' ? 1 : 0) - (x.plan === 'anual' ? 1 : 0)).map(o => {
            const precio = formatearPrecio(o.moneda, o.precio);
            const anual = o.plan === 'anual';
            return (
              <div key={o.plan} data-plan={o.plan} className={`relative bg-white rounded-2xl border px-4 py-3 shadow-sm space-y-1.5 ${anual ? 'border-teal-400 ring-2 ring-teal-200 mt-2' : 'border-slate-200'}`}>
                {anual && (
                  <span className="absolute -top-2.5 left-4 px-2 py-0.5 rounded-full bg-teal-700 text-white text-[10px] font-black uppercase tracking-wide">{t.recomendado}</span>
                )}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900">{t.nombresPlan[o.plan]}</p>
                    <p className="text-[11px] font-medium text-slate-500">{t.meses(o.meses)}</p>
                  </div>
                  {o.ahorroPct > 0 && (
                    <span className="flex-shrink-0 px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black whitespace-nowrap">{t.ahorras(o.ahorroPct)}</span>
                  )}
                </div>
                {o.meses === 1 ? (
                  <p className="text-[26px] leading-none font-black text-slate-900 tracking-tight">
                    {precio} <span className="text-sm font-bold text-slate-600 tracking-normal">{t.periodo('mensual', precio)}</span>
                  </p>
                ) : (
                  <>
                    <p className="text-lg leading-tight font-black text-slate-900 tracking-tight">{t.periodo(o.plan, precio)}</p>
                    <p className="text-xs font-bold text-slate-600">{t.alMes(formatearPrecio(o.moneda, o.porMes))}</p>
                  </>
                )}
                {o.ahorroMonto > 0 && (
                  <p className="text-[11px] font-bold text-teal-700">{t.ahorroMonto(formatearPrecio(o.moneda, o.ahorroMonto))}</p>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-[11px] font-medium text-slate-500">{t.precioPais(moneda)}</p>

        <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-sm">
          <ResumenPlan idioma={idioma} estado={estado} provisional={provisional} />
        </div>

        <div id="planes-incluye" className="bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-sm space-y-1">
          <p className="flex items-start gap-2 text-xs font-bold text-slate-800">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-px text-teal-600" aria-hidden="true" />
            <span className="min-w-0">{t.incluyeTodo}</span>
          </p>
          <p className="text-[11px] font-medium text-slate-600 pl-6">{t.pruebaSinCosto}</p>
          <p className="text-[11px] font-medium text-slate-600 pl-6">{t.despuesPrueba(estado.soloLecturaActivo)}</p>
          <p className="flex items-start gap-1.5 text-[11px] font-bold text-teal-800 pl-6">
            <Gift className="w-3.5 h-3.5 flex-shrink-0 mt-px" aria-hidden="true" />
            <span className="min-w-0">{t.codigoSuma}</span>
          </p>
        </div>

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
        <button type="button" onClick={onVerPlanes} className="flex-shrink-0 min-h-[44px] px-3 rounded-xl bg-rose-600 text-white text-[11px] font-black uppercase tracking-wide cursor-pointer">
          {t.verPlanes}
        </button>
      </div>
    );
  }
  if (estado.conPlan && estado.porVencer && !oculto) {
    return (
      <div role="status" id="banner-prueba-por-vencer" className="flex-shrink-0 flex items-center gap-2.5 px-4 py-2 bg-amber-50 border-b border-amber-200">
        <CalendarClock className="w-4 h-4 text-amber-700 flex-shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-xs font-black text-amber-900 leading-tight">{t.bannerPorVencer(estado.plan, estado.diasRestantes ?? 0, estado.soloLecturaActivo)}</p>
        <button type="button" onClick={onVerPlanes} className="flex-shrink-0 min-h-[44px] px-3 rounded-xl bg-amber-600 text-white text-[11px] font-black uppercase tracking-wide cursor-pointer">
          {t.verPlanes}
        </button>
        <button type="button" onClick={() => setOculto(true)} aria-label={t.ocultarAviso} className="flex-shrink-0 w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-amber-700 cursor-pointer">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }
  return null;
};
