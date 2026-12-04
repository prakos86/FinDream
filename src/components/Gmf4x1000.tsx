import React, { useState } from 'react';
import { Calculator, ChevronDown, Info } from 'lucide-react';
import { Transaccion } from '../types';
import {
  GMF_TASA,
  GMF_TOPE_EXENTO_UVT,
  UVT_ANIO,
  UVT_COP,
  calcularGMF,
  calcularGMFConCuentaExenta,
  estimarGMFDeMovimientos,
  aplicarEntradaCalculadoraCOP,
  gmfTopeExentoCOP,
} from '../impuestos';

interface Gmf4x1000Props {
  /** Movimientos del período activo (ya filtrados por país y período). */
  transaccionesPeriodo: Transaccion[];
  periodoLabel: string;
  hideBalances: boolean;
  /** Idioma de la interfaz (QA M13). */
  idioma?: 'ES' | 'EN';
}

const cop = (n: number) =>
  n.toLocaleString('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** Indicador y calculadora del 4x1000 (GMF). Solo se muestra para Colombia. */
export const Gmf4x1000: React.FC<Gmf4x1000Props> = ({ transaccionesPeriodo, periodoLabel, hideBalances, idioma = 'ES' }) => {
  const es = idioma !== 'EN';
  const [abierto, setAbierto] = useState(false);
  const [montoTexto, setMontoTexto] = useState('');
  const [monto, setMonto] = useState(0);
  const [cuentaExenta, setCuentaExenta] = useState(false);

  const { base, gmf } = estimarGMFDeMovimientos(transaccionesPeriodo);
  const gmfCalculadora = calcularGMF(monto);
  const gmfPeriodoExenta = calcularGMFConCuentaExenta(base);
  const topeExento = gmfTopeExentoCOP();
  const mostrar = (v: string) => (hideBalances ? '******' : v);

  return (
    <div id="gmf-4x1000" className="bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-gray-100">
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        className="w-full flex items-center justify-between p-4 cursor-pointer text-left"
      >
        <span className="flex items-center gap-2 text-xs font-black text-slate-800">
          <Calculator className="w-4 h-4 text-amber-600" />
          4x1000 (GMF) · {(GMF_TASA * 100).toFixed(1).replace('.', ',')}%
        </span>
        <span className="flex items-center gap-2">
          <span className="text-[11px] font-black text-amber-700">{mostrar(cop(cuentaExenta ? gmfPeriodoExenta : gmf))}</span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {abierto && (
        <div className="px-4 pb-4 space-y-4 border-t border-slate-100 pt-3">
          {/* Indicador del período */}
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 space-y-1">
            <p className="text-[10px] font-black uppercase tracking-wide text-amber-800">
              {es ? 'GMF estimado' : 'Estimated GMF'} · {periodoLabel}
            </p>
            <p className="text-lg font-black text-slate-900">{mostrar(cop(cuentaExenta ? gmfPeriodoExenta : gmf))}</p>
            <p className="text-[10px] text-slate-600 font-medium leading-snug">
              {es
                ? <>Sobre {mostrar(cop(base))} pagados con débito, transferencia, PSE, Nequi o Daviplata. No incluye retiros en efectivo ni tarjeta de crédito, porque la app no sabe de qué cuenta salieron.</>
                : <>On {mostrar(cop(base))} paid by debit, transfer, PSE, Nequi or Daviplata. Cash withdrawals and credit cards are not included, because the app doesn't know which account they came from.</>}
            </p>
            <label className="flex items-center gap-2 text-[10.5px] font-bold text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={cuentaExenta}
                onChange={e => setCuentaExenta(e.target.checked)}
                className="accent-amber-600"
              />
              {es ? 'Tengo una cuenta marcada como exenta' : 'I have an account marked as exempt'}
            </label>
          </div>

          {/* Calculadora */}
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-wide text-slate-500 block">
              {es ? 'Calculadora: monto del retiro o transferencia' : 'Calculator: withdrawal or transfer amount'}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-black text-sm">$</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={montoTexto}
                autoComplete="off"
                onChange={e => {
                  const r = aplicarEntradaCalculadoraCOP(e.target.value, montoTexto);
                  setMonto(r.monto);
                  setMontoTexto(r.texto);
                }}
                className="w-full pl-8 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-amber-500 rounded-xl outline-none font-extrabold text-slate-800 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-50 rounded-xl p-2.5">
                <p className="text-[9px] font-black uppercase text-slate-400">{es ? 'Impuesto 4x1000' : '4x1000 tax'}</p>
                <p className="text-sm font-black text-amber-700">{cop(gmfCalculadora)}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-2.5">
                <p className="text-[9px] font-black uppercase text-slate-400">{es ? 'Total que se debita' : 'Total debited'}</p>
                <p className="text-sm font-black text-slate-900">{cop(monto + gmfCalculadora)}</p>
              </div>
            </div>
          </div>

          {/* Nota de exención */}
          <div className="flex gap-2 text-[10px] text-slate-500 leading-snug">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
            <p>
              {es
                ? <>Una cuenta de ahorros marcada como exenta no paga 4x1000 hasta {GMF_TOPE_EXENTO_UVT} UVT al mes (≈ {cop(topeExento)} con la UVT {UVT_ANIO} de {cop(UVT_COP)}). Aplica a una sola cuenta por titular y debes pedirle al banco que la marque. Valor de la UVT según la DIAN (Resolución 000238 de 2025).</>
                : <>A savings account marked as exempt pays no 4x1000 up to {GMF_TOPE_EXENTO_UVT} UVT per month (≈ {cop(topeExento)} with the {UVT_ANIO} UVT of {cop(UVT_COP)}). It applies to one account per holder, and you must ask your bank to mark it. UVT value per DIAN (Resolution 000238 of 2025).</>}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
