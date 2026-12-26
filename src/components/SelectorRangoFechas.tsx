import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { hoyLocal } from '../fechas';
import {
  alElegirDia,
  aniosSelector,
  celdasCalendario,
  esExtremoRango,
  fechaEnRango,
  formatearRangoVisible,
  mesDeFecha,
  moverMes,
  nombreMesAnio,
  nombresDiasSemana,
  nombresMeses,
  primerDiaSemana,
  sumarDiasISO,
  textosSelectorRango,
  type EstadoSeleccionRango,
  type IdiomaApp,
} from '../rangoFechas';

type Props = {
  inicio: string;
  fin: string;
  idioma: IdiomaApp;
  onCambio: (inicio: string, fin: string) => void;
  onTap?: () => void;
};

const estadoDesdeProps = (inicio: string, fin: string): EstadoSeleccionRango => ({
  inicio,
  fin,
  esperandoFin: false,
});

export const SelectorRangoFechas: React.FC<Props> = ({ inicio, fin, idioma, onCambio, onTap }) => {
  const t = textosSelectorRango(idioma);
  const idBase = useId();
  const raizRef = useRef<HTMLDivElement>(null);
  const dialogoRef = useRef<HTMLDivElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [borrador, setBorrador] = useState<EstadoSeleccionRango>(() => estadoDesdeProps(inicio, fin));
  const [vista, setVista] = useState(() => mesDeFecha(inicio || hoyLocal()));
  const [focoDia, setFocoDia] = useState(inicio || hoyLocal());
  const [hoverDia, setHoverDia] = useState<string | null>(null);
  const snapshotRef = useRef({ inicio, fin });

  const primerDia = primerDiaSemana(idioma);
  const diasSemana = useMemo(() => nombresDiasSemana(idioma), [idioma]);
  const meses = useMemo(() => nombresMeses(idioma), [idioma]);
  const anios = useMemo(() => aniosSelector(hoyLocal(), inicio, fin), [inicio, fin]);
  const celdas = useMemo(
    () => celdasCalendario(vista.anio, vista.mes, primerDia),
    [vista.anio, vista.mes, primerDia],
  );

  const rangoPreview = useMemo(() => {
    if (borrador.esperandoFin && borrador.inicio && hoverDia) {
      const a = borrador.inicio <= hoverDia ? borrador.inicio : hoverDia;
      const b = borrador.inicio <= hoverDia ? hoverDia : borrador.inicio;
      return { inicio: a, fin: b };
    }
    return { inicio: borrador.inicio, fin: borrador.fin };
  }, [borrador, hoverDia]);

  const cerrar = useCallback((restaurar: boolean) => {
    if (restaurar) {
      const snap = snapshotRef.current;
      setBorrador(estadoDesdeProps(snap.inicio, snap.fin));
      onCambio(snap.inicio, snap.fin);
    }
    setAbierto(false);
    setHoverDia(null);
    botonRef.current?.focus();
  }, [onCambio]);

  const abrir = () => {
    onTap?.();
    snapshotRef.current = { inicio, fin };
    setBorrador(estadoDesdeProps(inicio, fin));
    const ancla = inicio || hoyLocal();
    setVista(mesDeFecha(ancla));
    setFocoDia(ancla);
    setAbierto(true);
  };

  useEffect(() => {
    if (!abierto) return;
    const onDoc = (e: MouseEvent) => {
      if (!raizRef.current?.contains(e.target as Node)) cerrar(borrador.esperandoFin);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar(borrador.esperandoFin);
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [abierto, borrador.esperandoFin, cerrar]);

  useEffect(() => {
    if (!abierto) return;
    const id = window.requestAnimationFrame(() => {
      const btn = dialogoRef.current?.querySelector<HTMLButtonElement>(`[data-dia="${focoDia}"]`);
      (btn ?? dialogoRef.current)?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [abierto, focoDia, vista.anio, vista.mes]);

  const elegir = (dia: string) => {
    onTap?.();
    const siguiente = alElegirDia(borrador, dia);
    setBorrador(siguiente);
    setFocoDia(dia);
    if (siguiente.esperandoFin) return;
    onCambio(siguiente.inicio, siguiente.fin);
    snapshotRef.current = { inicio: siguiente.inicio, fin: siguiente.fin };
    setAbierto(false);
    setHoverDia(null);
    botonRef.current?.focus();
  };

  const irMes = (delta: number) => {
    setVista((v) => moverMes(v.anio, v.mes, delta));
  };

  const onTeclaDia = (e: React.KeyboardEvent, dia: string) => {
    const mapa: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (e.key in mapa) {
      e.preventDefault();
      const siguiente = sumarDiasISO(dia, mapa[e.key]);
      setFocoDia(siguiente);
      const m = mesDeFecha(siguiente);
      if (m.anio !== vista.anio || m.mes !== vista.mes) setVista(m);
      return;
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const d = new Date(dia + 'T12:00:00');
      const dow = d.getDay();
      const offset = primerDia === 1 ? (dow + 6) % 7 : dow;
      const dest = e.key === 'Home' ? sumarDiasISO(dia, -offset) : sumarDiasISO(dia, 6 - offset);
      setFocoDia(dest);
      return;
    }
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const delta = e.key === 'PageUp' ? -1 : 1;
      const m = moverMes(vista.anio, vista.mes, delta);
      setVista(m);
      const ultimo = new Date(m.anio, m.mes + 1, 0).getDate();
      const diaNum = Math.min(Number(dia.slice(8)), ultimo);
      setFocoDia(`${m.anio}-${String(m.mes + 1).padStart(2, '0')}-${String(diaNum).padStart(2, '0')}`);
    }
  };

  const textoCuadro = formatearRangoVisible(
    abierto ? borrador.inicio : inicio,
    abierto ? borrador.fin : fin,
    idioma,
  );
  const hoy = hoyLocal();

  return (
    <div ref={raizRef} id="selector-rango-fechas" className="relative mt-2 px-1">
      <label htmlFor={`${idBase}-boton`} className="block text-[9px] font-black uppercase text-slate-500 mb-1">
        {t.etiqueta}
      </label>
      <button
        ref={botonRef}
        id={`${idBase}-boton`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={`${idBase}-dialogo`}
        aria-label={t.abrir}
        onClick={() => (abierto ? cerrar(borrador.esperandoFin) : abrir())}
        className="w-full min-h-[44px] flex items-center gap-2 text-left text-xs font-semibold border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-700 hover:border-indigo-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 cursor-pointer"
      >
        <Calendar className="w-4 h-4 shrink-0 text-indigo-700" aria-hidden="true" />
        <span className={`flex-1 truncate ${(abierto ? borrador.inicio || borrador.fin : inicio || fin) ? 'text-slate-800' : 'text-slate-500'}`}>{textoCuadro}</span>
      </button>

      {abierto && (
        <div
          ref={dialogoRef}
          id={`${idBase}-dialogo`}
          role="dialog"
          aria-modal="true"
          aria-label={t.dialogo}
          tabIndex={-1}
          className="mt-2 w-full max-w-full lg:max-w-[360px] bg-white border border-slate-200 rounded-2xl shadow-lg p-3 z-20 outline-none"
        >
          <div className="flex items-center justify-between gap-1 mb-2">
            <button
              type="button"
              aria-label={t.mesAnterior}
              onClick={() => irMes(-1)}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex-1 min-w-0 flex items-center justify-center gap-1">
              <label className="sr-only" htmlFor={`${idBase}-mes`}>{t.mes}</label>
              <select
                id={`${idBase}-mes`}
                aria-label={t.mes}
                value={vista.mes}
                onChange={(e) => setVista((v) => ({ ...v, mes: Number(e.target.value) }))}
                className="max-w-[58%] text-[11px] font-black text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5 capitalize cursor-pointer"
              >
                {meses.map((nombre, i) => (
                  <option key={nombre} value={i}>{nombre}</option>
                ))}
              </select>
              <label className="sr-only" htmlFor={`${idBase}-anio`}>{t.anio}</label>
              <select
                id={`${idBase}-anio`}
                aria-label={t.anio}
                value={vista.anio}
                onChange={(e) => setVista((v) => ({ ...v, anio: Number(e.target.value) }))}
                className="text-[11px] font-black text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5 cursor-pointer"
              >
                {anios.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              aria-label={t.mesSiguiente}
              onClick={() => irMes(1)}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <p className="sr-only">{nombreMesAnio(vista.anio, vista.mes, idioma)}</p>
          <p className="text-[10px] font-bold text-indigo-700 text-center mb-2">
            {borrador.esperandoFin ? t.ayudaFin : t.ayudaInicio}
          </p>

          <div role="grid" aria-label={t.dialogo} className="grid grid-cols-7 gap-0.5">
            {diasSemana.map((d) => (
              <div key={d} role="columnheader" className="text-center text-[9px] font-black uppercase text-slate-500 py-1">
                {d}
              </div>
            ))}
            {celdas.map((dia, i) => {
              if (!dia) return <div key={`vacio-${i}`} className="min-h-[40px]" />;
              const enRango = fechaEnRango(dia, rangoPreview.inicio, rangoPreview.fin);
              const extremo = esExtremoRango(dia, rangoPreview.inicio, rangoPreview.fin)
                || (borrador.esperandoFin && dia === borrador.inicio);
              const esHoy = dia === hoy;
              return (
                <button
                  key={dia}
                  type="button"
                  role="gridcell"
                  data-dia={dia}
                  tabIndex={dia === focoDia ? 0 : -1}
                  aria-label={t.dia(dia)}
                  aria-selected={enRango}
                  aria-current={esHoy ? 'date' : undefined}
                  onClick={() => elegir(dia)}
                  onMouseEnter={() => setHoverDia(dia)}
                  onMouseLeave={() => setHoverDia(null)}
                  onKeyDown={(e) => onTeclaDia(e, dia)}
                  className={`min-h-[40px] w-full rounded-lg text-[11px] font-bold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    extremo
                      ? 'bg-[#312E81] text-white'
                      : enRango
                        ? 'bg-indigo-100 text-indigo-900'
                        : 'text-slate-700 hover:bg-slate-100'
                  } ${esHoy && !extremo ? 'ring-1 ring-indigo-300' : ''}`}
                >
                  {Number(dia.slice(8))}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => cerrar(borrador.esperandoFin)}
            className="mt-2 w-full min-h-[40px] text-[11px] font-black text-slate-600 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            {t.cerrar}
          </button>
        </div>
      )}
    </div>
  );
};
