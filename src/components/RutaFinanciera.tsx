import React from 'react';
import type { Transaccion, Sueno, GastoRecurrente, UserProfile } from '../types';
import { tipoRecurrente } from '../recurrentes';

interface RutaFinancieraProps {
  selectedLanguage: 'ES' | 'EN';
  userProfile: UserProfile;
  transaccionesPais: Transaccion[];
  suenosPais: Sueno[];
  recurrentesPais: GastoRecurrente[];
  handleTap: () => void;
  setActiveTab: (tab: 'finance' | 'cloud' | 'productos' | 'portafolios' | 'insights' | 'suscripciones' | 'recurrentes' | 'ruta') => void;
  setActiveBalanceSubTab: (tab: 'movimientos' | 'recurrentes' | 'cuotas') => void;
}

export default function RutaFinanciera({
  selectedLanguage,
  userProfile,
  transaccionesPais,
  suenosPais,
  recurrentesPais,
  handleTap,
  setActiveTab,
  setActiveBalanceSubTab,
}: RutaFinancieraProps) {
  return (
      <div className="flex flex-col gap-4 px-4 pb-32 pt-4 animate-fade-in">
        {/* Header */}
        <div className="text-center mb-2">
          <h1 className="text-xl font-black text-slate-900">
            {selectedLanguage === 'ES' ? 'Tu Ruta Financiera' : 'Your Financial Path'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedLanguage === 'ES'
              ? 'Un camino claro hacia tu libertad financiera'
              : 'A clear path to your financial freedom'}
          </p>
        </div>

        {/* Etapa 1 — Conocete */}
        {(() => {
          const tieneGastos = transaccionesPais.length > 0;
          const progreso = tieneGastos ? Math.min(100, Math.round((transaccionesPais.length / 20) * 100)) : 0;
          return (
            <div
              className={`rounded-2xl p-4 border-2 cursor-pointer transition-all duration-200 ${tieneGastos ? 'border-teal-400 bg-teal-50 shadow-sm' : 'border-slate-200 bg-white'}`}
              onClick={() => { handleTap(); setActiveTab('finance'); }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${tieneGastos ? 'bg-teal-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  🔍
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black text-slate-900">
                      {selectedLanguage === 'ES' ? '1. Conócete' : '1. Know Yourself'}
                    </p>
                    {tieneGastos && <span className="text-[9px] font-black text-teal-600 bg-teal-100 px-2 py-0.5 rounded-full">OK</span>}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedLanguage === 'ES' ? 'Registra y entiende tus gastos' : 'Track and understand your spending'}
                  </p>
                </div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-teal-500 rounded-full transition-all" style={{ width: progreso + '%' }} />
              </div>
              <div className="flex justify-between mt-1">
                <p className="text-[9px] text-slate-500">{transaccionesPais.length} {selectedLanguage === 'ES' ? (transaccionesPais.length === 1 ? 'movimiento registrado' : 'movimientos registrados') : (transaccionesPais.length === 1 ? 'transaction recorded' : 'transactions recorded')}</p>
                <p className="text-[9px] font-bold text-teal-600">{progreso}%</p>
              </div>
            </div>
          );
        })()}

        {/* Etapa 2 — Organizate */}
        {(() => {
          const tieneRecurrentes = recurrentesPais.length > 0;
          const progreso = tieneRecurrentes ? Math.min(100, Math.round((recurrentesPais.length / 5) * 100)) : 0;
          return (
            <div
              className={`rounded-2xl p-4 border-2 cursor-pointer transition-all duration-200 ${tieneRecurrentes ? 'border-indigo-400 bg-indigo-50 shadow-sm' : 'border-slate-200 bg-white'}`}
              onClick={() => { handleTap(); setActiveTab('finance'); setActiveBalanceSubTab('recurrentes'); }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${tieneRecurrentes ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  📋
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black text-slate-900">
                      {selectedLanguage === 'ES' ? '2. Organízate' : '2. Get Organized'}
                    </p>
                    {tieneRecurrentes && <span className="text-[9px] font-black text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded-full">OK</span>}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedLanguage === 'ES' ? 'Controla lo fijo: recurrentes y cuotas' : 'Control fixed costs: recurring and installments'}
                  </p>
                </div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: progreso + '%' }} />
              </div>
              <div className="flex justify-between mt-1">
                <p className="text-[9px] text-slate-500">{recurrentesPais.filter(g => tipoRecurrente(g) === 'Gasto').length} {selectedLanguage === 'ES' ? 'gastos fijos configurados' : 'fixed expenses set up'}</p>
                <p className="text-[9px] font-bold text-indigo-600">{progreso}%</p>
              </div>
            </div>
          );
        })()}

        {/* Etapa 3 — Suena */}
        {(() => {
          const tieneSuenos = suenosPais.length > 0;
          const progreso = tieneSuenos ? Math.min(100, Math.round((suenosPais.length / 3) * 100)) : 0;
          return (
            <div
              className={`rounded-2xl p-4 border-2 cursor-pointer transition-all duration-200 ${tieneSuenos ? 'border-amber-400 bg-amber-50 shadow-sm' : 'border-slate-200 bg-white'}`}
              onClick={() => { handleTap(); setActiveTab('cloud'); }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${tieneSuenos ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  💭
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black text-slate-900">
                      {selectedLanguage === 'ES' ? '3. Sueña' : '3. Dream'}
                    </p>
                    {tieneSuenos && <span className="text-[9px] font-black text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full">OK</span>}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedLanguage === 'ES' ? 'Define metas financieras concretas' : 'Set concrete financial goals'}
                  </p>
                </div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: progreso + '%' }} />
              </div>
              <div className="flex justify-between mt-1">
                <p className="text-[9px] text-slate-500">{suenosPais.length} {selectedLanguage === 'ES' ? (suenosPais.length === 1 ? 'meta creada' : 'metas creadas') : (suenosPais.length === 1 ? 'goal created' : 'goals created')}</p>
                <p className="text-[9px] font-bold text-amber-600">{progreso}%</p>
              </div>
            </div>
          );
        })()}

        {/* Etapa 4 — Avanza */}
        {(() => {
          const tieneProductos = (userProfile.productos || []).length > 0;
          const progreso = tieneProductos ? 70 : 10;
          return (
            <div
              className={`rounded-2xl p-4 border-2 cursor-pointer transition-all duration-200 ${tieneProductos ? 'border-violet-400 bg-violet-50 shadow-sm' : 'border-slate-200 bg-white'}`}
              onClick={() => { handleTap(); setActiveTab('insights'); }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${tieneProductos ? 'bg-violet-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  🚀
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black text-slate-900">
                      {selectedLanguage === 'ES' ? '4. Avanza' : '4. Advance'}
                    </p>
                    <span className="text-[9px] font-black text-violet-600 bg-violet-100 px-2 py-0.5 rounded-full">IA</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedLanguage === 'ES'
                      ? 'Recomendaciones IA y productos financieros'
                      : 'AI recommendations and financial products'}
                  </p>
                </div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-violet-500 rounded-full transition-all" style={{ width: progreso + '%' }} />
              </div>
              <div className="flex justify-between mt-1">
                <p className="text-[9px] text-slate-500">
                  {selectedLanguage === 'ES' ? 'Pregúntale algo a tu asesor IA' : 'Ask your AI advisor something'}
                </p>
                <p className="text-[9px] font-bold text-violet-600">{progreso}%</p>
              </div>
            </div>
          );
        })()}

        {/* Etapa 5 — Logra */}
        {(() => {
          const suenosCumplidos = suenosPais.filter(s =>
            s.ahorroAcumulado !== undefined && s.meta > 0 && s.ahorroAcumulado >= s.meta
          ).length;
          const progreso = suenosCumplidos > 0 ? 100 : (suenosPais.length > 0 ? 30 : 0);
          return (
            <div
              className={`rounded-2xl p-4 border-2 cursor-pointer transition-all duration-200 ${suenosCumplidos > 0 ? 'border-emerald-400 bg-emerald-50 shadow-sm' : 'border-slate-200 bg-white'}`}
              onClick={() => { handleTap(); setActiveTab('cloud'); }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${suenosCumplidos > 0 ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  🏆
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-black text-slate-900">
                      {selectedLanguage === 'ES' ? '5. Logra' : '5. Achieve'}
                    </p>
                    {suenosCumplidos > 0 && (
                      <span className="text-[9px] font-black text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">
                        {suenosCumplidos} {selectedLanguage === 'ES' ? 'logrado' : 'achieved'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedLanguage === 'ES' ? 'Celebra y define tu próximo reto' : 'Celebrate and set your next challenge'}
                  </p>
                </div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: progreso + '%' }} />
              </div>
              <div className="flex justify-between mt-1">
                <p className="text-[9px] text-slate-500">
                  {suenosCumplidos > 0
                    ? (selectedLanguage === 'ES' ? suenosCumplidos + (suenosCumplidos === 1 ? ' meta cumplida' : ' metas cumplidas') : suenosCumplidos + (suenosCumplidos === 1 ? ' goal achieved' : ' goals achieved'))
                    : (selectedLanguage === 'ES' ? 'Cumple tu primera meta para desbloquear' : 'Complete your first goal to unlock')}
                </p>
                <p className="text-[9px] font-bold text-emerald-600">{progreso}%</p>
              </div>
            </div>
          );
        })()}

        {/* Mensaje motivacional de la IA */}
        <div className="bg-gradient-to-r from-[#008B81] to-[#005f58] rounded-2xl p-4 text-white mt-2 shadow-md">
          <p className="text-[11px] font-black uppercase tracking-wide opacity-70 mb-1">
            {selectedLanguage === 'ES' ? '✦ Tu asesor IA dice' : '✦ Your AI advisor says'}
          </p>
          <p className="text-sm font-bold leading-relaxed">
            {transaccionesPais.length === 0
              ? (selectedLanguage === 'ES'
                ? 'Comienza importando tus gastos del mes. El primer paso es conocer tu situación actual.'
                : 'Start by importing your monthly expenses. The first step is knowing your current situation.')
              : suenosPais.length === 0
              ? (selectedLanguage === 'ES'
                ? 'Ya tienes ' + transaccionesPais.length + (transaccionesPais.length === 1 ? ' movimiento registrado' : ' movimientos registrados') + '. Es momento de definir hacia dónde quieres ir.'
                : 'You have ' + transaccionesPais.length + (transaccionesPais.length === 1 ? ' transaction recorded' : ' transactions recorded') + '. Time to define where you want to go.')
              : (selectedLanguage === 'ES'
              ? 'Vas por buen camino. Sigue registrando y la IA te dará recomendaciones personalizadas.'
              : 'You are on the right track. Keep recording and AI will give you personalized recommendations.')}
          </p>
          <button
            onClick={() => { handleTap(); setActiveTab('insights'); }}
            className="mt-3 bg-white/20 text-white text-[11px] font-black px-3 py-1.5 rounded-xl cursor-pointer hover:bg-white/30 transition-all duration-150"
          >
            {selectedLanguage === 'ES' ? 'Hablar con mi asesor →' : 'Talk to my advisor →'}
          </button>
        </div>
      </div>
  );
}
