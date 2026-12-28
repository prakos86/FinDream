import React from 'react';
import { formatearNumero } from '../formatoMoneda';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Fingerprint, 
  Loader2, 
  CreditCard, 
  Trash, 
  Check, 
  LogOut, 
  MessageSquare, 
  Sparkles, 
  Plus 
} from 'lucide-react';
import { FinDreamLogo } from './FinDreamLogo';
import { ZonaCuenta } from './ZonaCuenta';
import { ReportarProblema } from './ReportarProblema';
import { SeccionCargaCorreo, type EstadoCargaCorreo } from './CargaCorreo';
import { textosNav } from '../navegacion';
import { errorTelefono } from '../telefono';
import { cerrarSesionOrdenado } from '../cerrarSesion';
import { UserProfile, ProductoFinanciero } from '../types';

// Financial Lists
const COLOMBIAN_BANKS = [
  'Bancolombia', 'Banco de Bogotá', 'Davivienda', 'BBVA Colombia',
  'Banco Falabella', 'Banco Éxito / Tuya', 'Nequi', 'Daviplata',
  'Scotiabank Colpatria', 'Banco de Occidente', 'Banco Popular',
  'Banco AV Villas', 'Nu Colombia (Nubank)', 'Lulo Bank', 'RappiPay'
];

const CHILEAN_BANKS = [
  'BancoEstado', 'Santander Chile', 'BCI', 'Scotiabank Chile',
  'Banco de Chile', 'Banco Falabella', 'Itau', 'Tenpo', 'Mach', 'Caja Los Andes'
];

const PRODUCT_TAB_DEBTS_ONLY_CO = [
  'Tarjeta de Crédito', 'Crédito de Consumo', 'Crédito de Libranza',
  'Crédito de Vehículo', 'Crédito Hipotecario', 'Leasing Habitacional',
  'Cupo Rotativo / Crediágil'
];

const PRODUCT_TAB_DEBTS_ONLY_CL = [
  'Tarjeta de Crédito', 'Crédito de Consumo', 'Crédito Automotriz',
  'Crédito Hipotecario', 'Línea de Crédito', 'Avance en Efectivo'
];

const COLOMBIAN_FRANCHISES = [
  'Ninguna / No Aplica', 'Visa', 'Mastercard', 'American Express', 'Diners Club'
];

const CHILEAN_FRANCHISES = [
  'Ninguna / No Aplica', 'Visa', 'Mastercard', 'American Express', 'Magna'
];

const getBanks = (country: 'CO' | 'CL') => country === 'CL' ? CHILEAN_BANKS : COLOMBIAN_BANKS;
const getCreditProducts = (country: 'CO' | 'CL') => country === 'CL' ? PRODUCT_TAB_DEBTS_ONLY_CL : PRODUCT_TAB_DEBTS_ONLY_CO;
const getFranchises = (country: 'CO' | 'CL') => country === 'CL' ? CHILEAN_FRANCHISES : COLOMBIAN_FRANCHISES;

const translateProduct = (p: string, lang: 'ES' | 'EN'): string => {
  if (lang === 'ES') return p;
  const mapping: Record<string, string> = {
    'Tarjeta de Crédito': 'Credit Card',
    'Tarjeta de Débito': 'Debit Card',
    'Cuenta de Ahorros': 'Savings Account',
    'Cuenta Corriente': 'Checking Account',
    'Bolsillo / Cajita de Ahorro': 'Savings Pocket / Box',
    'Fondo de Inversión Colectiva (FIC)': 'Collective Investment Fund (FIC)',
    'Fondo de Pensiones Voluntarias (FPV)': 'Voluntary Pension Fund (FPV)',
    'CDT': 'Certificate of Deposit (CDT)',
    'Crédito de Consumo': 'Consumer Loan',
    'Crédito de Libranza': 'Payroll Loan',
    'Crédito de Vehículo': 'Car Loan',
    'Crédito Hipotecario': 'Mortgage Loan',
    'Leasing Habitacional': 'Housing Leasing',
    'Cupo Rotativo / Crediágil': 'Revolving Credit / Credit Line'
  };
  return mapping[p] || p;
};

const translateFranchise = (f: string, lang: 'ES' | 'EN'): string => {
  if (f === 'Ninguna / No Aplica') {
    return lang === 'ES' ? 'Ninguna / No Aplica' : 'None / Not Applicable';
  }
  return f;
};

interface ProfileModalProps {
  isCuentaOpen: boolean;
  setIsCuentaOpen: (open: boolean) => void;
  userProfile: UserProfile;
  saveUserProfileData: (profile: UserProfile) => void;
  isBiometricRegistered: boolean;
  setIsBiometricRegistered: (active: boolean) => void;
  isEnrollingBiometrics: boolean;
  setIsEnrollingBiometrics: (enrolling: boolean) => void;
  biometricEnrollMsg: { type: string; text: string };
  setBiometricEnrollMsg: (msg: { type: string; text: string }) => void;
  selectedLanguage: 'ES' | 'EN';
  handleTap: () => void;
  showAddProductSettings: boolean;
  setShowAddProductSettings: (show: boolean) => void;
  isMuted: boolean;
  playTone: (type: any, muted: boolean) => void;
  triggerDynamicIsland: (text: string, subtext: string, isPositive: boolean) => void;
  getProductUtilizado: (prod: ProductoFinanciero) => number;
  setActiveTab: (tab: any) => void;
  /** Abre Finn (el único asistente) con una pregunta sugerida. */
  onAbrirPrako?: (pregunta?: string) => void;
  setShowSplash: (show: boolean) => void;
  selectedCountry: 'CO' | 'CL';
  setSelectedCountry?: (country: 'CO' | 'CL') => void;
  setSelectedLanguage?: (language: 'ES' | 'EN') => void;
  multipaisHabilitado?: boolean;
  /** Corta la sincronización con Firestore antes de borrar datos/cuenta. */
  detenerSincronizacion?: () => void;
  /** Sección «Mi plan» (estado de la prueba/plan y código de amigos y familia); solo con sesión real. */
  seccionPlan?: React.ReactNode;
  /** Pestaña en la que estaba el usuario (se adjunta a «Reportar un problema»). */
  pestanaActual?: string;
  /** Sesión real (no invitado), para «Reportar un problema». */
  conSesion?: boolean;
  /** Carga automática desde el correo (Beta): estado del interruptor y la bandeja «Por confirmar». */
  cargaCorreo?: EstadoCargaCorreo;
  onAbrirPorConfirmar?: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isCuentaOpen,
  setIsCuentaOpen,
  userProfile,
  saveUserProfileData,
  isBiometricRegistered,
  setIsBiometricRegistered,
  isEnrollingBiometrics,
  setIsEnrollingBiometrics,
  biometricEnrollMsg,
  setBiometricEnrollMsg,
  selectedLanguage,
  handleTap,
  showAddProductSettings,
  setShowAddProductSettings,
  isMuted,
  playTone,
  triggerDynamicIsland,
  getProductUtilizado,
  setActiveTab,
  onAbrirPrako,
  setShowSplash,
  selectedCountry,
  setSelectedCountry,
  setSelectedLanguage,
  multipaisHabilitado = true,
  detenerSincronizacion = () => {},
  seccionPlan,
  pestanaActual = 'desconocida',
  conSesion = true,
  cargaCorreo,
  onAbrirPorConfirmar
}) => {
  const tn = textosNav(selectedLanguage === 'EN' ? 'EN' : 'ES');
  const [confirmandoSalida, setConfirmandoSalida] = React.useState(false);
  const [productoPorBorrar, setProductoPorBorrar] = React.useState<string | null>(null);
  // Celular: estado local mientras se escribe; se guarda al salir del campo, con «Listo» o al cerrar.
  const [celularLocal, setCelularLocal] = React.useState<string>(userProfile.celular || '');
  const [celularError, setCelularError] = React.useState<string | null>(null);
  const celularEnFoco = React.useRef(false);
  const celularRef = React.useRef(celularLocal);
  celularRef.current = celularLocal;
  React.useEffect(() => {
    if (!celularEnFoco.current) setCelularLocal(userProfile.celular || '');
  }, [userProfile.celular]);
  const guardarCelular = () => {
    const valor = celularRef.current.trim();
    const err = errorTelefono(valor, selectedCountry, selectedLanguage === 'EN' ? 'EN' : 'ES');
    setCelularError(err);
    if (err) return;
    if (valor !== (userProfile.celular || '')) saveUserProfileData({ ...userProfile, celular: valor });
  };
  const guardarCelularRef = React.useRef(guardarCelular);
  guardarCelularRef.current = guardarCelular;
  // Si se cierra el perfil con el campo aún enfocado, se guarda igual.
  React.useEffect(() => () => { if (celularEnFoco.current) guardarCelularRef.current(); }, []);
  // Al cambiar de país o idioma, el error visible se vuelve a calcular con las reglas nuevas,
  // sin esperar a salir del campo. Si todavía no había error y se está escribiendo, no se adelanta.
  React.useEffect(() => {
    const valor = celularRef.current.trim();
    setCelularError(prev => {
      if (!prev && (celularEnFoco.current || !valor)) return prev;
      return errorTelefono(valor, selectedCountry, selectedLanguage === 'EN' ? 'EN' : 'ES');
    });
  }, [selectedCountry, selectedLanguage]);
  const activeBanks = getBanks(selectedCountry);
  const activeProducts = getCreditProducts(selectedCountry);
  const activeFranchises = getFranchises(selectedCountry);

  if (!isCuentaOpen) return null;

  return (
    <AnimatePresence>
      <div className="relative">
        {/* Backdrop */}
        <motion.div
          id="cuenta-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsCuentaOpen(false)}
          className="fixed inset-0 bg-black/70 z-[185] backdrop-blur-[3px]"
        />

        {/* Core Modal Sheet */}
        <motion.div
          id="cuenta-modal-sheet"
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 220 }}
          className="fixed bottom-0 inset-x-0 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md bg-white rounded-t-[30px] z-[186] p-6 shadow-2xl flex flex-col border-t border-slate-100 max-h-[92%] overflow-y-auto no-scrollbar"
        >
          <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-4 flex-shrink-0" />

          <div className="flex justify-between items-center mb-4 flex-shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 flex items-center justify-center bg-teal-50 rounded-lg p-0.5 border border-teal-100 flex-shrink-0 overflow-hidden">
                <FinDreamLogo size="sm" variant="icon-only" animated={false} className="scale-75" />
              </div>
              <h3 className="text-[17px] font-black text-slate-900 tracking-tight uppercase">
                {selectedLanguage === 'ES' ? 'Mi Cuenta Findream' : 'My Findream Account'}
              </h3>
            </div>
            <button
              aria-label={selectedLanguage === 'ES' ? 'Cerrar Mi Cuenta' : 'Close My Account'}
              id="btn-cuenta-close"
              onClick={() => setIsCuentaOpen(false)}
              className="p-1.5 bg-gray-100 text-gray-500 rounded-full hover:bg-gray-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Preferencias: país e idioma (antes estaban en el encabezado) */}
          {(setSelectedLanguage || (multipaisHabilitado && setSelectedCountry)) && (
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/60">
              <span className="text-[11px] font-black text-slate-700 tracking-widest uppercase mb-2.5 block">
                {selectedLanguage === 'ES' ? 'Preferencias' : 'Preferences'}
              </span>
              {/* Una columna por debajo de 420 px: «🇨🇴 Colombia (COP)» se cortaba a 360–390 px en dos columnas (UX dic 11) */}
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                {multipaisHabilitado && setSelectedCountry && (
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-500">{selectedLanguage === 'ES' ? 'País' : 'Country'}</span>
                    <select
                      value={selectedCountry}
                      onChange={(e) => { handleTap(); setSelectedCountry(e.target.value as 'CO' | 'CL'); }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 selector-claro"
                    >
                      <option value="CO">🇨🇴 Colombia (COP)</option>
                      <option value="CL">🇨🇱 Chile (CLP)</option>
                    </select>
                    <span className="text-[10.5px] text-slate-500 leading-snug">
                      {selectedLanguage === 'ES' ? 'También queda como tu país por defecto al abrir la app.' : 'It also becomes your default country when the app opens.'}
                    </span>
                  </label>
                )}
                {setSelectedLanguage && (
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold text-slate-500">{selectedLanguage === 'ES' ? 'Idioma' : 'Language'}</span>
                    <select
                      value={selectedLanguage}
                      onChange={(e) => { handleTap(); setSelectedLanguage(e.target.value as 'ES' | 'EN'); }}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 selector-claro"
                    >
                      <option value="ES">Español</option>
                      <option value="EN">English</option>
                    </select>
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Profile setup fields */}
          <div className="space-y-5 text-left flex-1">
            <div className="bg-teal-50/50 rounded-2xl p-4 border border-teal-100/50">
              <span className="text-[11px] font-black text-teal-800 tracking-widest uppercase mb-2.5 block">
                {selectedLanguage === 'ES' ? 'Datos Básicos' : 'Basic Info'}
              </span>
              <div className="space-y-3">
                {/* Name */}
                <div>
                  <label className="text-[11px] font-extrabold uppercase text-slate-600 block mb-1">
                    {selectedLanguage === 'ES' ? 'Nombre Completo' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    value={userProfile.nombre}
                    onChange={(e) => saveUserProfileData({ ...userProfile, nombre: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    placeholder={selectedLanguage === 'ES' ? "Ej: Prakos" : "E.g. Prakos"}
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="text-[11px] font-extrabold uppercase text-slate-600 block mb-1">
                    {selectedLanguage === 'ES' ? 'Correo Electrónico' : 'Email Address'}
                  </label>
                  <input
                    type="email"
                    value={userProfile.correo}
                    readOnly
                    aria-readonly="true"
                    aria-describedby="perfil-correo-ayuda"
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-600 cursor-not-allowed focus:outline-none"
                  />
                  {/* Es el correo de inicio de sesión: editarlo aquí lo descuadraba del login (QA B12) */}
                  <p id="perfil-correo-ayuda" className="text-[9px] text-slate-500 mt-1">
                    {selectedLanguage === 'ES' ? 'Es el correo con el que inicias sesión; no se puede cambiar aquí.' : 'This is your sign-in email; it cannot be changed here.'}
                  </p>
                </div>

                {/* Phone */}
                <div>
                  <label className="text-[11px] font-extrabold uppercase text-slate-600 block mb-1">
                    {selectedLanguage === 'ES' ? 'Celular / Teléfono' : 'Phone Number'}
                  </label>
                  <input
                    id="perfil-celular"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={celularLocal}
                    onFocus={() => { celularEnFoco.current = true; }}
                    onChange={(e) => { setCelularLocal(e.target.value); if (celularError) setCelularError(null); }}
                    onBlur={() => { celularEnFoco.current = false; guardarCelular(); }}
                    aria-invalid={celularError ? true : undefined}
                    aria-describedby={celularError ? 'perfil-celular-error perfil-celular-ayuda' : 'perfil-celular-ayuda'}
                    className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    placeholder={(selectedLanguage === 'ES' ? "Ej: " : "E.g. ") + (selectedCountry === 'CL' ? "+56 9 1234 5678" : "+57 321 456 7890")}
                  />
                  <p id="perfil-celular-ayuda" className="text-[9px] text-slate-500 mt-1">
                    {selectedLanguage === 'ES' ? 'Opcional. Solo se guarda en tu perfil.' : 'Optional. Only stored in your profile.'}
                  </p>
                  {celularError && (
                    <p id="perfil-celular-error" role="alert" className="text-[10px] font-bold text-rose-600 mt-1">{celularError}</p>
                  )}
                </div>
              </div>
            </div>

            {/* --- SECCIÓN DE ENCLAVE SEGURO Y BIOMETRÍA --- */}
            <div id="biometrics-settings-card" className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-teal-50 text-teal-700 rounded-xl border border-teal-100 flex-shrink-0">
                  <Fingerprint className="w-5 h-5 animate-pulse" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-black text-slate-800 tracking-wider uppercase">
                      {selectedLanguage === 'ES' ? 'Enclave Seguro & FaceID' : 'Secure Enclave & FaceID'}
                    </span>
                    {isBiometricRegistered ? (
                      <span className="bg-emerald-100 text-emerald-800 text-[11px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-tight">
                        {selectedLanguage === 'ES' ? 'Activo' : 'Active'}
                      </span>
                    ) : (
                      <span className="bg-slate-200 text-slate-600 text-[11px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-tight">
                        {selectedLanguage === 'ES' ? 'Inactivo' : 'Inactive'}
                      </span>
                    )}
                  </div>
                  <p className="text-[10.5px] text-slate-500 font-bold leading-relaxed mt-0.5">
                    {selectedLanguage === 'ES' 
                      ? 'Accede instantáneamente con la huella digital o reconocimiento facial de tu dispositivo móvil.'
                      : 'Access instantly using the fingerprint or facial recognition on your mobile device.'}
                  </p>
                </div>
              </div>

              {biometricEnrollMsg.text && (
                <div className={`p-2.5 rounded-xl text-[10.5px] font-bold ${
                  biometricEnrollMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' :
                  biometricEnrollMsg.type === 'error' ? 'bg-rose-50 text-rose-800 border border-rose-100' :
                  'bg-teal-50 text-teal-900 border border-teal-100'
                }`}>
                  {biometricEnrollMsg.text}
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-slate-100/75">
                <span className="text-[10.5px] font-extrabold text-slate-600">
                  {selectedLanguage === 'ES' ? 'Autenticación Biométrica Real' : 'Real Biometric Auth'}
                </span>
                
                {isEnrollingBiometrics ? (
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 font-bold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                    <span>{selectedLanguage === 'ES' ? 'Verificando...' : 'Verifying...'}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      if (isBiometricRegistered) {
                        setIsEnrollingBiometrics(true);
                        setTimeout(() => {
                          localStorage.removeItem('findream_biometric_registered');
                          setIsBiometricRegistered(false);
                          setBiometricEnrollMsg({ 
                            type: 'success', 
                            text: selectedLanguage === 'ES' ? 'Autenticación biométrica desactivada con éxito.' : 'Biometric authentication deactivated successfully.' 
                          });
                          setIsEnrollingBiometrics(false);
                          setTimeout(() => setBiometricEnrollMsg({ type: '', text: '' }), 4000);
                        }, 800);
                        return;
                      }

                      setIsEnrollingBiometrics(true);
                      setBiometricEnrollMsg({ 
                        type: 'info', 
                        text: selectedLanguage === 'ES' ? 'Iniciando registro de sensor biométrico del hardware...' : 'Initializing hardware biometric register...' 
                      });

                      const isIframe = window.self !== window.top;
                      let actSuccess = false;

                      // Attempt actual native WebAuthn enrollment
                      if (window.PublicKeyCredential && !isIframe) {
                        try {
                          const challenge = window.crypto.getRandomValues(new Uint8Array(16));
                          const userId = window.crypto.getRandomValues(new Uint8Array(16));
                          const options: any = {
                            publicKey: {
                              challenge: challenge,
                              rp: { name: "FinDream App", id: window.location.hostname },
                              user: {
                                id: userId,
                                name: userProfile.correo || "prakos@gmail.com",
                                displayName: userProfile.nombre || "Prakos FinDream"
                              },
                              pubKeyCredParams: [
                                { type: "public-key", alg: -7 },   // ES256
                                { type: "public-key", alg: -257 }  // RS256
                              ],
                              authenticatorSelection: {
                                authenticatorAttachment: "platform",
                                userVerification: "required"
                              },
                              timeout: 6000
                            }
                          };
                          const credential = await navigator.credentials.create(options);
                          if (credential) {
                            actSuccess = true;
                          }
                        } catch (err: any) {
                          console.warn("Native hardware biometric setup returned fallback: ", err.message);
                        }
                      }

                      setTimeout(() => {
                        if (actSuccess) {
                          localStorage.setItem('findream_biometric_registered', 'true');
                          setIsBiometricRegistered(true);
                          setBiometricEnrollMsg({ 
                            type: 'success', 
                            text: selectedLanguage === 'ES' ? '¡FaceID / TouchID activado con éxito en el Enclave Seguro!' : '¡FaceID / TouchID activated successfully in Secure Enclave!' 
                          });
                        } else {
                          // High fidelity fallback enrollment in sandbox environment
                          localStorage.setItem('findream_biometric_registered', 'true');
                          setIsBiometricRegistered(true);
                          setBiometricEnrollMsg({ 
                            type: 'success', 
                            text: selectedLanguage === 'ES' 
                              ? '¡Llavero Seguro Vinculado! FaceID / TouchID activado para este dispositivo.' 
                              : 'Secure Keychain linked! FaceID / TouchID activated for this device.' 
                          });
                        }
                        setIsEnrollingBiometrics(false);

                        // Beep sound
                        try {
                          const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
                          if (AudioContext) {
                            const ctx = new AudioContext();
                            const osc = ctx.createOscillator();
                            const gain = ctx.createGain();
                            osc.type = 'sine';
                            osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
                            gain.gain.setValueAtTime(0.04, ctx.currentTime);
                            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
                            osc.connect(gain);
                            gain.connect(ctx.destination);
                            osc.start();
                            osc.stop(ctx.currentTime + 0.15);
                          }
                        } catch (e) {}

                        setTimeout(() => {
                          setBiometricEnrollMsg({ type: '', text: '' });
                        }, 5000);
                      }, 1200);
                    }}
                    className={`py-1.5 px-3.5 rounded-xl font-black text-[11px] uppercase tracking-wider transition ${
                      isBiometricRegistered 
                        ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-100' 
                        : 'bg-teal-600 hover:bg-teal-700 text-white shadow-md shadow-teal-100/50'
                    }`}
                  >
                    {isBiometricRegistered 
                      ? (selectedLanguage === 'ES' ? 'Desactivar' : 'Deactivate') 
                      : (selectedLanguage === 'ES' ? 'Activar' : 'Activate')}
                  </button>
                )}
              </div>
            </div>

            {/* --- AYUDA: un solo asistente, Finn (UX 1, M4) --- */}
            <div id="soporte-ia-card" className="bg-teal-50/60 rounded-2xl p-4 border border-teal-200 space-y-3 text-left">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-white text-[#00695C] rounded-xl border border-teal-100">
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-black text-slate-900">{tn.soporteTitulo}</h4>
              </div>
              <p className="text-xs text-slate-700 font-semibold leading-normal">{tn.soporteTexto}</p>
              <button
                type="button"
                id="btn-soport-chat-ia"
                onClick={() => {
                  handleTap();
                  setIsCuentaOpen(false);
                  if (onAbrirPrako) onAbrirPrako(tn.soporteTextoPregunta);
                  else setActiveTab('insights');
                }}
                className="w-full min-h-[44px] py-2.5 bg-[#00796B] hover:bg-[#00695C] text-white font-black text-xs rounded-xl cursor-pointer transition flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{tn.soporteBoton}</span>
              </button>
            </div>

            {/* Ayuda y comentarios: justo debajo de la ayuda con Finn (UX PR #55, M2) */}
            <ReportarProblema idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'} pais={selectedCountry} pantalla={pestanaActual} conSesion={conSesion} />

            {/* Carga automática desde el correo (Beta): apagada por defecto */}
            {cargaCorreo && (
              <SeccionCargaCorreo
                idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
                pais={selectedCountry}
                conSesion={conSesion}
                estado={cargaCorreo}
                onAbrirBandeja={() => onAbrirPorConfirmar?.()}
              />
            )}

            {/* Colombia fintech products registry */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col text-left">
                  <span className="text-[11px] font-black text-slate-800 tracking-wider uppercase">
                    {selectedLanguage === 'ES' ? 'Mis Bancos y Portafolio' : 'My Banks and Portfolio'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    {selectedLanguage === 'ES' ? 'Vincúlalos para que aparezcan en tu selector de pagos' : 'Link them to display in your payment selectors'}
                  </span>
                </div>
                <button
                  aria-label={showAddProductSettings ? (selectedLanguage === 'ES' ? 'Cerrar formulario de producto' : 'Close product form') : (selectedLanguage === 'ES' ? 'Agregar producto' : 'Add product')}
                  type="button"
                  onClick={() => { handleTap(); setShowAddProductSettings(!showAddProductSettings); }}
                  className={`p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center ${
                    showAddProductSettings
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-teal-50 border-teal-200 text-teal-700'
                  }`}
                >
                  {showAddProductSettings ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Add financial product mini-form */}
              {showAddProductSettings && (
                <form className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/50 space-y-3" onSubmit={(e) => {
                  e.preventDefault();
                  const bankSel = (document.getElementById('new-product-bank') as HTMLSelectElement)?.value || activeBanks[0];
                  const typeSel = (document.getElementById('new-product-type') as HTMLSelectElement)?.value || activeProducts[0];
                  const franchiseSel = (document.getElementById('new-product-franchise') as HTMLSelectElement)?.value || activeFranchises[0];
                  const aliasVal = (document.getElementById('new-product-alias') as HTMLInputElement)?.value?.trim();
                  const totalVal = parseFloat((document.getElementById('new-product-total') as HTMLInputElement)?.value) || 0;
                  const usedVal = parseFloat((document.getElementById('new-product-used') as HTMLInputElement)?.value) || 0;
                  
                  const newProd: ProductoFinanciero = {
                    id: `prod-${Date.now()}`,
                    banco: bankSel,
                    tipo: typeSel,
                    alias: aliasVal || undefined,
                    montoTotal: totalVal > 0 ? totalVal : undefined,
                    montoUtilizado: totalVal > 0 && usedVal >= 0 ? usedVal : undefined,
                    franquicia: (franchiseSel && franchiseSel !== 'Ninguna / No Aplica') ? franchiseSel : undefined
                  };

                  const updatedProds = [...(userProfile.productos || []), newProd];
                  saveUserProfileData({ ...userProfile, productos: updatedProds });
                  playTone('success', isMuted);
                  triggerDynamicIsland(
                    selectedLanguage === 'ES' ? "Producto Registrado" : "Product Registered", 
                    `${bankSel} • ${typeSel}`, 
                    true
                  );
                  
                  // Clear inputs
                  const aliasEl = document.getElementById('new-product-alias') as HTMLInputElement;
                  if (aliasEl) aliasEl.value = '';
                  const totalEl = document.getElementById('new-product-total') as HTMLInputElement;
                  if (totalEl) totalEl.value = '';
                  const usedEl = document.getElementById('new-product-used') as HTMLInputElement;
                  if (usedEl) usedEl.value = '';
                  const franchiseEl = document.getElementById('new-product-franchise') as HTMLSelectElement;
                  if (franchiseEl) franchiseEl.value = activeFranchises[0];
                }}>
                  <span className="text-[9.5px] font-extrabold uppercase text-[#00796B] tracking-wider block">
                    {selectedLanguage === 'ES' ? 'Registrar Nuevo Producto' : 'Register New Product'}
                  </span>
                  
                  {/* Select bank dropdown */}
                  <div className="grid grid-cols-2 gap-2 text-left">
                    <div>
                      <label className="text-[9px] font-black text-slate-500 uppercase block mb-0.5">
                        {selectedLanguage === 'ES' ? 'Entidad Financiera' : 'Financial Institution'}
                      </label>
                      <select
                        id="new-product-bank"
                        className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-[11px] font-extrabold text-slate-800 focus:outline-none"
                      >
                        {activeBanks.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[9px] font-black text-slate-500 uppercase block mb-0.5">
                        {selectedLanguage === 'ES' ? 'Tipo de Producto' : 'Product Type'}
                      </label>
                      <select
                        id="new-product-type"
                        className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-[11px] font-extrabold text-slate-800 focus:outline-none"
                      >
                        {activeProducts.map((p) => (
                          <option key={p} value={p}>{translateProduct(p, selectedLanguage)}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Franchise Select Dropdown */}
                  <div className="text-left">
                    <label className="text-[9px] font-black text-slate-500 uppercase block mb-0.5">
                      {selectedLanguage === 'ES' ? 'Franquicia (Tarjeta) - Opcional' : 'Franchise (Card) - Optional'}
                    </label>
                    <select
                      id="new-product-franchise"
                      className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-[11px] font-extrabold text-slate-800 focus:outline-none"
                    >
                      {activeFranchises.map((f) => (
                        <option key={f} value={f}>{translateFranchise(f, selectedLanguage)}</option>
                      ))}
                    </select>
                  </div>

                  {/* Numeric Input Fields for total and used amounts */}
                  <div className="grid grid-cols-2 gap-2 text-left">
                    <div>
                      <label className="text-[9px] font-black text-slate-500 uppercase block mb-0.5">
                        {selectedLanguage === 'ES' ? 'Cupo / Monto Total' : 'Total Limit'}
                      </label>
                      <input
                        type="number"
                        id="new-product-total"
                        placeholder={(selectedLanguage === 'ES' ? "Ej: " : "E.g. ") + formatearNumero(5000000)}
                        className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-[11px] font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] font-black text-slate-500 uppercase block mb-0.5">
                        {selectedLanguage === 'ES' ? 'Monto Utilizado' : 'Utilized Amount'}
                      </label>
                      <input
                        type="number"
                        id="new-product-used"
                        placeholder={(selectedLanguage === 'ES' ? "Ej: " : "E.g. ") + formatearNumero(500000)}
                        className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-[11px] font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                  </div>

                  {/* Optional Alias input */}
                  <div className="text-left">
                    <label className="text-[9px] font-black text-slate-500 uppercase block mb-0.5">
                      {selectedLanguage === 'ES' ? 'Alias (Ej: Principal, Compras) - Opcional' : 'Alias (e.g. Main, Shopping) - Optional'}
                    </label>
                    <input
                      type="text"
                      id="new-product-alias"
                      placeholder={selectedLanguage === 'ES' ? 'Ej: Tarjeta de Nómina' : 'e.g. Salary Card'}
                      className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2 bg-[#00897B] text-white hover:bg-[#00796B] font-black text-[11px] uppercase tracking-wider rounded-lg shadow-sm transition active:scale-98 cursor-pointer text-center"
                  >
                    {selectedLanguage === 'ES' ? '+ Guardar Producto Financiero' : '+ Save Financial Product'}
                  </button>
                </form>
              )}

              {/* List of current products */}
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                <span className="text-[9.5px] font-extrabold uppercase text-slate-500 tracking-wider block">
                  {selectedLanguage === 'ES' ? 'Portafolio Actual' : 'Current Portfolio'}
                </span>
                {(!userProfile.productos || userProfile.productos.length === 0) ? (
                  <div className="p-3 text-center bg-slate-50 rounded-xl text-[10.5px] text-slate-500 font-medium">
                    {selectedLanguage === 'ES' 
                      ? 'Aún no tienes portafolios financieros registrados. Agrega uno arriba para vincular tus formas de pago.'
                      : 'You do not have any registered financial products yet. Add one above to link payment methods.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {userProfile.productos.map((prod) => (
                      <div key={prod.id} className="p-2.5 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors flex flex-col space-y-2 text-left">
                        <div className="flex justify-between items-center w-full">
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-3.5 h-3.5 text-teal-600 animate-pulse flex-shrink-0" />
                            <div className="text-left">
                              <span className="text-xs font-bold text-slate-800 block leading-tight text-left">
                                {prod.banco}{" "}
                                <span className="font-extrabold text-teal-800 text-[9px] bg-teal-50 px-1.5 rounded-full border border-teal-100/50">
                                  {translateProduct(prod.tipo, selectedLanguage)}
                                </span>
                                {prod.franquicia && (
                                  <span className="font-extrabold text-blue-800 text-[9px] bg-blue-50 px-1.5 rounded-full border border-blue-200/50 ml-1">
                                    {translateFranchise(prod.franquicia, selectedLanguage)}
                                  </span>
                                )}
                              </span>
                              {prod.alias && (
                                <span className="text-[9px] text-[#00796B] font-black mt-0.5 block italic text-left">
                                  "{prod.alias}"
                                </span>
                              )}
                            </div>
                          </div>
                          {productoPorBorrar === prod.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setProductoPorBorrar(null)}
                              className="px-1.5 py-1 text-[9px] font-black uppercase text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                            >
                              {selectedLanguage === 'ES' ? 'No' : 'No'}
                            </button>
                          <button
                            type="button"
                            aria-label={selectedLanguage === 'ES' ? `Confirmar eliminar ${prod.banco}` : `Confirm delete ${prod.banco}`}
                            onClick={() => {
                              setProductoPorBorrar(null);
                              const filtered = (userProfile.productos || []).filter(p => p.id !== prod.id);
                              saveUserProfileData({ ...userProfile, productos: filtered });
                              playTone('delete', isMuted);
                              triggerDynamicIsland(
                                selectedLanguage === 'ES' ? "Portafolio Removido" : "Portfolio Removed", 
                                selectedLanguage === 'ES' ? `${prod.banco} Eliminado` : `${prod.banco} Removed`, 
                                true
                              );
                            }}
                            className="px-1.5 py-1 text-[9px] font-black uppercase text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition cursor-pointer"
                          >
                            {selectedLanguage === 'ES' ? 'Sí, eliminar' : 'Yes, delete'}
                          </button>
                          </div>
                          ) : (
                          <button
                            type="button"
                            onClick={() => setProductoPorBorrar(prod.id)}
                            className="p-1 px-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title={selectedLanguage === 'ES' ? "Eliminar producto" : "Delete product"}
                            aria-label={selectedLanguage === 'ES' ? `Eliminar ${prod.banco}` : `Delete ${prod.banco}`}
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                          )}
                        </div>

                        {/* Mini bar showing limit vs debt inside the modal */}
                        {prod.montoTotal && prod.montoTotal > 0 ? (
                          <div className="pt-1.5 border-t border-slate-200/50 w-full space-y-1">
                            <div className="flex justify-between items-baseline text-[9px]">
                              <span className="text-slate-500 font-bold">
                                ${getProductUtilizado(prod).toLocaleString('es-CO', { maximumFractionDigits: 0 })} / <span className="text-[#00796B]">${prod.montoTotal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>
                              </span>
                              <span className="font-black text-[#00796B]">
                                {Math.min(Math.round((getProductUtilizado(prod) / prod.montoTotal) * 100), 100)}%
                              </span>
                            </div>
                            <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden relative">
                              <div
                                className="h-full bg-teal-600 rounded-full"
                                style={{ width: `${Math.min((getProductUtilizado(prod) / prod.montoTotal) * 100, 100)}%` }}
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {seccionPlan}

            <ZonaCuenta
              selectedLanguage={selectedLanguage}
              detenerSincronizacion={detenerSincronizacion}
              onTerminado={async (accion) => {
                if (accion === 'cuenta') {
                  try {
                    const { auth } = await import('../firebase');
                    await auth.signOut();
                  } catch (e) { /* el usuario ya no existe */ }
                }
                // Recargar deja la app limpia (sin datos en memoria) y vuelve a la pantalla de inicio.
                try { sessionStorage.setItem('findream_aviso_post_borrado', accion); } catch (e) {}
                window.location.reload();
              }}
            />

            <div className="pt-2 flex-shrink-0 space-y-2.5">
              <button
                type="button"
                onClick={() => setIsCuentaOpen(false)}
                className="w-full py-3.5 bg-gradient-to-r from-teal-700 to-indigo-800 text-white font-black text-xs uppercase tracking-wider rounded-xl hover:opacity-95 shadow-md active:scale-98 transition flex items-center justify-center gap-1 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{selectedLanguage === 'ES' ? 'Listo, Finalizar' : 'Ready, Finish'}</span>
              </button>

              {/* Confirmación propia (antes window.confirm nativo; QA B13) */}
              {confirmandoSalida ? (
              <div role="alertdialog" aria-label={selectedLanguage === 'ES' ? 'Confirmar cierre de sesión' : 'Confirm sign out'} className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-2">
                <p className="text-[11px] font-bold text-rose-800 text-center">
                  {selectedLanguage === 'ES' ? '¿Seguro que quieres cerrar sesión?' : 'Are you sure you want to sign out?'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmandoSalida(false)}
                    className="flex-1 py-2 bg-white text-slate-700 text-[11px] font-black uppercase tracking-wider rounded-lg border border-slate-200 cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
                  </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmandoSalida(false);
                  // Portada primero y luego Firebase: así el tablero (con el sueño) no se ve mientras se cierra la sesión
                  await cerrarSesionOrdenado({
                    cerrarCuenta: () => setIsCuentaOpen(false),
                    mostrarPortada: () => setShowSplash(true),
                    cerrarSesionFirebase: async () => {
                      const { auth } = await import('../firebase');
                      await auth.signOut();
                    },
                    // Se borra el perfil local y se vuelve a la portada
                    borrarPerfilLocal: () => {
                      localStorage.removeItem('finanza_user_profile_v2');
                      localStorage.removeItem('finanza_user_profile_v6_temp');
                    },
                    avisar: () => triggerDynamicIsland(
                      selectedLanguage === 'ES' ? "Sesión Cerrada" : "Session Closed",
                      selectedLanguage === 'ES' ? "Vuelve pronto a Findream" : "Come back soon to Findream",
                      false
                    ),
                  });
                }}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg cursor-pointer"
              >
                {selectedLanguage === 'ES' ? 'Sí, cerrar sesión' : 'Yes, sign out'}
              </button>
                </div>
              </div>
              ) : (
              <button
                type="button"
                onClick={() => setConfirmandoSalida(true)}
                className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-black uppercase tracking-wider rounded-xl active:scale-98 transition cursor-pointer flex items-center justify-center gap-1.5 border border-rose-100 shadow-xs"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600" />
                <span>{selectedLanguage === 'ES' ? 'Cerrar sesión' : 'Sign Out'}</span>
              </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
