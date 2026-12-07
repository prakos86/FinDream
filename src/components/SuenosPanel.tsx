import React from 'react';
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
}: SuenosPanelProps) {
  return (
      <div id="dream-tab-content" className="p-5 space-y-5 text-left flex-1 flex flex-col justify-between">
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
          />
        </div>

        {/* Minimal info brand footer */}
        <div className="text-center pt-2 text-[10px] text-gray-400 space-y-0.5 pb-10 mt-4">
          <p>© FinDream</p>
          <p className="flex items-center justify-center gap-1">
            {selectedLanguage === 'ES' ? 'Proyección de metas y curva de cumplimiento' : 'Goal projection and progress curve'}
          </p>
        </div>
      </div>
  );
}
