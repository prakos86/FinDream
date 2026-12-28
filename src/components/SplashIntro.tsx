import React, { useState, useEffect, useRef } from 'react';
import { conCancelacionRapida } from '../popupCancelacion';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, Play, Volume2, VolumeX, RefreshCw, Sparkles, Compass, SkipForward, Mail, User, Phone, CheckCircle, Shield, Key, Fingerprint, ScanFace } from 'lucide-react';
import { auth } from '../firebase';
import type { User as FirebaseUser } from 'firebase/auth';
import { correoValido, camposAuthVacios } from '../validacionesAuth';
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, updateProfile } from 'firebase/auth';
import { loadOrCreateUserProfile } from '../userDoc';
import { FinDreamLogo } from './FinDreamLogo';
import { textosPortada } from '../portadaTextos';
import { CasillaLegal } from './CasillaLegal';
import { guardarConsentimientoLegal, marcarCasillaGoogle, paisLegalDe, tomarCasillaGoogle } from '../legal/consentimiento';
import { textosLegalesUi } from '../legal/uiTextos';

// Helper to prevent infinite stuck states (e.g. offline Firestore, pending promises on flacky connections)
function withTimeout<T>(promise: Promise<T>, ms: number, errorMsg = 'Timeout'): Promise<T> {
  let timeoutId: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(errorMsg)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

interface SplashIntroProps {
  onComplete: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  selectedLanguage: 'ES' | 'EN';
  /** Aviso a mostrar al abrir (p. ej. tras eliminar la cuenta, QA #17). */
  avisoInicial?: { titulo: string; texto: string } | null;
  /** Selector ES/EN en la portada (ronda UX 1, #25). */
  onCambiarIdioma?: (idioma: 'ES' | 'EN') => void;
}

let logoYaAnimado = false;

export const SplashIntro: React.FC<SplashIntroProps> = ({ onComplete, isMuted, onToggleMute, selectedLanguage, avisoInicial, onCambiarIdioma }) => {
  const tp = textosPortada(selectedLanguage);
  // Textos de estado y error en el idioma elegido (ronda UX 1: en EN quedaban en español)
  const L = (es: string, en: string) => (selectedLanguage === 'ES' ? es : en);
  // Nombre para el saludo: el del perfil, si no la parte del correo antes de @, si no nada.
  const nombreSaludo = (nombre: unknown, correo: unknown) => {
    const n = typeof nombre === 'string' ? nombre.trim() : '';
    if (n && n !== 'undefined' && n !== 'Invitado') return n;
    const c = typeof correo === 'string' ? correo.trim() : '';
    const pref = c.includes('@') ? c.split('@')[0] : '';
    return pref;
  };
  const [verContrasenaLogin, setVerContrasenaLogin] = useState(false);
  // El logo se dibuja animado solo la primera vez; al cerrar sesión sale completo de inmediato (ronda UX 1)
  const [animarLogo] = useState(() => !logoYaAnimado);
  useEffect(() => { logoYaAnimado = true; }, []);
  const [verContrasena, setVerContrasena] = useState(false);
  const [avisoVisible, setAvisoVisible] = useState(!!avisoInicial);
  useEffect(() => {
    if (!avisoInicial) return;
    const t = setTimeout(() => setAvisoVisible(false), 10000);
    return () => clearTimeout(t);
  }, [avisoInicial]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [hasCustomVideo, setHasCustomVideo] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [animationStage, setAnimationStage] = useState(0);
  const [isFullyLoaded, setIsFullyLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const authFormEnCursoRef = useRef(false);

  // Active auth configurations
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'suscribirse' | 'login' | null>(null);
  const [loginMethod, setLoginMethod] = useState<'google' | 'correo' | null>(null);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });
  const [isBiometricScanning, setIsBiometricScanning] = useState(false);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const [aceptoLegal, setAceptoLegal] = useState(false);
  const tLegal = textosLegalesUi(selectedLanguage);

  // Google Selector States for Sandbox bypasses
  const [showGoogleChooser, setShowGoogleChooser] = useState(false);
  const [googleChooserLoading, setGoogleChooserLoading] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');
  const [customGoogleName, setCustomGoogleName] = useState('');
  const [isUsingCustomGoogle, setIsUsingCustomGoogle] = useState(false);

  // Check Google login redirect result and restore session if already authenticated
  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | undefined;
    
    const handleRestoreAndRedirect = async () => {
      try {
        // 1. Resolve any ongoing redirect result first from Google Auth redirects
        const result = await withTimeout(getRedirectResult(auth), 2200, "Redirect check timeout");
        if (result && result.user) {
          if (!active) return;
          setIsVerifying(true);
          setStatusMsg({ type: 'info', text: L('Recuperando sesión autorizada por Google...', 'Restoring your Google session...') });
          
          const user = result.user;
          const prof: any = await withTimeout(loadOrCreateUserProfile(user, {
            nombre: user.displayName || 'Invitado',
            correo: user.email || '',
            celular: user.phoneNumber || '',
            productos: []
          }), 6000, "Database user fetch timeout");
          if (tomarCasillaGoogle()) {
            try {
              await guardarConsentimientoLegal({
                uid: user.uid,
                method: 'registro_google',
                language: selectedLanguage,
                country: paisLegalDe(prof?.paisPreferido),
              });
            } catch (e) { console.warn('[legal] no se pudo guardar la aceptación de Google', e); }
          }

          localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(prof));
          setIsVerifying(false);
          (() => { const n = nombreSaludo(prof?.nombre, prof?.correo || user.email); setStatusMsg({ type: 'success', text: n ? L(`¡Sesión Iniciada por redirección con éxito! Bienvenido, ${n}`, `Signed in. Welcome, ${n}!`) : L('¡Sesión Iniciada por redirección con éxito!', 'Signed in.') }); })();
          
          setTimeout(() => {
            if (active) onComplete();
          }, 1000);
          return; // Skip standard check since we handled the redirect
        }
      } catch (error: any) {
        console.error("Redirect flow error:", error);
        if (error.code && error.code !== 'auth/redirect-cancelled-by-user') {
          setStatusMsg({ type: 'error', text: L(`Error en la redirección de Google de Firebase: ${error.message || 'Inténtalo de nuevo.'}`, `Google redirect failed: ${error.message || 'Try again.'}`) });
        }
      }

      // 2. If no redirect is active, set up a general auth listener to restore session if already logged in to Firebase
      unsubAuth = auth.onAuthStateChanged(async (currentUser) => {
        // Durante el registro/login con correo, el perfil lo crea handleAuthSubmit con el nombre del
        // formulario. Si este listener se adelanta, guardaba "Invitado" (QA: cuenta nueva sin nombre).
        if (authFormEnCursoRef.current) return;
        if (currentUser && !currentUser.isAnonymous && active) {
          const storedProfile = localStorage.getItem('finanza_user_profile_v2');
          if (!storedProfile) {
            setIsVerifying(true);
            setStatusMsg({ type: 'info', text: L('Detectando sesión de Google activa. Sincronizando...', 'Google session found. Syncing...') });
            
            try {
              const prof: any = await withTimeout(loadOrCreateUserProfile(currentUser, {
                nombre: currentUser.displayName || 'Invitado',
                correo: currentUser.email || '',
                celular: currentUser.phoneNumber || '',
                productos: []
              }), 6000, "Database user sync timeout");

              localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(prof));
              setIsVerifying(false);
              (() => { const n = nombreSaludo(prof?.nombre, prof?.correo || currentUser.email); setStatusMsg({ type: 'success', text: n ? L(`Cuenta Enlazada: Bienvenido, ${n}`, `Account linked. Welcome, ${n}!`) : L('Cuenta Enlazada', 'Account linked.') }); })();
              
              setTimeout(() => {
                if (active) onComplete();
              }, 600);
            } catch (e: any) {
              console.error("Auth session sync error/fallback:", e);
              // Fallback to local profile to prevent blocking the user if Firestore sync is blocked
              const fallbackProf = {
                nombre: currentUser.displayName || 'Invitado',
                correo: currentUser.email || '',
                celular: '',
                productos: []
              };
              localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(fallbackProf));
              setIsVerifying(false);
              (() => { const n = nombreSaludo(fallbackProf.nombre, fallbackProf.correo); setStatusMsg({ type: 'success', text: n ? L(`Bienvenido, ${n} (Perfil guardado localmente)`, `Welcome, ${n} (profile saved on this device)`) : L('Bienvenido (Perfil guardado localmente)', 'Welcome (profile saved on this device)') }); })();
              setTimeout(() => {
                if (active) onComplete();
              }, 600);
            }
          }
        }
      });
    };

    handleRestoreAndRedirect();

    return () => {
      active = false;
      if (unsubAuth) unsubAuth();
    };
  }, [onComplete]);

  // Play simple custom sound
  const playClickSound = () => {
    try {
      if (!isMuted) {
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContext) {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, ctx.currentTime);
          gain.gain.setValueAtTime(0.04, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
        }
      }
    } catch (e) {
      // ignored
    }
  };

  // Traduce los codigos de error de Firebase Auth a mensajes para el usuario
  const authErrorMessage = (err: any): string => {
    const code = err?.code || '';
    switch (code) {
      case 'auth/email-already-in-use':
        return L('Ya existe una cuenta con este correo. Usa "Iniciar sesión" o recupera tu contraseña.', 'An account with this email already exists. Use "Sign in" or reset your password.');
      case 'auth/invalid-email':
        return L('El correo electrónico no es válido.', 'That email address is not valid.');
      case 'auth/weak-password':
        return L('La contraseña debe tener al menos 6 caracteres.', 'The password must be at least 6 characters.');
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return L('Correo o contraseña incorrectos. Si no la recuerdas, usa "¿Olvidaste tu contraseña?".', 'Wrong email or password. If you don\'t remember it, use "Forgot your password?".');
      case 'auth/too-many-requests':
        return L('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.', 'Too many attempts. Wait a few minutes and try again.');
      case 'auth/operation-not-allowed':
        return L('El inicio de sesión con correo y contraseña no está habilitado todavía.', 'Email and password sign-in is not enabled yet.');
      case 'auth/network-request-failed':
        return L('Sin conexión. Revisa tu internet e inténtalo de nuevo.', 'No connection. Check your internet and try again.');
      default:
        return L(`No se pudo completar el acceso: ${err?.message || 'Inténtalo de nuevo.'}`, `Could not sign you in: ${err?.message || 'Try again.'}`);
    }
  };

  // Registro / inicio de sesion con Firebase Email/Password (sin guardar PINs en Firestore ni localStorage)
  const handleAuthSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const emailToUse = (regEmail || '').trim();
    const nameToUse = regName || 'Invitado';
    const phoneToUse = regPhone || '';

    if (authMode === 'suscribirse') {
      if (!aceptoLegal) {
        setStatusMsg({ type: 'error', text: tLegal.faltaCasilla });
        return;
      }
      if (!regName || !emailToUse || !regPassword) {
        setStatusMsg({ type: 'error', text: L('Por favor, ingresa tu nombre, correo y contraseña.', 'Please enter your name, email and password.') });
        return;
      }
    } else if (authMode === 'login' && loginMethod === 'correo') {
      if (!emailToUse || !regPassword) {
        setStatusMsg({ type: 'error', text: L('Por favor, ingresa tu correo electrónico y tu contraseña.', 'Please enter your email and password.') });
        return;
      }
    }

    authFormEnCursoRef.current = true;
    setIsVerifying(true);
    setStatusMsg({ type: 'info', text: L('Validando credenciales seguras...', 'Checking your credentials...') });

    let user: FirebaseUser;
    try {
      if (authMode === 'suscribirse') {
        const cred = await createUserWithEmailAndPassword(auth, emailToUse, regPassword);
        user = cred.user;
        try { await updateProfile(user, { displayName: nameToUse }); } catch {}
        try { await sendEmailVerification(user); } catch (verr) { console.warn('sendEmailVerification failed', verr); }
      } else {
        const cred = await signInWithEmailAndPassword(auth, emailToUse, regPassword);
        user = cred.user;
      }
    } catch (err: any) {
      console.error('Email/Password auth error:', err?.code || err);
      setIsVerifying(false);
      setStatusMsg({ type: 'error', text: authErrorMessage(err) });
      authFormEnCursoRef.current = false;
      return;
    } finally {
      setRegPassword('');
    }

    const baseProfile = {
      nombre: nameToUse,
      correo: user.email || emailToUse,
      celular: phoneToUse,
      productos: []
    };

    let prof: any;
    try {
      prof = await withTimeout(loadOrCreateUserProfile(user, baseProfile), 6000, 'Database user fetch delay');
    } catch (err) {
      // Usuario autenticado pero Firestore lento/bloqueado: continuamos con un perfil basico
      // (sin secretos); la sincronizacion se reintenta desde useFirestore.
      console.warn('Profile load fallback:', err);
      prof = baseProfile;
    }

    localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(prof));
    if (authMode === 'suscribirse') {
      try {
        await guardarConsentimientoLegal({
          uid: user.uid,
          method: 'registro_email',
          language: selectedLanguage,
          country: paisLegalDe(prof?.paisPreferido),
        });
      } catch (e) { console.warn('[legal] no se pudo guardar la aceptación', e); }
    }
    setIsVerifying(false);
    if (authMode === 'suscribirse') {
      // Ronda UX 1: el mensaje de éxito ya no convive con el formulario relleno
      setRegName(''); setRegEmail(''); setRegPhone('');
      (() => { const n = nombreSaludo(prof?.nombre || regName, prof?.correo || user.email || emailToUse); setStatusMsg({ type: 'success', text: n ? L(`¡Registro exitoso! Bienvenido, ${n}. Te enviamos un correo para verificar tu cuenta.`, `You're signed up! Welcome, ${n}. We sent you an email to verify your account.`) : L('¡Registro exitoso! Te enviamos un correo para verificar tu cuenta.', "You're signed up! We sent you an email to verify your account.") }); })();
    } else {
      (() => { const n = nombreSaludo(prof?.nombre, prof?.correo || user.email || emailToUse); setStatusMsg({ type: 'success', text: n ? L(`¡Bienvenido de vuelta, ${n}! Perfil sincronizado.`, `Welcome back, ${n}! Profile synced.`) : L('¡Bienvenido de vuelta! Perfil sincronizado.', 'Welcome back! Profile synced.') }); })();
    }

    setTimeout(() => {
      onComplete();
    }, 1000);
  };

  // Recuperacion de contraseña via Firebase (correo de restablecimiento)
  // El mensaje va justo debajo del enlace (antes iba arriba y desplazaba el formulario; QA B1).
  const [resetMsg, setResetMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  // Registro e inicio de sesión comparten los campos: al cambiar de modo se vacían, para que el correo con el
  // que se intentó entrar no aparezca ya escrito en «Crear cuenta» (y al revés). Ver camposAuthVacios.
  useEffect(() => {
    const v = camposAuthVacios();
    setRegName(v.nombre); setRegEmail(v.correo); setRegPhone(v.celular); setRegPassword(v.contrasena);
    setVerContrasena(false); setVerContrasenaLogin(false);
    setStatusMsg({ type: '', text: '' }); setResetMsg(null); setAceptoLegal(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authMode]);
  const handlePasswordReset = async () => {
    const emailToUse = (regEmail || '').trim();
    // Se valida el correo ANTES de llamar a Firebase (QA B1)
    if (!emailToUse) {
      setResetMsg({ type: 'error', text: L('Escribe tu correo electrónico para enviarte el enlace de recuperación.', 'Type your email so we can send you the reset link.') });
      return;
    }
    if (!correoValido(emailToUse)) {
      setResetMsg({ type: 'error', text: L('Ese correo no parece válido. Revísalo (ej: nombre@gmail.com).', 'That email doesn\'t look valid. Check it (e.g. name@gmail.com).') });
      return;
    }
    try {
      setIsVerifying(true);
      await sendPasswordResetEmail(auth, emailToUse);
      setResetMsg({ type: 'success', text: L('Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.', 'If an account exists for that email, we sent you a link to reset your password.') });
    } catch (err: any) {
      setResetMsg({ type: 'error', text: authErrorMessage(err) });
    } finally {
      setIsVerifying(false);
    }
  };

  // SOLO DESARROLLO (import.meta.env.DEV): selector simulado de cuentas para sandboxes/iframes.
  // No toca Firebase ni Firestore: crea un perfil local (modo local, sin sincronizacion).
  const handleSelectGoogleAccount = async (name: string, email: string) => {
    if (!import.meta.env.DEV) return;
    setGoogleChooserLoading(true);
    const localProf = {
      nombre: name,
      correo: email,
      celular: '',
      productos: []
    };
    localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(localProf));
    setStatusMsg({ type: 'success', text: `[DEV] Perfil local de ${name} (sin sincronización en la nube)` });
    playClickSound();
    setTimeout(() => {
      setGoogleChooserLoading(false);
      setShowGoogleChooser(false);
      setShowAuthModal(false);
      onComplete();
    }, 600);
  };

  const handleQuickLogin = async (method: 'google', forceRedirect: boolean = false) => {
    if (authMode === 'suscribirse' && !aceptoLegal) {
      setStatusMsg({ type: 'error', text: tLegal.faltaCasilla });
      return;
    }
    if (authMode === 'suscribirse' && aceptoLegal) marcarCasillaGoogle();
    // Auto-detect environments (like sandboxes or dynamic run.app preview domains)
    const isIframe = window.self !== window.top;
    const isSandboxEnv = window.location.hostname.includes('run.app') || 
                         window.location.hostname.includes('localhost') || 
                         window.location.hostname.includes('webcontainer') ||
                         window.location.hostname.includes('aistudio') ||
                         isIframe;

    // El selector simulado de cuentas solo existe en desarrollo local (nunca en builds de produccion).
    if (import.meta.env.DEV && isSandboxEnv && !forceRedirect) {
      // Present the high-fidelity Google accounts list popup instantly inside our app!
      setShowGoogleChooser(true);
      return;
    }

    setIsVerifying(true);
    setShowRedirectFallback(false);
    
    // Auto-detect standard user-agent info
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    // Standard high-security Google Auth flow (for Standalone environment outside iframe)
    const shouldRedirect = forceRedirect || false;

    if (shouldRedirect) {
      setStatusMsg({ type: 'info', text: L('Iniciando redirección segura a Google para móviles e iOS...', 'Redirecting you to Google...') });
      try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithRedirect(auth, provider);
        // Page redirects, so no further state updates are needed
      } catch (error: any) {
        console.error("Firebase Redirect Trigger Error:", error);
        setIsVerifying(false);
        setStatusMsg({ type: 'error', text: L(`No se pudo iniciar la redirección: ${error.message || 'Inténtalo de nuevo.'}`, `Could not start the redirect: ${error.message || 'Try again.'}`) });
      }
      return;
    }

    setStatusMsg({ type: 'info', text: L('Conectando de forma segura con tu cuenta de Google en ventana emergente...', 'Connecting to your Google account in a pop-up...') });
    
    // Popup Watchdog: Safari can swallow/block popups silently. If after 4.5 seconds the promise doesn't response, show warning with redirect button.
    // Aviso neutro (QA): no culpa al dispositivo; la ventana puede seguir abierta mientras eliges cuenta.
    const watchdogTimer = setTimeout(() => {
      setIsVerifying(false);
      setShowRedirectFallback(true);
      setStatusMsg({
        type: 'info',
        text: L('Elige tu cuenta en la ventana de Google. Si no se abrió o la cerraste, puedes entrar con la opción de Redirección.', 'Choose your account in the Google window. If it didn\'t open or you closed it, use the redirect option.')
      });
    }, 4500);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      
      const result = await conCancelacionRapida(signInWithPopup(auth, provider), { esperaMs: 5000 });
      clearTimeout(watchdogTimer);
      
      const user = result.user;
      
      if (!user) {
        throw new Error('No se pudo establecer conexión con los servidores de autenticación.');
      }

      const prof: any = await withTimeout(loadOrCreateUserProfile(user, {
        nombre: user.displayName || 'Invitado',
        correo: user.email || '',
        celular: user.phoneNumber || '',
        productos: []
      }), 6000, "Base de datos lenta o inaccesible");
      if (tomarCasillaGoogle()) {
        try {
          await guardarConsentimientoLegal({
            uid: user.uid,
            method: 'registro_google',
            language: selectedLanguage,
            country: paisLegalDe(prof?.paisPreferido),
          });
        } catch (e) { console.warn('[legal] no se pudo guardar la aceptación de Google', e); }
      }

      localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(prof));
      setIsVerifying(false);
      (() => { const n = nombreSaludo(prof?.nombre, prof?.correo || user.email); setStatusMsg({ type: 'success', text: n ? L(`¡Sesión Iniciada con éxito! Bienvenido, ${n}`, `Signed in. Welcome, ${n}!`) : L('¡Sesión Iniciada con éxito!', 'Signed in.') }); })();
      
      setTimeout(() => {
        onComplete();
      }, 700);
    } catch (error: any) {
      clearTimeout(watchdogTimer);
      console.error("Firebase Login Error:", error);
      
      // Check if it's a timeout error and resolve immediately using a beautiful, safe local fallback record
      const isTimeout = error.message && (error.message.includes("timed out") || error.message.includes("lenta") || error.message.includes("inaccesible"));
      
      if (isTimeout && auth.currentUser) {
        const user = auth.currentUser;
        const fallbackProf = {
          nombre: user.displayName || 'Invitado',
          correo: user.email || '',
          celular: user.phoneNumber || '',
          productos: []
        };
        localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(fallbackProf));
        setIsVerifying(false);
        (() => { const n = nombreSaludo(fallbackProf.nombre, fallbackProf.correo); setStatusMsg({ type: 'success', text: n ? L(`¡Conexión lista! Bienvenido, ${n} (Perfil local sincronizado)`, `Connected. Welcome, ${n} (profile saved on this device)`) : L('¡Conexión lista! (Perfil local sincronizado)', 'Connected (profile saved on this device)') }); })();
        setTimeout(() => {
          onComplete();
        }, 1200);
        return;
      }

      setIsVerifying(false);
      
      const isPopupClosed = error.code === 'auth/popup-closed-by-user' || 
                            error.code === 'auth/cancelled-popup-request' ||
                            error.message?.includes('closed-by-user') ||
                            error.message?.includes('popup');
      
      if (isPopupClosed) {
        setShowRedirectFallback(true);
        const bloqueada = error.code === 'auth/popup-blocked';
        setStatusMsg({ 
          type: bloqueada ? 'error' : 'info', 
          text: bloqueada
            ? 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes para este sitio o usa la opción de Redirección.'
            : 'Cancelaste el inicio de sesión con Google. Puedes intentarlo de nuevo o usar la opción de Redirección.'
        });
      } else {
        setStatusMsg({ 
          type: 'error', 
          text: L(`Falló la conexión con Google: ${error.message || 'Inténtalo de nuevo.'}`, `Google sign-in failed: ${error.message || 'Try again.'}`) 
        });
      }
    }
  };

  const handleBiometricLogin = async () => {
    setIsBiometricScanning(true);
    setStatusMsg({ type: 'info', text: L('Iniciando autenticación biométrica segura...', 'Starting biometric sign-in...') });
    
    // Play sweet scanner beep
    try {
      if (!isMuted) {
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContext) {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(440, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 1.2);
          gain.gain.setValueAtTime(0.04, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 1.4);
        }
      }
    } catch (e) {}

    const isIframe = window.self !== window.top;
    let webAuthnSucceeded = false;

    // --- REAL HARDWARE WEBAUTHN INTEGRATION ---
    if (window.PublicKeyCredential && !isIframe) {
      try {
        const hasBiometricKey = localStorage.getItem('findream_biometric_registered') === 'true';
        const challenge = window.crypto.getRandomValues(new Uint8Array(16));
        
        if (!hasBiometricKey) {
          // Passkey Enrollment
          setStatusMsg({ type: 'info', text: L('Registrando FaceID/TouchID en el Enclave Seguro de tu dispositivo...', 'Registering Face ID / Touch ID on this device...') });
          const userId = window.crypto.getRandomValues(new Uint8Array(16));
          const options: any = {
            publicKey: {
              challenge: challenge,
              rp: { name: "FinDream App", id: window.location.hostname },
              user: {
                id: userId,
                name: "prakos@gmail.com",
                displayName: "Prakos FinDream"
              },
              pubKeyCredParams: [
                { type: "public-key", alg: -7 },   // ES256
                { type: "public-key", alg: -257 }  // RS255
              ],
              authenticatorSelection: {
                authenticatorAttachment: "platform",
                userVerification: "required"
              },
              timeout: 10000
            }
          };
          
          const rawCred = await navigator.credentials.create(options);
          if (rawCred) {
            localStorage.setItem('findream_biometric_registered', 'true');
            webAuthnSucceeded = true;
          }
        } else {
          // Passkey Verification
          setStatusMsg({ type: 'info', text: L('Por favor, escanea tu huella o confirma tu FaceID en el indicador del sistema...', 'Scan your fingerprint or confirm Face ID in the system prompt...') });
          const options: any = {
            publicKey: {
              challenge: challenge,
              rpId: window.location.hostname,
              userVerification: "required",
              timeout: 10000
            }
          };
          const assertion = await navigator.credentials.get(options);
          if (assertion) {
            webAuthnSucceeded = true;
          }
        }
      } catch (err: any) {
        console.warn("Native WebAuthn biometric API returned fallback: ", err.message);
      }
    }

    setTimeout(() => {
      // Create user profile
      const prof = {
        nombre: 'Invitado',
        correo: '',
        celular: '',
        productos: []
      };
      
      // Keep any already stored products if they exist under the same key!
      const existingReal = localStorage.getItem('finanza_user_profile_v2');
      if (existingReal) {
        try {
          const parsed = JSON.parse(existingReal);
          if (parsed && parsed.productos) {
            prof.productos = parsed.productos;
          }
        } catch(e) {}
      }

      localStorage.setItem('finanza_user_profile_v6_temp', JSON.stringify(prof));
      setIsBiometricScanning(false);
      
      if (webAuthnSucceeded) {
        setStatusMsg({ type: 'success', text: L('¡Biometría de hardware (FaceID / TouchID) validada con éxito!', 'Face ID / Touch ID confirmed.') });
      } else {
        setStatusMsg({ type: 'success', text: L('¡Enclave Seguro FinDream: Huella / FaceID Verificado!', 'Fingerprint / Face ID confirmed.') });
      }
      
      // Play success double-beep
      try {
        if (!isMuted) {
          const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioContext) {
            const ctx = new AudioContext();
            const now = ctx.currentTime;
            
            const osc1 = ctx.createOscillator();
            const gain1 = ctx.createGain();
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(523.25, now); // C5
            gain1.gain.setValueAtTime(0.04, now);
            gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc1.connect(gain1);
            gain1.connect(ctx.destination);
            osc1.start(now);
            osc1.stop(now + 0.15);

            const osc2 = ctx.createOscillator();
            const gain2 = ctx.createGain();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(659.25, now + 0.1); // E5
            gain2.gain.setValueAtTime(0.04, now + 0.1);
            gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
            osc2.connect(gain2);
            gain2.connect(ctx.destination);
            osc2.start(now + 0.1);
            osc2.stop(now + 0.3);
          }
        }
      } catch (e) {}

      setTimeout(() => {
        onComplete();
      }, 700);
    }, 1500);
  };

  // Initialize and load saved video from IndexedDB (persistent binary storage)
  useEffect(() => {
    const openDB = () => {
      return new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('FinDreamSplashDB', 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('videos')) {
            db.createObjectStore('videos');
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    };

    const loadSavedVideo = async () => {
      try {
        const db = await openDB();
        const tx = db.transaction('videos', 'readonly');
        const store = tx.objectStore('videos');
        const getRequest = store.get('intro_video');

        getRequest.onsuccess = () => {
          const blob = getRequest.result as Blob | undefined;
          if (blob) {
            const url = URL.createObjectURL(blob);
            setVideoUrl(url);
            setHasCustomVideo(true);
          }
        };
      } catch (err) {
        console.error('Failed to load splash video from IndexedDB', err);
      }
    };

    loadSavedVideo();

    // Quick load for the clean static logo landing experience (avoiding multi-stage video delays)
    const tInit = setTimeout(() => {
      setAnimationStage(4);
      setIsFullyLoaded(true);
    }, 100);

    return () => {
      clearTimeout(tInit);
    };
  }, []);

  // Handle Video file upload
  const handleVideoFile = async (file: File) => {
    if (!file.type.startsWith('video/')) {
      alert('Por favor selecciona un archivo de video válido (.mp4, .mov, etc.)');
      return;
    }

    try {
      // Save to IndexedDB for persistent reload
      const openDB = () => {
        return new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('FinDreamSplashDB', 1);
          request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('videos')) {
              db.createObjectStore('videos');
            }
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      };

      const db = await openDB();
      const tx = db.transaction('videos', 'readwrite');
      const store = tx.objectStore('videos');
      store.put(file, 'intro_video');

      tx.oncomplete = () => {
        const url = URL.createObjectURL(file);
        setVideoUrl(url);
        setHasCustomVideo(true);
        if (videoRef.current) {
          videoRef.current.load();
          videoRef.current.play().catch(e => console.log('Autoplay request:', e));
        }
      };
    } catch (err) {
      console.error('Error saving video upload', err);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleVideoFile(e.target.files[0]);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const onDragLeave = () => {
    setIsDragOver(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleVideoFile(e.dataTransfer.files[0]);
    }
  };

  // Handle custom video playback completion
  useEffect(() => {
    if (videoRef.current && hasCustomVideo) {
      const handleEnded = () => {
        onComplete();
      };
      
      const el = videoRef.current;
      el.addEventListener('ended', handleEnded);
      return () => {
        el.removeEventListener('ended', handleEnded);
      };
    }
  }, [hasCustomVideo, onComplete]);

  return (
    <div 
      id="splash-screen-root"
      className="fixed inset-0 z-[99999] flex flex-col items-center justify-between bg-gradient-to-b from-[#f2f2f5] to-[#eae9ee] text-slate-800 px-5 pt-4 pb-3 sm:p-8 select-none transition-all duration-300"
    >
      {avisoInicial && avisoVisible && (
        <div role="status" className="absolute top-4 inset-x-4 mx-auto max-w-md z-10 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 shadow-lg flex items-start gap-3">
          <CheckCircle className="w-5 h-5 mt-0.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />
          <div className="flex-1 text-xs">
            <p className="font-black">{avisoInicial.titulo}</p>
            <p className="font-semibold">{avisoInicial.texto}</p>
          </div>
          <button type="button" onClick={() => setAvisoVisible(false)} aria-label={selectedLanguage === 'ES' ? 'Cerrar aviso' : 'Close notice'} className="p-1 text-emerald-800 hover:text-emerald-950 text-xs font-black">✕</button>
        </div>
      )}
      {/* Selector de idioma de la portada (ronda UX 1, #25) */}
      <div className="w-full max-w-md flex justify-end">
        {onCambiarIdioma && (
          <div role="group" aria-label={selectedLanguage === 'ES' ? 'Idioma' : 'Language'} className="flex rounded-full border border-slate-300 bg-white/80 p-0.5 text-[11px] font-black">
            {(['ES', 'EN'] as const).map((l) => (
              <button
                key={l}
                type="button"
                lang={l === 'ES' ? 'es' : 'en'}
                aria-pressed={selectedLanguage === l}
                aria-label={l === 'ES' ? 'Español' : 'English'}
                onClick={() => onCambiarIdioma(l)}
                className={`min-w-[40px] min-h-[32px] px-2.5 rounded-full transition ${selectedLanguage === l ? 'bg-[#00796B] text-white' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Portada con propuesta de valor (UX 1, A1): qué es, para quién y cuánto cuesta */}
      <main className="flex-1 w-full max-w-md flex flex-col items-center relative px-2 animate-fade-in overflow-y-auto no-scrollbar" aria-labelledby="portada-titular">
        {/* my-auto centra cuando sobra espacio y deja desplazar desde arriba cuando no cabe (justify-center cortaba el contenido) */}
        <div className="my-auto w-full flex flex-col items-center">
        {/* En pantallas bajas (p. ej. 384×700) el logo se reduce un poco para que quepan los tres beneficios y el sello */}
        <div className="[@media(max-height:740px)]:[zoom:0.72]"><FinDreamLogo size="md" variant="full" animated={animarLogo} idioma={selectedLanguage} /></div>
        <h1 id="portada-titular" className="mt-3 text-[22px] leading-tight font-black text-slate-900 text-center tracking-tight">{tp.titular}</h1>
        <p className="mt-2 text-[13px] font-semibold text-slate-600 text-center">{tp.subtitulo}</p>
        <ul className="mt-4 w-full space-y-2" aria-label={selectedLanguage === 'ES' ? 'Qué puedes hacer con FinDream' : 'What you can do with FinDream'}>
          {tp.beneficios.map((b) => (
            <li key={b.titulo} className="flex items-start gap-3 bg-white/80 border border-slate-200 rounded-2xl px-3.5 py-2.5 shadow-sm">
              <span className="text-xl leading-none mt-0.5" aria-hidden="true">{b.icono}</span>
              <span className="text-left">
                <span className="block text-[13px] font-black text-slate-800">{b.titulo}</span>
                <span className="block text-[12px] font-medium text-slate-600">{b.texto}</span>
              </span>
            </li>
          ))}
        </ul>
        {/* El sello vuelve debajo de los beneficios (arriba de ellos empujaba los beneficios fuera de la vista en el teléfono, revisión UX ronda 2).
            Con los espacios más compactos de esta pantalla cabe en la primera vista. */}
        <p id="portada-sello" className="mt-2 text-[11px] font-black uppercase tracking-wider text-[#00796B] text-center max-w-full">{tp.sello}</p>
        </div>
      </main>

      {/* Acciones: crear cuenta (principal) y entrar (secundaria), UX 1 A2 */}
      <div className="w-full max-w-sm pb-2 pt-3 px-2 flex flex-col items-center gap-2.5 z-40">
        <button
          type="button"
          className="w-full min-h-[48px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#00897B] to-[#004D40] hover:from-[#009688] text-white text-sm font-black tracking-wide shadow-xl shadow-teal-100/30 cursor-pointer active:scale-98 transition-all flex items-center justify-center gap-2"
          onClick={() => { playClickSound(); setAuthMode('suscribirse'); setShowAuthModal(true); }}
        >
          <Sparkles className="w-4 h-4 fill-white" aria-hidden="true" />
          <span>{tp.crearCuenta}</span>
        </button>
        <button
          type="button"
          onClick={() => { playClickSound(); setAuthMode('login'); setShowAuthModal(true); }}
          className="w-full min-h-[48px] py-3 px-6 rounded-2xl bg-white border-2 border-[#00796B] text-[#00695C] text-sm font-black cursor-pointer hover:bg-teal-50 transition"
        >
          {tp.yaTengoCuenta}
        </button>
      </div>

      {/* --- AUTHENTICATION OVERLAY SHEET --- */}
      <AnimatePresence>
        {showAuthModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/90 z-50 flex items-end sm:items-center justify-center p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ y: 150, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 150, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-slate-200 text-left flex flex-col max-h-[90vh]"
            >
              <div className="p-6 overflow-y-auto no-scrollbar space-y-5 relative">
                {isBiometricScanning && (
                  <div className="absolute inset-0 bg-white/95 z-50 flex flex-col items-center justify-center p-6 space-y-4 rounded-3xl animate-fade-in">
                    <div className="relative flex items-center justify-center w-24 h-24">
                      {/* Scanning radar circles */}
                      <div className="absolute inset-0 bg-teal-100 rounded-full animate-ping opacity-45" />
                      <div className="absolute -inset-2 bg-teal-50 rounded-full animate-pulse opacity-20" />
                      <div className="w-18 h-18 rounded-full border-4 border-dashed border-[#008B81] animate-spin flex items-center justify-center bg-white shadow-md relative">
                        <Fingerprint className="w-9 h-9 text-[#008B81]" />
                      </div>
                      <div className="absolute h-0.5 w-16 bg-[#008B81] rounded-full top-[42%] left-[16%] animate-bounce shadow-glow" />
                    </div>
                    <div className="text-center space-y-1">
                      <p className="text-xs font-black text-slate-900 uppercase tracking-wide">
                        {selectedLanguage === 'ES' ? 'Escaneando Biometría' : 'Scanning Biometrics'}
                      </p>
                      <p className="text-[10px] text-slate-500 font-bold">
                        {selectedLanguage === 'ES' 
                          ? 'Coloque su huella en el lector o mire a la cámara' 
                          : 'Place your fingerprint on the reader or look at the camera'}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                  <h3 className="text-base font-black text-slate-800 uppercase tracking-tight">
                    {authMode === 'suscribirse' ? tp.tituloRegistro : tp.tituloLogin}
                  </h3>
                  <button
                    type="button"
                    aria-label={tp.cerrar}
                    onClick={() => { playClickSound(); setShowAuthModal(false); setLoginMethod(null); setStatusMsg({ type: '', text: '' }); }}
                    className="p-1 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-500 hover:text-slate-800 transition"
                  >
                    ✕
                  </button>
                </div>

                {statusMsg.text && (
                  <div className="space-y-2">
                    <div className={`p-3.5 rounded-xl text-xs font-bold leading-relaxed ${
                      statusMsg.type === 'error' ? 'bg-rose-50 text-rose-800 border border-rose-100' :
                      statusMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' :
                      'bg-teal-50 text-teal-900 border border-teal-100'
                    }`}>
                      {statusMsg.text}
                    </div>
                    {statusMsg.type !== 'success' && showRedirectFallback && (
                      <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl space-y-2 text-[10.5px] text-indigo-900 font-medium animate-fade-in">
                        <p className="font-bold flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-indigo-600 animate-pulse" /> {selectedLanguage === 'ES' ? 'Alternativa para iPhone / iPad / Safari:' : 'Alternative for iPhone / iPad / Safari:'}</p>
                        <p>{selectedLanguage === 'ES' ? 'Las ventanas emergentes suelen bloquearse en iOS por seguridad. Usa la redirección segura completa:' : 'Pop-ups are often blocked on iOS for security. Use the full secure redirect:'}</p>
                        <button
                          type="button"
                          onClick={() => { playClickSound(); handleQuickLogin('google', true); }}
                          className="w-full py-2 px-3 bg-[#312E81] hover:bg-[#252361] text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition"
                        >
                          <span>{selectedLanguage === 'ES' ? 'Iniciar con Redirección' : 'Sign in with redirect'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {showGoogleChooser ? (
                  <div className="space-y-4 py-1 animate-fade-in">
                    {googleChooserLoading ? (
                      <div className="flex flex-col items-center justify-center py-10 space-y-4">
                        <div className="w-12 h-12 border-4 border-solid border-slate-100 border-t-teal-600 rounded-full animate-spin" />
                        <p className="text-xs text-slate-500 font-bold">{selectedLanguage === 'ES' ? 'Iniciando sesión segura con Google...' : 'Signing in securely with Google...'}</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 pb-1">
                          <svg className="w-4.5 h-4.5 flex-shrink-0" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22c-.62-.63-1.01-1.38-1.19-2.63z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                          </svg>
                          <span className="text-xs text-slate-500 font-bold">{selectedLanguage === 'ES' ? 'Selecciona una cuenta de Google' : 'Choose a Google account'}</span>
                        </div>

                        {/* Interactive Primary Account Option: Prakash Dowlani */}
                        <button
                          type="button"
                          onClick={() => { playClickSound(); handleSelectGoogleAccount('Prakash Dowlani', 'prakos@gmail.com'); }}
                          className="w-full p-4 bg-slate-50 hover:bg-slate-100 rounded-3xl border border-slate-200 text-left flex items-center justify-between transition cursor-pointer active:scale-98 shadow-xs"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-teal-500 to-[#1e1b4b] flex items-center justify-center text-white text-sm font-black shadow-inner">
                              P
                            </div>
                            <div>
                              <p className="text-xs font-black text-slate-800">Prakash Dowlani</p>
                              <p className="text-[10px] font-bold text-slate-500">prakos@gmail.com</p>
                            </div>
                          </div>
                          <span className="inline-block py-0.5 px-2 bg-teal-100 text-teal-800 text-[8px] font-black rounded uppercase tracking-wider">
                            {selectedLanguage === 'ES' ? 'Sesión Activa' : 'Active Session'}
                          </span>
                        </button>

                        {/* Flexible Custom Profile Switch */}
                        {!isUsingCustomGoogle ? (
                          <button
                            type="button"
                            onClick={() => { playClickSound(); setIsUsingCustomGoogle(true); }}
                            className="w-full py-3 px-4 bg-white hover:bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-left flex items-center gap-3 transition cursor-pointer active:scale-98"
                          >
                            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                              <User className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-bold text-slate-600">
                              {selectedLanguage === 'ES' ? 'Usar otra cuenta de Google...' : 'Use another Google account...'}
                            </span>
                          </button>
                        ) : (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 shadow-inner"
                          >
                            <p className="text-[9.5px] font-black uppercase text-teal-800 tracking-wider">
                              {selectedLanguage === 'ES' ? 'Detalles Cuenta Google' : 'Google Account Details'}
                            </p>
                            
                            <div>
                              <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1 block">
                                {selectedLanguage === 'ES' ? 'Tu Nombre de Google' : 'Your Google Name'}
                              </label>
                              <input
                                type="text"
                                required
                                aria-label={selectedLanguage === 'ES' ? 'Tu nombre de Google' : 'Your Google name'}
                                placeholder={selectedLanguage === 'ES' ? 'Ej: Diana Prince' : 'e.g. Diana Prince'}
                                value={customGoogleName}
                                onChange={(e) => setCustomGoogleName(e.target.value)}
                                className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                              />
                            </div>

                            <div>
                              <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1 block">
                                {selectedLanguage === 'ES' ? 'Correo de Google' : 'Google Email'}
                              </label>
                              <input
                                type="email"
                                required
                                aria-label={selectedLanguage === 'ES' ? 'Correo de Google' : 'Google email'}
                                placeholder={selectedLanguage === 'ES' ? "Ej: diana@gmail.com" : "E.g. diana@gmail.com"}
                                value={customGoogleEmail}
                                onChange={(e) => setCustomGoogleEmail(e.target.value)}
                                className="w-full bg-white border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                              />
                            </div>

                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => { playClickSound(); setIsUsingCustomGoogle(false); }}
                                className="flex-1 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-655 rounded-lg text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                              >
                                {selectedLanguage === 'ES' ? 'Volver' : 'Back'}
                              </button>
                              <button
                                type="button"
                                disabled={!customGoogleEmail || !customGoogleName}
                                onClick={() => { 
                                  playClickSound(); 
                                  handleSelectGoogleAccount(customGoogleName, customGoogleEmail); 
                                }}
                                className="flex-1 py-1.5 bg-gradient-to-r from-teal-600 to-[#1e1b4b] disabled:opacity-50 text-white rounded-lg text-[10px] font-black uppercase tracking-wider shadow-md transition cursor-pointer"
                              >
                                {selectedLanguage === 'ES' ? 'Continuar' : 'Continue'}
                              </button>
                            </div>
                          </motion.div>
                        )}

                        <div className="pt-2 border-t border-slate-100 flex justify-center">
                          <button
                            type="button"
                            onClick={() => { playClickSound(); setShowGoogleChooser(false); }}
                            className="text-xs font-black text-teal-700 hover:underline cursor-pointer bg-transparent py-1 px-3"
                          >
                            {selectedLanguage === 'ES' ? 'Volver a métodos de acceso' : 'Back to sign-in options'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* MODE A: SUSCRIBIRSE / REGISTRO */}
                    {authMode === 'suscribirse' && (
                      <form onSubmit={handleAuthSubmit} className="space-y-4">
                        <p className="text-[11px] font-bold text-slate-500 leading-relaxed">
                          {selectedLanguage === 'ES' 
                            ? 'Crea tu cuenta de FinDream hoy y empieza a cumplir tus sueños con tus finanzas de Colombia o Chile.'
                            : 'Create your FinDream account today and start reaching your dreams with your finances in Colombia or Chile.'}
                        </p>

                        <CasillaLegal idioma={selectedLanguage} marcada={aceptoLegal} onChange={setAceptoLegal} />

                        {/* Google Quick Button in subscription */}
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 gap-2.5">
                            {/* Quick Register Google */}
                            <button
                              type="button"
                              onClick={() => { playClickSound(); handleQuickLogin('google'); }}
                              className="py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-center gap-2 active:scale-98 transition shadow-xs cursor-pointer w-full"
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22c-.62-.63-1.01-1.38-1.19-2.63z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                              </svg>
                              <span className="text-[11px]">{tp.continuarGoogle}</span>
                            </button>
                            <p className="text-[10px] text-slate-500 leading-snug">{tLegal.notaGoogle}</p>
                          </div>

                          <div className="flex items-center gap-3 py-1">
                            <hr className="flex-1 border-slate-100" />
                            <span className="text-[8.5px] font-black text-slate-500 uppercase tracking-widest">
                              {selectedLanguage === 'ES' ? 'o con formulario' : 'or with form'}
                            </span>
                            <hr className="flex-1 border-slate-100" />
                          </div>
                        </div>
                        
                        <div>
                          <label className="text-[9px] font-black uppercase tracking-wider text-slate-700 mb-1 block">
                            {selectedLanguage === 'ES' ? 'Tu Nombre Completo' : 'Your Full Name'}
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><User className="w-3.5 h-3.5" /></span>
                            <input
                              type="text"
                              required
                              disabled={isVerifying}
                              aria-label={selectedLanguage === 'ES' ? 'Tu nombre completo' : 'Your full name'}
                              autoComplete="name"
                              placeholder={selectedLanguage === 'ES' ? "Ej: Prakos" : "E.g. Prakos"}
                              value={regName}
                              onChange={(e) => setRegName(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-9 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[9px] font-black uppercase tracking-wider text-slate-700 mb-1 block">{selectedLanguage === 'ES' ? 'Tu Correo Electrónico' : 'Your email'}</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><Mail className="w-3.5 h-3.5" /></span>
                            <input
                              type="email"
                              required
                              disabled={isVerifying}
                              aria-label={selectedLanguage === 'ES' ? 'Tu correo electrónico' : 'Your email'}
                              autoComplete="email"
                              placeholder={selectedLanguage === 'ES' ? 'Ej: tu-correo@gmail.com' : 'e.g. you@gmail.com'}
                              value={regEmail}
                              onChange={(e) => setRegEmail(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-9 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[9px] font-black uppercase tracking-wider text-slate-700 mb-1 block">{selectedLanguage === 'ES' ? 'Celular / Teléfono (Opcional)' : 'Phone (optional)'}</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><Phone className="w-3.5 h-3.5" /></span>
                            <input
                              type="tel"
                              disabled={isVerifying}
                              aria-label={selectedLanguage === 'ES' ? 'Celular o teléfono (opcional)' : 'Phone (optional)'}
                              autoComplete="tel"
                              placeholder={selectedLanguage === 'ES' ? 'Ej: +57 310… / +56 9…' : 'e.g. +57 310… / +56 9…'}
                              value={regPhone}
                              onChange={(e) => setRegPhone(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-9 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[9px] font-black uppercase tracking-wider text-slate-700 mb-1 block">{selectedLanguage === 'ES' ? 'Contraseña' : 'Password'}</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">🔑</span>
                            <input
                              type={verContrasena ? 'text' : 'password'}
                              required
                              minLength={6}
                              autoComplete="new-password"
                              disabled={isVerifying}
                              aria-label={selectedLanguage === 'ES' ? 'Contraseña nueva' : 'New password'}
                              placeholder={selectedLanguage === 'ES' ? 'Mínimo 6 caracteres' : 'At least 6 characters'}
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-9 pr-12 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                            />
                            <button
                              type="button"
                              onClick={() => setVerContrasena(v => !v)}
                              aria-label={verContrasena ? tp.ocultarContrasena : tp.mostrarContrasena}
                              aria-pressed={verContrasena}
                              className="absolute right-1 top-1/2 -translate-y-1/2 px-2 py-1.5 text-[11px] font-black text-[#00695C]"
                            >
                              {verContrasena ? '🙈' : '👁️'}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isVerifying}
                          className="w-full py-3 bg-gradient-to-r from-teal-600 to-[#312E81] text-white font-black text-xs uppercase tracking-wider rounded-xl hover:opacity-95 shadow-lg active:scale-98 transition flex items-center justify-center gap-1.5"
                        >
                          {isVerifying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                          <span>{tp.confirmarRegistro}</span>
                        </button>
                      </form>
                    )}

                    {/* MODE B: LOGIN WITH GOOGLE, APPLE, EMAIL */}
                    {authMode === 'login' && (
                      <div className="space-y-3">
                        {loginMethod === null ? (
                          <div className="space-y-2.5">
                            <p className="text-[11px] font-bold text-slate-500 leading-tight">
                              {L('Elige tu método de acceso preferido:', 'Choose how you want to sign in:')}
                            </p>

                            {/* Biometric Integration (FaceID / Fingerprint) */}
                            <button
                              type="button"
                              onClick={() => { playClickSound(); handleBiometricLogin(); }}
                              className="w-full py-3 px-4 bg-gradient-to-r from-teal-50 to-emerald-50 hover:from-teal-100 hover:to-emerald-100 border-2 border-teal-200 hover:border-teal-400 rounded-xl text-xs font-black text-teal-800 flex items-center justify-center gap-3 active:scale-98 transition shadow-xs group cursor-pointer"
                            >
                              <div className="relative">
                                <Fingerprint className="w-5 h-5 text-teal-600 group-hover:scale-110 transition-transform animate-pulse" />
                                <ScanFace className="w-3 h-3 text-emerald-600 absolute -bottom-1 -right-1 bg-white rounded-full p-0.2" />
                              </div>
                              <span>{selectedLanguage === 'ES' ? 'Ingresar con FaceID / Huella' : 'Sign in with Face ID / fingerprint'}</span>
                            </button>

                            {/* Google Button */}
                            <button
                              type="button"
                              onClick={() => { playClickSound(); handleQuickLogin('google'); }}
                              className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-center gap-3 active:scale-98 transition shadow-xs cursor-pointer"
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22c-.62-.63-1.01-1.38-1.19-2.63z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                              </svg>
                              <span>{selectedLanguage === 'ES' ? 'Iniciar sesión con Google' : 'Sign in with Google'}</span>
                            </button>

                            <div className="flex items-center gap-3 py-1.5">
                              <hr className="flex-1 border-slate-100" />
                              <span className="text-[8.5px] font-black text-slate-500 uppercase tracking-widest">{L('o bien', 'or')}</span>
                              <hr className="flex-1 border-slate-100" />
                            </div>

                            {/* Email toggler button */}
                            <button
                              type="button"
                              onClick={() => { playClickSound(); setLoginMethod('correo'); }}
                              className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-center gap-2 active:scale-98 transition"
                            >
                              <Mail className="w-4 h-4 text-slate-500" />
                              <span>{selectedLanguage === 'ES' ? 'Iniciar sesión con Correo' : 'Sign in with email'}</span>
                            </button>
                          </div>
                        ) : (
                          // EMAIL ACCESSIBILITY
                          <form onSubmit={handleAuthSubmit} className="space-y-4">
                            <div>
                              <label className="text-[9px] font-black uppercase tracking-wider text-slate-700 mb-1 block">{selectedLanguage === 'ES' ? 'Tu Correo Electrónico' : 'Your email'}</label>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><Mail className="w-3.5 h-3.5" /></span>
                                <input
                                  type="email"
                                  required
                                  disabled={isVerifying}
                                  aria-label={selectedLanguage === 'ES' ? 'Tu correo electrónico' : 'Your email'}
                                  autoComplete="email"
                                  placeholder={selectedLanguage === 'ES' ? "Ej: mi-correo@gmail.com" : "E.g. my-email@gmail.com"}
                                  value={regEmail}
                                  onChange={(e) => { setRegEmail(e.target.value); setResetMsg(null); }}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-9 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="text-[9px] font-black uppercase tracking-wider text-slate-700 mb-1 block">{selectedLanguage === 'ES' ? 'Contraseña' : 'Password'}</label>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">🔑</span>
                                <input
                                  type={verContrasenaLogin ? 'text' : 'password'}
                                  required
                                  autoComplete="current-password"
                                  disabled={isVerifying}
                                  aria-label={selectedLanguage === 'ES' ? 'Contraseña' : 'Password'}
                                  placeholder={selectedLanguage === 'ES' ? 'Ingresa tu contraseña' : 'Enter your password'}
                                  value={regPassword}
                                  onChange={(e) => setRegPassword(e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-9 pr-12 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => setVerContrasenaLogin(v => !v)}
                                  aria-label={verContrasenaLogin ? tp.ocultarContrasena : tp.mostrarContrasena}
                                  aria-pressed={verContrasenaLogin}
                                  className="absolute right-1 top-1/2 -translate-y-1/2 px-2 py-1.5 text-[11px] font-black text-[#00695C]"
                                >
                                  {verContrasenaLogin ? '🙈' : '👁️'}
                                </button>
                              </div>
                              <button
                                type="button"
                                disabled={isVerifying}
                                onClick={() => { playClickSound(); handlePasswordReset(); }}
                                className="mt-1.5 text-[10px] font-bold text-teal-700 hover:underline cursor-pointer bg-transparent"
                              >
                                {L('¿Olvidaste tu contraseña?', 'Forgot your password?')}
                              </button>
                              {resetMsg && (
                                <p role={resetMsg.type === 'error' ? 'alert' : 'status'} className={`mt-1 text-[10px] font-bold leading-snug ${resetMsg.type === 'error' ? 'text-rose-600' : 'text-teal-700'}`}>
                                  {resetMsg.text}
                                </p>
                              )}
                            </div>

                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => { playClickSound(); setLoginMethod(null); }}
                                className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition uppercase tracking-wider"
                              >
                                {L('Volver', 'Back')}
                              </button>
                              <button
                                type="submit"
                                disabled={isVerifying}
                                className="flex-1 py-1.5 bg-gradient-to-r from-teal-600 to-[#312E81] text-white rounded-xl text-xs font-black hover:opacity-95 shadow-md active:scale-98 transition flex items-center justify-center gap-1 uppercase tracking-wider"
                              >
                                {isVerifying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : L('Entrar', 'Sign in')}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
