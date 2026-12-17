import React from 'react';
import { Briefcase, Database, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { InputMiles } from './InputMiles';
import type { UserProfile } from '../types';

interface PortafolioPanelProps {
  selectedLanguage: 'ES' | 'EN';
  effectiveCountry: 'CO' | 'CL';
  userProfile: UserProfile;
  nuevoPortafolio: { nombre: string; valor: string; plataforma: string };
  setNuevoPortafolio: (value: { nombre: string; valor: string; plataforma: string }) => void;
  errorPortafolio: string | null;
  formatCurrency: (val: number) => string;
  handleTap: () => void;
  handleAddPortafolio: (e: React.FormEvent) => void;
  handleDeletePortafolio: (id: string) => void;
  startEditingPortafolio: (p: any) => void;
}

export default function PortafolioPanel({
  selectedLanguage,
  effectiveCountry,
  userProfile,
  nuevoPortafolio,
  setNuevoPortafolio,
  errorPortafolio,
  formatCurrency,
  handleTap,
  handleAddPortafolio,
  handleDeletePortafolio,
  startEditingPortafolio,
}: PortafolioPanelProps) {
  return (
      /* --- PORTAFOLIO TAB VIEW --- */
      <div id="portafolios-tab-content" className="flex-1 flex flex-col h-[calc(100vh-190px)] mb-6 overflow-y-auto bg-slate-50 p-4 pb-32 space-y-6 lg:h-auto lg:overflow-visible lg:pb-8">
        {/* Header Totals */}
        <div className="bg-gradient-to-br from-[#0F172A] to-[#1E293B] p-5 rounded-3xl shadow-lg border border-slate-800 text-white relative overflow-hidden shrink-0">
          <div className="absolute -top-4 -right-4 p-4 opacity-10">
            <Briefcase className="w-32 h-32" />
          </div>
          <h3 className="text-[11px] font-black uppercase tracking-widest text-[#94A3B8] mb-1 relative z-10">{selectedLanguage === 'ES' ? 'Total Activos' : 'Total Assets'}</h3>
          <p className="text-3xl font-black tracking-tight relative z-10">
            {formatCurrency((userProfile.portafolios || []).reduce((acc, p) => acc + p.valor, 0))}
          </p>
        </div>

        {/* Added Assets List */}
        <div className="space-y-4">
          <h3 className="text-xs font-black uppercase tracking-widest text-[#00897B]">{selectedLanguage === 'ES' ? 'Mis Activos' : 'My Assets'}</h3>
          {(userProfile.portafolios || []).length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 border-dashed text-center">
              <div className="text-3xl mb-2">💼</div>
              <p className="text-sm font-black text-slate-800 mb-1">
                {selectedLanguage === 'ES' ? 'Tu patrimonio en un vistazo' : 'Your wealth at a glance'}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed mb-3">
                {selectedLanguage === 'ES'
                  ? (effectiveCountry === 'CL'
                    ? 'Agrega tus inversiones, depósitos a plazo o acciones para ver cuánto vale todo lo que tienes.'
                    : 'Agrega tus inversiones, CDTs o acciones para ver cuánto vale todo lo que tienes.')
                  : (effectiveCountry === 'CL'
                    ? 'Add your investments, time deposits or stocks to see your total net worth.'
                    : 'Add your investments, CDTs (term deposits) or stocks to see your total net worth.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {(userProfile.portafolios || []).map(p => (
                <motion.div key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">{p.nombre}</h4>
                    <p className="text-[11px] uppercase font-bold text-slate-500 tracking-wider flex items-center gap-1 mt-0.5"><Database className="w-3 h-3" /> {p.plataforma}</p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <span className="text-sm font-black text-indigo-700">{formatCurrency(p.valor)}</span>
                    <div className="flex bg-slate-50 border border-slate-200 rounded-lg overflow-hidden relative z-20">
                      <button type="button" aria-label={selectedLanguage === 'ES' ? `Editar ${p.nombre}` : `Edit ${p.nombre}`} title={selectedLanguage === 'ES' ? 'Editar' : 'Edit'} onClick={() => { handleTap(); startEditingPortafolio(p); }} className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition cursor-pointer border-r border-slate-200"><MoreHorizontal className="w-4 h-4" /></button>
                      <button type="button" aria-label={selectedLanguage === 'ES' ? `Eliminar ${p.nombre}` : `Delete ${p.nombre}`} title={selectedLanguage === 'ES' ? 'Eliminar' : 'Delete'} onClick={() => { handleTap(); handleDeletePortafolio(p.id); }} className="p-2 text-rose-400 hover:text-rose-600 hover:bg-slate-100 transition cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Add Form */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-4 mb-4 shrink-0">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-800 flex items-center gap-2"><Plus className="w-4 h-4 text-[#00897B]" /> {selectedLanguage === 'ES' ? 'Agregar Activo' : 'Add Asset'}</h3>
          <form onSubmit={handleAddPortafolio} noValidate className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">{selectedLanguage === 'ES' ? 'Nombre del activo' : 'Asset Name'}</label>
              <input type="text" value={nuevoPortafolio.nombre} onChange={e => setNuevoPortafolio({...nuevoPortafolio, nombre: e.target.value})} placeholder={selectedLanguage === 'ES' ? "Ej. Bitcoin, Acciones..." : "e.g. Bitcoin, Stocks..."} className="w-full mt-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]/20 transition" required />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">{selectedLanguage === 'ES' ? 'Valor' : 'Value'}</label>
              <InputMiles valor={Number(nuevoPortafolio.valor) || 0} onValor={n => setNuevoPortafolio({...nuevoPortafolio, valor: n > 0 ? String(n) : ''})} placeholder="$ 0" aria-label={selectedLanguage === 'ES' ? 'Valor' : 'Value'} className="w-full mt-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]/20 transition" required />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">{selectedLanguage === 'ES' ? 'Plataforma' : 'Platform'}</label>
              <input type="text" value={nuevoPortafolio.plataforma} onChange={e => setNuevoPortafolio({...nuevoPortafolio, plataforma: e.target.value})} placeholder={selectedLanguage === 'ES' ? "Ej. Binance, Trii..." : "e.g. Binance, Trii..."} className="w-full mt-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]/20 transition" required />
            </div>
            {errorPortafolio && (
              <p role="alert" className="text-[11px] font-bold text-rose-600">{errorPortafolio}</p>
            )}
            <button type="submit" className="w-full py-3 bg-[#00897B] text-white font-black text-xs uppercase tracking-widest rounded-xl hover:bg-[#00796B] transition cursor-pointer active:scale-97 shadow-sm mt-2">
              {selectedLanguage === 'ES' ? 'Guardar Activo' : 'Save Asset'}
            </button>
          </form>
        </div>
      </div>
  );
}
