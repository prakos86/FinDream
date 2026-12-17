import React from 'react';
import { Sparkles, ChevronRight } from 'lucide-react';
import { DreamComplianceChart } from './DreamComplianceChart';
import type { Sueno, Transaccion, UserProfile } from '../types';

type DCCProps = React.ComponentProps<typeof DreamComplianceChart>;

interface SuenosPanelProps {
  activeSuenoId: DCCProps['activeSuenoId'];
  effectiveCountry: 'CO' | 'CL';
  handleAddSueno: DCCProps['onAddSueno'];
  handleDeleteSueno: DCCProps['onDeleteSueno'];
  handleSelectSueno: DCCProps['onSelectSueno'];
  handleUpdateSueno: DCCProps['onUpdateSueno'];
  realAhorroNeto: DCCProps['realAhorroNeto'];
  saveUserProfileData: DCCProps['saveUserProfileData'];
  selectedCountry: 'CO' | 'CL';
  selectedLanguage: 'ES' | 'EN';
  suenos: Sueno[];
  suenosPais: Sueno[];
  totalActivos: DCCProps['totalActivos'];
  totalPasivos: DCCProps['totalPasivos'];
  transacciones: Transaccion[];
  userProfile: UserProfile;
  valorUF: DCCProps['valorUF'];
  /** Atajo «Pregúntale a Finn» sobre el sueño activo (UX 1, M4) */
  preguntarPrako?: { etiqueta: string; onClick: (nombreSueno: string) => void };
  /** Los datos de la nube aún no llegaron: se muestra un esqueleto en vez del estado vacío */
  cargando?: boolean;
}

export default function SuenosPanel({
  activeSuenoId,
  effectiveCountry,
  handleAddSueno,
  handleDeleteSueno,
  handleSelectSueno,
  handleUpdateSueno,
  realAhorroNeto,
  saveUserProfileData,
  selectedCountry,
  selectedLanguage,
  suenos,
  suenosPais,
  totalActivos,
  totalPasivos,
  transacciones,
  userProfile,
  valorUF,
  preguntarPrako,
  cargando = false,
}: SuenosPanelProps) {
  return (
      <div id="dream-tab-content" className="p-5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] space-y-5 text-left flex-1 flex flex-col justify-between lg:pb-8">
        <div className="space-y-5">
          <DreamComplianceChart
            suenos={suenosPais}
            activeSuenoId={activeSuenoId}
            realAhorroNeto={realAhorroNeto}
            totalActivos={totalActivos}
            totalPasivos={totalPasivos}
            selectedCountry={effectiveCountry}
            selectedLanguage={selectedLanguage}
            onSelectSueno={handleSelectSueno}
            onAddSueno={handleAddSueno}
            onUpdateSueno={handleUpdateSueno}
            onDeleteSueno={handleDeleteSueno}
            transacciones={transacciones}
            userProfile={userProfile}
            saveUserProfileData={saveUserProfileData}
            valorUF={effectiveCountry === 'CL' ? valorUF : null}
            cargando={cargando}
          />
          {preguntarPrako && suenosPais.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const activo = suenosPais.find(s => s.id === activeSuenoId) ?? suenosPais[0];
                preguntarPrako.onClick(activo.nombre);
              }}
              className="w-full min-h-[44px] flex items-center gap-2 px-4 py-3 rounded-2xl bg-teal-50 border border-teal-200 text-[#00695C] text-sm font-black text-left hover:bg-teal-100 transition"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{preguntarPrako.etiqueta}</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Minimal info brand footer */}
        <div className="text-center pt-2 text-[11px] text-gray-500 space-y-0.5 pb-10 mt-4">
          <p>© FinDream</p>
          <p className="flex items-center justify-center gap-1">
            {selectedLanguage === 'ES' ? 'Proyección de tus sueños y curva de cumplimiento' : 'Dream projection and progress curve'}
          </p>
        </div>
      </div>
  );
}
