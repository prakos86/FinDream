import React from 'react';
import { Sparkles } from 'lucide-react';
import { ChatPanel } from './ChatPanel';
import { extractPdfText } from '../documentParsing';
import type { Categoria, Transaccion, FiltroTiempo, Sueno, UserProfile, ChatMessage, Suscripcion, GastoRecurrente } from '../types';

interface InsightsPanelProps {
  selectedLanguage: 'ES' | 'EN';
  selectedCountry: 'CO' | 'CL';
  effectiveCountry: 'CO' | 'CL';
  userProfile: UserProfile;
  categorias: Omit<Categoria, 'monto'>[];
  saveCategorias: (novas: Omit<Categoria, 'monto'>[]) => void;
  transacciones: Transaccion[];
  saveTransacciones: (novas: Transaccion[]) => void;
  suenos: Sueno[];
  suenosPais: Sueno[];
  saveSuenosList: (updated: Sueno[]) => void;
  activeSuenoId: string;
  suscripciones: Suscripcion[];
  saveSuscripcionesList: (updated: Suscripcion[]) => void;
  gastosRecurrentes: GastoRecurrente[];
  saveUserProfileData: (updated: UserProfile) => void;
  filtroSeleccionado: FiltroTiempo;
  isMuted: boolean;
  playTone: (type: 'tap' | 'success' | 'delete' | 'voice', isMuted: boolean) => void;
  translateCategory: (catName: string) => string;
  formatCurrency: (val: number) => string;
  majorGasto: { nombre: string; total: number; color: string; percentage: number };
  t: (key: any, replaces?: Record<string, string>) => string;
  handleTap: () => void;
  totalActivos: number;
  totalPasivos: number;
  triggerDynamicIsland: (title: string, msg: string, isPositive: boolean) => void;
  activeInsightSubTab: 'asesor' | 'insights';
  setActiveInsightSubTab: (tab: 'asesor' | 'insights') => void;
  setActiveTab: (tab: 'finance' | 'cloud' | 'productos' | 'portafolios' | 'insights' | 'suscripciones' | 'recurrentes' | 'ruta') => void;
  chatMessages: ChatMessage[];
  setChatMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  askPdfPassword: (file: File) => Promise<string>;
  getMergedPaymentMethods: () => string[];
  triggerDuplicatesModal: (dups: Transaccion[]) => void;
  /** Pregunta sugerida al llegar desde el sueño, el Balance o Mi Cuenta (UX 1, M4) */
  preguntaPrako?: string | null;
  onPreguntaUsada?: () => void;
}

export default function InsightsPanel({
  selectedLanguage,
  selectedCountry,
  effectiveCountry,
  userProfile,
  categorias,
  saveCategorias,
  transacciones,
  saveTransacciones,
  suenos,
  suenosPais,
  saveSuenosList,
  activeSuenoId,
  suscripciones,
  saveSuscripcionesList,
  gastosRecurrentes,
  saveUserProfileData,
  filtroSeleccionado,
  isMuted,
  playTone,
  translateCategory,
  formatCurrency,
  majorGasto,
  t,
  handleTap,
  totalActivos,
  totalPasivos,
  triggerDynamicIsland,
  activeInsightSubTab,
  setActiveInsightSubTab,
  setActiveTab,
  chatMessages,
  setChatMessages,
  askPdfPassword,
  getMergedPaymentMethods,
  triggerDuplicatesModal,
  preguntaPrako,
  onPreguntaUsada,
}: InsightsPanelProps) {
  return (
      /* --- INSIGHTS AI CHATBOT TAB VIEW --- */
      <div id="insights-tab-content" className="flex-1 flex flex-col h-[calc(100vh-190px)] mb-6 overflow-hidden bg-slate-50/50 p-4 space-y-4 [@media(max-height:600px)]:overflow-y-auto [@media(max-height:600px)]:mb-2 [@media(max-height:600px)]:p-2 [@media(max-height:600px)]:space-y-2 lg:h-[calc(100dvh-7rem)] lg:mb-0 lg:max-w-3xl lg:mx-auto lg:w-full">
        
        {/* iOS Segmented Control for Insights Subtabs */}
        <div className="bg-slate-100 p-1 rounded-2xl flex items-center justify-between border border-slate-200 shrink-0">
          <button
            onClick={() => { handleTap(); setActiveInsightSubTab('asesor'); }}
            className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1 cursor-pointer ${
              activeInsightSubTab === 'asesor'
                ? 'bg-white text-[#00897B] shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Finn
          </button>
          <button
            onClick={() => { handleTap(); setActiveInsightSubTab('insights'); }}
            className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1 cursor-pointer ${
              activeInsightSubTab === 'insights'
                ? 'bg-white text-[#00897B] shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {selectedLanguage === 'ES' ? '💡 Consejos' : '💡 Tips'}
          </button>
        </div>

        {activeInsightSubTab === 'asesor' ? (
                        <ChatPanel
            selectedLanguage={selectedLanguage}
            selectedCountry={effectiveCountry}
            userProfile={userProfile}
            suenos={suenosPais}
            activeSuenoId={activeSuenoId}
            totalActivos={totalActivos}
            totalPasivos={totalPasivos}
            transacciones={transacciones}
            saveTransacciones={saveTransacciones}
            saveUserProfileData={saveUserProfileData}
            saveSuenosList={saveSuenosList}
            triggerDynamicIsland={triggerDynamicIsland}
            playTone={playTone}
            isMuted={isMuted}
            t={t}
            extractPdfText={extractPdfText}
            askPdfPassword={askPdfPassword}
            chatMessages={chatMessages}
            setChatMessages={setChatMessages}
            categorias={categorias}
            getMergedPaymentMethods={getMergedPaymentMethods}
            onDuplicatesFound={triggerDuplicatesModal}
            suscripciones={suscripciones}
            saveSuscripcionesList={saveSuscripcionesList}
            gastosRecurrentes={gastosRecurrentes}
            onNavigate={(tab) => setActiveTab(tab as any)}
            saveCategorias={saveCategorias}
            filtroSeleccionado={filtroSeleccionado}
            preguntaInicial={preguntaPrako}
            onPreguntaUsada={onPreguntaUsada}
          />
        ) : (
          /* --- B) INSIGHTS VIEW (Moved from Sueño tab) --- */
          <div className="flex-1 overflow-y-auto pr-1 py-1 text-left space-y-4">
            {majorGasto.total > 0 ? (
              <div className="bg-white rounded-3xl p-5 shadow-[0_4px_16px_rgba(0,0,0,0.02)] border border-gray-100 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                    <Sparkles className="w-4 h-4 animate-pulse" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">{t('optimizar_sueno')}</h4>
                    <p className="text-[9px] text-slate-500">{selectedLanguage === 'ES' ? 'Recomendaciones personalizadas' : 'Personalized recommendations'}</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {t('consejo_gasto')} <strong className="text-slate-800">{translateCategory(majorGasto.nombre)}</strong> {selectedLanguage === 'ES' ? 'con' : 'with'} <strong className="text-slate-800">{formatCurrency(majorGasto.total)}</strong> ({majorGasto.percentage}% {selectedLanguage === 'ES' ? 'del total' : 'of total'}).
                  </p>
                  <p className="text-[11.5px] text-[#00897B] font-semibold bg-[#E0F2F1]/30 p-3 rounded-xl border border-[#00897B]/10 leading-relaxed">
                    💡 <strong>{t('consejo_ahorro')}:</strong> {t('consejo_ahorro_desc', { cat: translateCategory(majorGasto.nombre), amount: formatCurrency(Math.round(majorGasto.total * 0.15)) })}
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center p-8 bg-slate-100 rounded-2xl flex flex-col items-center">
                <span className="text-3xl mb-3">🤓</span>
                <h3 className="text-sm font-bold text-slate-700">{selectedLanguage === 'ES' ? 'Sin datos para analizar' : 'No data to analyze'}</h3>
                <p className="text-xs text-slate-500 mt-2">{selectedLanguage === 'ES' ? 'Registra gastos para comenzar a recibir insights personalizados de la IA.' : 'Record expenses to start getting personalized AI insights.'}</p>
              </div>
            )}
          </div>
        )}
      </div>
  );
}
