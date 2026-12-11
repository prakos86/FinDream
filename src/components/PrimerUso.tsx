import React, { useEffect, useRef, useState } from 'react';
import { InputMiles } from './InputMiles';
import { textosPrimerUso, movimientoPrimerUso, ejemploMonto, accionBotonSueno, type PasoPrimerUso } from '../primerUso';
import { mesesParaMeta, textoDuracion } from '../suenos';
import { formatearDinero } from '../formatoMoneda';
import { traducirCategoria } from '../etiquetas';
import { hoyLocal } from '../fechas';
import type { Transaccion, TipoMovimiento } from '../types';

interface Props {
  idioma: 'ES' | 'EN';
  pais: 'CO' | 'CL';
  /** Snapshot del país activo ya cargado (al cambiar de país se recarga; no guardamos antes). */
  datosCargados: boolean;
  categorias: { nombre: string }[];
  onElegirPais: (p: 'CO' | 'CL') => void;
  onCrearSueno: (nombre: string, meta: number, mensual: number) => void;
  onCrearMovimiento: (tx: Transaccion) => void;
  /** Termina (o se salta) el primer uso; `irARuta` lleva a Mi Ruta. */
  onTerminar: (irARuta: boolean) => void;
}

const TOTAL_PASOS = 3;
const CATEGORIAS_RAPIDAS = ['Alimentación', 'Transporte', 'Vivienda', 'Compras', 'Salud', 'Otros'];

/** Asistente de primer uso: país → sueño → movimiento → Mi Ruta (UX 1, A3). */
export const PrimerUso: React.FC<Props> = ({ idioma, pais, datosCargados, categorias, onElegirPais, onCrearSueno, onCrearMovimiento, onTerminar }) => {
  const tx = textosPrimerUso(idioma);
  const [paso, setPaso] = useState<PasoPrimerUso>('pais');
  const [nombre, setNombre] = useState('');
  const [meta, setMeta] = useState<number>(0);
  const [mensual, setMensual] = useState<number>(0);
  const [tipo, setTipo] = useState<TipoMovimiento>('Gasto');
  const [monto, setMonto] = useState<number>(0);
  const [categoria, setCategoria] = useState('Alimentación');
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState<string | null>(null);
  // El sueño del paso 2 ya se guardó: al volver desde el paso 3 se muestra como guardado y no se duplica
  const [suenoGuardado, setSuenoGuardado] = useState(false);
  const tituloRef = useRef<HTMLHeadingElement | null>(null);

  // Esc salta el tutorial; en «¡Listo!» lo termina (ronda UX 1, F4)
  useEffect(() => {
    const alTeclado = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onTerminar(paso === 'listo');
    };
    window.addEventListener('keydown', alTeclado);
    return () => window.removeEventListener('keydown', alTeclado);
  }, [paso, onTerminar]);

  // Al cambiar de paso, el foco va al título (lectores de pantalla y teclado).
  useEffect(() => { tituloRef.current?.focus(); setError(null); }, [paso]);

  const disponibles = new Set(categorias.map(c => c.nombre));
  const chips = CATEGORIAS_RAPIDAS.filter(c => disponibles.size === 0 || disponibles.has(c));
  const numPaso = paso === 'pais' ? 1 : paso === 'sueno' ? 2 : 3;
  const meses = mesesParaMeta(meta, mensual);

  const guardarSueno = () => {
    if (accionBotonSueno(suenoGuardado) === 'continuar') { setPaso('movimiento'); return; }
    if (!nombre.trim() || !(meta > 0) || !(mensual > 0)) { setError(tx.suenoFalta); return; }
    onCrearSueno(nombre.trim(), meta, mensual);
    setSuenoGuardado(true);
    setPaso('movimiento');
  };
  const guardarMovimiento = () => {
    if (!(monto > 0)) { setError(tx.movFalta); return; }
    onCrearMovimiento(movimientoPrimerUso({ tipo, monto, categoria, descripcion, fecha: hoyLocal() }, pais));
    setPaso('listo');
  };

  const btnPrincipal = 'w-full min-h-[48px] bg-[#00796B] hover:bg-[#00695C] disabled:opacity-60 text-white py-3 rounded-2xl font-black text-sm';
  const btnSecundario = 'w-full min-h-[44px] text-sm text-slate-600 font-bold underline-offset-2 hover:underline';
  const etiqueta = 'block text-xs font-black text-slate-700 mb-1';
  const campo = 'w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={tx.dialogo}>
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-left">
        {paso !== 'listo' && (
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-black text-[#00695C]" aria-live="polite">{tx.progreso(numPaso, TOTAL_PASOS)}</span>
            <div className="flex gap-1.5" aria-hidden="true">
              {[1, 2, 3].map(n => (
                <span key={n} className={`h-2 rounded-full ${n === numPaso ? 'w-6 bg-[#00796B]' : n < numPaso ? 'w-2 bg-teal-300' : 'w-2 bg-slate-200'}`} />
              ))}
            </div>
          </div>
        )}

        {paso === 'pais' && (
          <section>
            <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-black text-slate-900 leading-tight outline-none">{tx.paisTitulo}</h2>
            <p className="text-sm text-slate-600 mt-1 mb-4">{tx.paisTexto}</p>
            <div className="flex flex-col gap-3" role="radiogroup" aria-label={tx.paisTitulo}>
              {(['CO', 'CL'] as const).map(p => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={pais === p}
                  onClick={() => onElegirPais(p)}
                  className={`w-full min-h-[56px] rounded-2xl flex items-center gap-4 px-5 border-2 text-left transition ${pais === p ? 'border-[#00796B] bg-teal-50' : 'border-slate-200 bg-white hover:border-teal-300'}`}
                >
                  <span className="text-3xl leading-none" aria-hidden="true">{p === 'CO' ? '🇨🇴' : '🇨🇱'}</span>
                  <span className="text-base font-black text-slate-900">{p === 'CO' ? tx.paisCO : tx.paisCL}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 flex flex-col gap-1">
              <button type="button" className={btnPrincipal} onClick={() => setPaso('sueno')}>{tx.continuar}</button>
              <button type="button" className={btnSecundario} onClick={() => onTerminar(false)}>{tx.saltar}</button>
            </div>
          </section>
        )}

        {paso === 'sueno' && (
          <section>
            <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-black text-slate-900 leading-tight outline-none">{tx.suenoTitulo}</h2>
            <p className="text-sm text-slate-600 mt-1 mb-4">{tx.suenoTexto}</p>
            <div className="space-y-3">
              <div>
                <label htmlFor="pu-sueno-nombre" className={etiqueta}>{tx.suenoNombre}</label>
                <input id="pu-sueno-nombre" className={campo} disabled={suenoGuardado} value={nombre} maxLength={60} placeholder={pais === 'CL' ? tx.suenoNombreEjCL : tx.suenoNombreEj} onChange={e => setNombre(e.target.value)} />
              </div>
              <div>
                <label htmlFor="pu-sueno-meta" className={etiqueta}>{tx.suenoMeta}</label>
                <InputMiles id="pu-sueno-meta" className={campo} disabled={suenoGuardado} valor={meta || null} onValor={setMeta} placeholder={ejemploMonto(pais === 'CL' ? 2000000 : 3000000, idioma)} />
              </div>
              <div>
                <label htmlFor="pu-sueno-mensual" className={etiqueta}>{tx.suenoMensual}</label>
                <InputMiles id="pu-sueno-mensual" className={campo} disabled={suenoGuardado} valor={mensual || null} onValor={setMensual} placeholder={ejemploMonto(pais === 'CL' ? 150000 : 300000, idioma)} />
              </div>
              {meta > 0 && mensual > 0 && meses !== null && (
                <p className="text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3" aria-live="polite">
                  ✅ {tx.suenoPlan(formatearDinero(mensual), textoDuracion(meses, idioma))}
                </p>
              )}
              {suenoGuardado && (
                <p className="text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3" role="status">
                  ✅ {tx.suenoGuardado}
                </p>
              )}
              {error && <p role="alert" className="text-sm font-bold text-rose-700">{error}</p>}
            </div>
            <div className="mt-5 flex flex-col gap-1">
              <button type="button" className={btnPrincipal} disabled={!datosCargados && !suenoGuardado} onClick={guardarSueno}>
                {suenoGuardado ? tx.continuar : (datosCargados ? tx.suenoGuardar : tx.cargando)}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={btnSecundario} onClick={() => setPaso('pais')}>← {tx.volver}</button>
                <button type="button" className={btnSecundario} onClick={() => setPaso('movimiento')}>{tx.saltarPaso}</button>
              </div>
            </div>
          </section>
        )}

        {paso === 'movimiento' && (
          <section>
            <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-black text-slate-900 leading-tight outline-none">{tx.movTitulo}</h2>
            <p className="text-sm text-slate-600 mt-1 mb-4">{tx.movTexto}</p>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl" role="radiogroup" aria-label={tx.tipo}>
                {(['Gasto', 'Ingreso'] as const).map(t => (
                  <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
                    className={`min-h-[40px] rounded-lg text-sm font-black ${tipo === t ? (t === 'Gasto' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white') : 'text-slate-600'}`}>
                    {t === 'Gasto' ? tx.gasto : tx.ingreso}
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="pu-mov-monto" className={etiqueta}>{tx.monto}</label>
                <InputMiles id="pu-mov-monto" className={`${campo} text-2xl`} valor={monto || null} onValor={setMonto} placeholder={ejemploMonto(pais === 'CL' ? 8500 : 25000, idioma)} />
              </div>
              {tipo === 'Gasto' && (
                <fieldset>
                  <legend className={etiqueta}>{tx.categoria}</legend>
                  <div className="flex flex-wrap gap-2">
                    {chips.map(c => (
                      <button key={c} type="button" aria-pressed={categoria === c} onClick={() => setCategoria(c)}
                        className={`min-h-[36px] px-3 rounded-full text-xs font-bold border ${categoria === c ? 'bg-[#00796B] text-white border-[#00796B]' : 'bg-white text-slate-700 border-slate-300'}`}>
                        {traducirCategoria(c, idioma)}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              <div>
                <label htmlFor="pu-mov-desc" className={etiqueta}>{tx.descripcion}</label>
                <input id="pu-mov-desc" className={campo} value={descripcion} maxLength={80} placeholder={tx.descripcionEj} onChange={e => setDescripcion(e.target.value)} />
              </div>
              {error && <p role="alert" className="text-sm font-bold text-rose-700">{error}</p>}
            </div>
            <div className="mt-5 flex flex-col gap-1">
              <button type="button" className={btnPrincipal} disabled={!datosCargados} onClick={guardarMovimiento}>{datosCargados ? tx.movGuardar : tx.cargando}</button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={btnSecundario} onClick={() => setPaso('sueno')}>← {tx.volver}</button>
                <button type="button" className={btnSecundario} onClick={() => setPaso('listo')}>{tx.saltarPaso}</button>
              </div>
            </div>
          </section>
        )}

        {paso === 'listo' && (
          <section className="text-center">
            <div className="text-5xl mb-3" aria-hidden="true">🧭</div>
            <h2 ref={tituloRef} tabIndex={-1} className="text-xl font-black text-slate-900 leading-tight outline-none">{tx.listoTitulo}</h2>
            <p className="text-sm text-slate-600 mt-2 mb-5">{tx.listoTexto}</p>
            <button type="button" className={btnPrincipal} onClick={() => onTerminar(true)}>{tx.irRuta}</button>
          </section>
        )}
      </div>
    </div>
  );
};
