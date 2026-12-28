/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react'; 
import { hoyLocal, fechaCorta, fechaLegible } from './fechas';
import { enRangoPersonalizado } from './rangoFechas';
import { InputMiles } from './components/InputMiles';
import { InputFecha } from './components/InputFecha';
import { auth, setCachedAccessToken } from './firebase';
import { paisDispositivo, guardarPaisDispositivo, paisCuentaEnCache, guardarPaisCuenta, leerPerfilCuenta, crearCargadorPais, clavePaisCuenta, decidirPaisAlAbrir, ultimoPaisDispositivo, type PaisApp } from './paisCuenta';
import { stripSecrets } from './security';
import { apiFetch } from './apiClient';
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged } from 'firebase/auth';
import { 
  TrendingUp, 
  TrendingDown, 
  Plus, 
  X, 
  Mic, 
  MicOff,
  AudioLines, 
  Home, 
  Utensils, 
  Car, 
  ShoppingBag, 
  Plane, 
  MoreHorizontal, 
  Trash2, 
  Smartphone, 
  Maximize2, 
  Minimize2, 
  Sparkles,
  Volume2,
  VolumeX,
  PlusCircle,
  Clock,
  Trash,
  Check,
  ChevronRight,
  Info,
  Cloud,
  Server,
  Database,
  User,
  CreditCard,
  Send,
  MessageSquare,
  Loader2,
  Globe,
  PieChart,
  Eye,
  EyeOff,
  Zap,
  Search,
  LogOut,
  Fingerprint,
  Shield,
  ShieldCheck,
  ScanFace,
  Heart,
  Scissors,
  Wallet,
  HeartPulse,
  GraduationCap,
  Briefcase,
  Upload,
  Repeat,
  Navigation,
  Inbox
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { extractPdfText, normalizarMonto, spreadsheetToCsv, monedaDePais } from './documentParsing';
import { deduplicarLote, separarDuplicados, inferirFormaPago, formaPagoMasFrecuente, leerCsvMovimientos, categoriasDesdeIA, interpretarTipo, textoResumenLote, formatearMontoImport } from './importacion';

// Se re-exportan para no romper importaciones existentes.
export { extractPdfText, normalizarMonto };
import { Categoria, TipoMovimiento, Transaccion, FiltroTiempo, Sueno, UserProfile, ProductoFinanciero, ChatMessage, Suscripcion, GastoRecurrente, FrecuenciaRecurrente } from './types';
import { useFirestore } from './hooks/useFirestore';
import { useGoogleSheets } from './hooks/useGoogleSheets';
import { ErrorCupoDiario, esErrorCupoDiario, esRespuestaCupoDiario, grupoCupoDiario, grupoDeErrorCupo, mensajeCupoDiario } from './cupoDiarioIA';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import { useExchangeRate } from './hooks/useExchangeRate';
import { useUF } from './hooks/useUF';
import { usePlan } from './hooks/usePlan';
import { BannerPlan, PlanesPantalla, TarjetaCodigo, TarjetaPlan } from './components/PlanesUi';
import { mismosCamposPlan, type CamposPlan } from './planes';
import { textosPlanes } from './planesTextos';
import { ufACLP } from './uf';
import { CATEGORIAS_POR_DEFECTO } from './categorias';
import { categoriaPorPalabras } from './categoriasPalabras';
import { Gmf4x1000 } from './components/Gmf4x1000';
import { Presupuestos, BannerPresupuestos, ToastsPresupuesto, agregarToastsPresupuesto, SEGUNDOS_TOAST_PRESUPUESTO } from './components/Presupuestos';
import { useNotificacionesPresupuesto } from './hooks/useNotificacionesPresupuesto';
import { MENSAJE_ABRIR_BALANCE, limpiarParametroAbrir, pideAbrirBalance } from './notificacionesPresupuesto';
import { CapaAvisos, useAvisoGlobal } from './components/AvisoGlobal';
import {
  eliminarPresupuesto,
  avanzarAlertas,
  guardarPresupuesto,
  olvidarAlertasDe,
  sembrarAlertas,
  type AlertaPresupuesto,
  type EntradaPresupuesto,
  type Presupuesto,
} from './presupuestos';
import { textoPresupuesto } from './presupuestosTextos';
import { fechaLocalISO, debeRegistrarseHoy, crearTransaccionRecurrente, tipoRecurrente } from './recurrentes';
import { separarMovimientosPorPais } from './movimientos';
import { errorActivoPortafolio } from './validaciones';
import { formatearNumero } from './formatoMoneda';
import { formasDePagoPorDefecto, formatearSaldo, progresoGasto, etiquetaFiltro, delPais } from './pais';
import { ChatPanel } from './components/ChatPanel';
import { AvisoIA } from './components/AvisoIA';
import { PantallaAceptacionLegal } from './components/PantallaAceptacionLegal';
import { consentimientoLegalVigente, guardarConsentimientoLegal, leerConsentimientos, paisLegalDe } from './legal/consentimiento';
import { pedirConsentimientoIA } from './legal/iaConsentimiento';
import { guardarIdioma, leerIdiomaGuardado } from './legal/idioma';
import { bloqueoLegalActivo } from './legal/bloqueoLegal';
import { cerrarSesionOrdenado } from './cerrarSesion';
import { TransactionForm } from './components/TransactionForm';
import { SuscripcionesPanel } from './components/SuscripcionesPanel';
import RutaFinanciera from './components/RutaFinanciera';
import PortafolioPanel from './components/PortafolioPanel';
import InsightsPanel from './components/InsightsPanel';
import ProductosPanel from './components/ProductosPanel';
// Carga diferida: ResumenPanel y SuenosPanel traen recharts (~115 kB gzip). La portada no los necesita, así que se
// descargan al abrir su pestaña (la de inicio, Movimientos, los pide en cuanto se monta).
const cargaResumen = crearCargaDiferida(() => import('./components/ResumenPanel'), 'ResumenPanel');
const cargaSuenos = crearCargaDiferida(() => import('./components/SuenosPanel'), 'SuenosPanel');
import { EsqueletoPestana, EsqueletoSuenoDiferido } from './components/EsqueletoPestana';
import { LimiteCargaPantalla, precargarEnReposo, crearCargaDiferida, convienePrecargar, guardarPestanaParaRecarga, tomarPestanaTrasRecarga } from './cargaDiferida';
import { GastosRecurrentes } from './components/GastosRecurrentes';
import { SplashIntro } from './components/SplashIntro';
import { PrimerUso } from './components/PrimerUso';
import { PESTANA_INICIO, PESTANAS_PRINCIPALES, SECCIONES_MOVIMIENTOS, pestanaActivaPrincipal, pantallaReporte, esSeccionDeMovimientos, mostrarTableroConPortada, textosNav, type Pestana } from './navegacion';
import { clavePrimerUso, debeMostrarPrimerUso } from './primerUso';
import { CAMPO_MI_RUTA_VISTA, claveMiRutaVista, decidirPestanaEntrada, documentoTieneDatos, type PestanaEntrada } from './pestanaEntrada';
import { FinDreamLogo } from './components/FinDreamLogo';
import { BarraLateral } from './components/BarraLateral';
import { pedirNuevoRecurrente } from './pedidoRecurrente';
import { ProfileModal } from './components/ProfileModal';
import { BandejaPorConfirmar, useCargaCorreo } from './components/CargaCorreo';
import { traducirFormaPago, traducirCategoria } from './etiquetas';
import { conCantidad, textoLimpiarMovimientos, textoCambioPais } from './textos';

/** Segundos que el globo "Prueba importar tu extracto" queda visible por sesión (QA B8). */
const SEGUNDOS_GLOBO_IMPORTAR = 8;

const TRANSLATIONS = {
  ES: {
    tab_resumen: "Balance",
    tab_sueno: "Sueños",
    tab_insights: "Finn",
    ingresar_movimiento: "Ingresar a Finanzas",
    mi_cuenta: "Mi Cuenta",
    ingresos: "Activos / Ingresos",
    egresos: "Pasivos / Egresos",
    saldo_neto: "Saldo Neto",
    deuda: "Pasivos / Deudas",
    sincronizado: "Sincronizado",
    tipo_filtro: "Filtro",
    no_movimientos: "No hay movimientos registrados",
    presione_mas: "Presiona el botón '+' o 'Demo' para registrar.",
    optimizar_sueno: "Finn",
    consejo_gasto: "Tu mayor gasto registrado es en",
    consejo_ahorro: "Consejo de Ahorro",
    consejo_ahorro_desc: "Al optimizar un 15% en {cat}, sumarás {amount} adicionales al mes directamente a tu sueño, ¡adelantando tu fecha de cumplimiento!",
    nuevo_movimiento: "Nuevo Movimiento",
    dictar_por_voz: "Dictar por Voz (IA)",
    registro_manual: "Registro Manual",
    tipo_flujo: "Tipo de Flujo",
    gasto: "Gasto",
    ingreso: "Ingreso",
    monto_valor: "Monto",
    categoria_gasto: "Categoría de Gasto",
    forma_pago: "Forma de Pago",
    descripcion_opc: "Descripción (Opcional)",
    guardar_movimiento: "Guardar Movimiento",
    datos_basicos: "Datos Básicos",
    nombre_completo: "Nombre Completo",
    correo_electronico: "Correo Electrónico",
    celular_telefono: "Celular / Teléfono",
    bancos_colombianos: "Mis Bancos y Portafolios",
    vincular_pagos: "Vincúlalos para que aparezcan en tu selector de pagos",
    registrar_producto: "Registrar Nuevo Producto",
    banco_co: "Entidad Financiera",
    tipo_producto: "Tipo de Producto",
    alias_opcional: "Alias (Opcional)",
    guardar_producto: "Guardar Producto",
    productos_vigentes: "Productos Actuales",
    finalizar: "Listo, Finalizar",
    habla_libremente: "Habla libremente diciendo 'Registrar gasto de 20 mil en comida'",
    consejo_rapido: "Consejo rápido: di de forma clara el tipo, valor y categoría",
    comenzar_hablar: "Comenzar a hablar",
    detener: "Detener",
    procesando_voz: "Procesando voz con Gemini API...",
    entrar: "Entrar",
    volver: "Volver",
    suscribirse: "Suscribirse",
    iniciar_sesion: "Iniciar Sesión",
    ya_eres_usuario: "¿Ya eres usuario?",
    iniciar_sesion_google: "Iniciar sesión con Google",
    iniciar_sesion_apple: "Iniciar sesión con Apple",
    iniciar_sesion_correo: "Iniciar sesión con Correo",
    demostracion_datos: "Demo (Datos de prueba)",
    // Chatbot Translations:
    ai_insights_title: "Finn",
    ai_insights_subtitle: "Asistente inteligente potenciado por Gemini",
    chat_placeholder: "Pregúntame sobre tus sueños, gastos o consejos...",
    chat_send: "Enviar",
    chat_suggested: "Preguntas Sugeridas:",
    chat_suggest_1: "Revisa mis finanzas",
    chat_suggest_2: "Lograr mi sueño antes",
    chat_suggest_3: "Formas de ahorrar",
    chat_suggest_4: "¿Cómo voy este mes?",
    chat_initial_greeting: "¡Hola! Soy **Finn**, tu asistente personal de FinDream. Puedo analizar tus gastos, tus ingresos y tus sueños. ¿En qué puedo ayudarte hoy?",
    tab_productos: "Tarjetas y cuentas",
    tab_portafolio: "Activos e inversiones",
    tab_suscripciones: "Suscripciones",
    tab_recurrentes: "Recurrentes",
    productos_actuales: "Mis Productos",
    recomendaciones_ai: "Recomendaciones IA",
    sincronizado_ai: "Sincronizado automáticamente con tus gastos",
    sin_productos: "Aún no tienes elementos de portafolio registrados en esta pestaña.",
    costo_mensual: "Costo Mensual",
    beneficios: "Beneficios",
    MI_RUTA: "Mi Ruta",
  },
  EN: {
    tab_resumen: "Balance",
    tab_sueno: "Dreams",
    tab_insights: "Finn",
    ingresar_movimiento: "Enter Finances",
    mi_cuenta: "My Account",
    ingresos: "Assets / Income",
    egresos: "Liabilities / Expenses",
    saldo_neto: "Net Balance",
    deuda: "Liabilities / Debts",
    sincronizado: "Synced",
    tipo_filtro: "Filter",
    no_movimientos: "No recorded transactions",
    presione_mas: "Press the '+' or 'Demo' button to start.",
    optimizar_sueno: "Finn",
    consejo_gasto: "Your largest recorded expense is in",
    consejo_ahorro: "Save Advice",
    consejo_ahorro_desc: "By optimizing 15% in {cat}, you will add an additional {amount} per month directly to your dream, advancing your target date!",
    nuevo_movimiento: "New Transaction",
    dictar_por_voz: "Voice Dictation (AI)",
    registro_manual: "Manual Entry",
    tipo_flujo: "Flow Type",
    gasto: "Expense",
    ingreso: "Income",
    monto_valor: "Amount",
    categoria_gasto: "Expense Category",
    forma_pago: "Payment Method",
    descripcion_opc: "Description (Optional)",
    guardar_movimiento: "Save Transaction",
    datos_basicos: "Basic Info",
    nombre_completo: "Full Name",
    correo_electronico: "Email Address",
    celular_telefono: "Cell / Phone",
    bancos_colombianos: "My Banks & Portfolios",
    vincular_pagos: "Link them to display in your payment selectors",
    registrar_producto: "Register New Product",
    banco_co: "Financial Institution",
    tipo_producto: "Product Type",
    alias_opcional: "Alias (Optional)",
    guardar_producto: "Save Product",
    productos_vigentes: "Active Products",
    finalizar: "Done, Finish",
    habla_libremente: "Speak freely saying 'Record an expense of 20 thousand on food'",
    consejo_rapido: "Quick tip: state clearly the type, value and category",
    comenzar_hablar: "Start Speaking",
    detener: "Stop",
    procesando_voz: "Processing voice with Gemini API...",
    entrar: "Enter",
    volver: "Back",
    suscribirse: "Subscribe",
    iniciar_sesion: "Log In",
    ya_eres_usuario: "Already a user?",
    iniciar_sesion_google: "Log in with Google",
    iniciar_sesion_apple: "Log in with Apple",
    iniciar_sesion_correo: "Log in with Email",
    demostracion_datos: "Demo (Sample Data)",
    // Chatbot Translations:
    ai_insights_title: "Finn",
    ai_insights_subtitle: "Intelligent financial assistant powered by Gemini",
    chat_placeholder: "Ask me about your dreams, expenses or tips...",
    chat_send: "Send",
    chat_suggested: "Suggested Questions:",
    chat_suggest_1: "Review my finances",
    chat_suggest_2: "Reach my dream sooner",
    chat_suggest_3: "Ways to save",
    chat_suggest_4: "How am I doing this month?",
    chat_initial_greeting: "Hello! I am **Finn**, your personal financial assistant from FinDream. I can analyze your expenses, your income and your dreams. How can I assist you today?",
    tab_productos: "Cards & accounts",
    tab_portafolio: "Assets & investments",
    tab_suscripciones: "Subscriptions",
    tab_recurrentes: "Recurring",
    productos_actuales: "My Products",
    recomendaciones_ai: "AI Recommendations",
    sincronizado_ai: "Automatically synced with your expenses",
    sin_productos: "No registered portfolio items yet in this tab.",
    costo_mensual: "Monthly Cost",
    beneficios: "Benefits",
    MI_RUTA: "My Path",
  }
};


// Helper to synthesise iOS haptic/audio feedback using Web Audio API
let _audioCtx: AudioContext | null = null;
const getAudioCtx = (): AudioContext | null => {
  try {
    if (!_audioCtx || _audioCtx.state === 'closed') {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      _audioCtx = new AC();
    }
    return _audioCtx;
  } catch { return null; }
};

const playTone = (type: 'tap' | 'success' | 'delete' | 'voice', isMuted: boolean) => {
  if (isMuted) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    
    if (type === 'tap') {
      // Short click sound
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } else if (type === 'success') {
      // High-pitched double ding (success theme)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc1.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc1.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
      osc2.frequency.setValueAtTime(783.99, ctx.currentTime); // G5
      osc2.frequency.setValueAtTime(1046.50, ctx.currentTime + 0.08); // C6
      
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.25);
      osc2.stop(ctx.currentTime + 0.25);
    } else if (type === 'delete') {
      // Swish / Low drop sound
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } else if (type === 'voice') {
      // Soft ambient alert
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    }
  } catch (error) {
    console.error("Audio synthesiser error", error);
  }
};

// Mapa de respaldo para mostrar color/icono de movimientos con categorias que el usuario ya no tiene
const CATEGORIAS_PREDEFINIDAS: Omit<Categoria, 'monto'>[] = CATEGORIAS_POR_DEFECTO.filter(
  c => !['Mascotas', 'Moda y Estilo'].includes(c.nombre)
);

// Colombia Specific Financial Lists
const COLOMBIAN_BANKS = [
  'Bancolombia',
  'Banco de Bogotá',
  'Davivienda',
  'BBVA Colombia',
  'Banco Falabella',
  'Banco Éxito / Tuya',
  'Nequi',
  'Daviplata',
  'Scotiabank Colpatria',
  'Banco de Occidente',
  'Banco Popular',
  'Banco AV Villas',
  'Nu Colombia (Nubank)',
  'Lulo Bank',
  'RappiPay'
];

const COLOMBIAN_PRODUCTS = [
  'Tarjeta de Crédito',
  'Tarjeta de Débito',
  'Cuenta de Ahorros',
  'Cuenta Corriente',
  'Bolsillo / Cajita de Ahorro',
  'Fondo de Inversión Colectiva (FIC)',
  'Fondo de Pensiones Voluntarias (FPV)',
  'CDT',
  'Crédito de Consumo',
  'Crédito de Libranza',
  'Crédito de Vehículo',
  'Crédito Hipotecario',
  'Leasing Habitacional',
  'Cupo Rotativo / Crediágil'
];

const PRODUCT_TAB_DEBTS_ONLY_CO = [
  'Tarjeta de Crédito',
  'Crédito de Consumo',
  'Crédito de Libranza',
  'Crédito de Vehículo',
  'Crédito Hipotecario',
  'Leasing Habitacional',
  'Cupo Rotativo / Crediágil'
];

const PRODUCT_TAB_DEBTS_ONLY_CL = [
  'Tarjeta de Crédito', 'Crédito de Consumo', 'Crédito Automotriz',
  'Crédito Hipotecario', 'Línea de Crédito', 'Avance en Efectivo'
];

const CHILEAN_BANKS = [
  'BancoEstado',
  'Banco de Chile',
  'Santander Chile',
  'BCI',
  'Scotiabank Chile',
  'Banco Itau Chile',
  'Banco Falabella',
  'Banco Security',
  'Banco BICE',
  'Banco Internacional',
  'Banco Consorcio',
  'Banco Ripley',
  'HSBC Bank Chile',
  'BTG Pactual Chile',
  'Tanner Banco Digital',
  'Scotiabank Azul',
  // No bancarios / digitales
  'Tenpo',
  'Mach',
  'Caja Los Andes'
];

const CHILEAN_PRODUCTS = [
  'Cuenta RUT',
  'Tarjeta CMR Falabella',
  'CAE',
  'Cuenta Corriente BCI',
  'Tenpo',
  'Tarjeta de Crédito',
  'Tarjeta de Débito',
  'Cuenta de Ahorros',
  'Depósito a Plazo',
  'Crédito de Consumo',
  'Crédito Automotriz',
  'Crédito Hipotecario',
  'Fondo Mutuo',
  'APV'
];

const COLOMBIAN_FRANCHISES = [
  'Ninguna / No Aplica',
  'Visa',
  'Mastercard',
  'American Express',
  'Diners Club'
];

const CHILEAN_FRANCHISES = [
  'Ninguna / No Aplica',
  'Visa',
  'Mastercard',
  'American Express',
  'Magna'
];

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
  return mapping[p] || traducirFormaPago(p, lang);
};

const translateFranchise = (f: string, lang: 'ES' | 'EN'): string => {
  if (f === 'Ninguna / No Aplica') {
    return lang === 'ES' ? 'Ninguna / No Aplica' : 'None / Not Applicable';
  }
  return f;
};

const translateCategory = (cat: string, lang: 'ES' | 'EN'): string => traducirCategoria(cat, lang);

interface RecommendedProduct {
  id: string;
  banco: string;
  producto: string;
  costoMensual: string;
  beneficios: string[];
  razon: string;
}

const matchesFilter = (prod: ProductoFinanciero, filter: 'all' | 'debit' | 'credit' | 'credits'): boolean => {
  if (filter === 'all') return true;
  const lowerTipo = (prod.tipo || '').toLowerCase();
  
  if (filter === 'debit') {
    return lowerTipo.includes('débito') || lowerTipo.includes('debito') || lowerTipo.includes('cuenta') || lowerTipo.includes('ahorro') || lowerTipo.includes('corriente') || lowerTipo.includes('fondo') || lowerTipo.includes('bolsillo') || lowerTipo.includes('cajita') || lowerTipo.includes('fic') || lowerTipo.includes('fpv');
  }
  if (filter === 'credit') {
    return lowerTipo.includes('tarjeta de crédito') || lowerTipo.includes('tarjeta de credito') || (lowerTipo.includes('tarjeta') && lowerTipo.includes('crédito')) || (lowerTipo.includes('tarjeta') && lowerTipo.includes('credito'));
  }
  if (filter === 'credits') {
    return (lowerTipo.includes('crédito') || lowerTipo.includes('credito') || lowerTipo.includes('cdt') || lowerTipo.includes('préstamo') || lowerTipo.includes('prestamo') || lowerTipo.includes('hipotecario') || lowerTipo.includes('consumo') || lowerTipo.includes('libranza') || lowerTipo.includes('vehículo') || lowerTipo.includes('vehiculo') || lowerTipo.includes('leasing')) && !lowerTipo.includes('tarjeta');
  }
  return false;
};

const getRecommendedProducts = (
  transacciones: Transaccion[],
  currentProducts: ProductoFinanciero[],
  country: string,
  lang: string
): RecommendedProduct[] => {
  const isEn = lang === 'EN';
  const recs: RecommendedProduct[] = [];
  const currencySuffix = country === 'CL' ? 'CLP' : 'COP';

  if (country === 'CL') {
    // Basic Chilean recommendations
    const hasTenpo = currentProducts.some(p => p.banco.toLowerCase().includes('tenpo'));
    const hasCMR = currentProducts.some(p => p.banco.toLowerCase().includes('falabella'));

    recs.push({
      id: 'rec-1',
      banco: 'Banco Falabella',
      producto: isEn ? 'CMR Credit Card' : 'Tarjeta de Crédito CMR',
      costoMensual: '$0 CLP',
      beneficios: isEn 
        ? ['High CMR points accumulation', 'Exclusive discounts at Falabella & Tottus', '$0 administration fee depending on usage']
        : ['Alta acumulación de CMR Puntos', 'Descuentos exclusivos en Falabella, Tottus, Sodimac', '$0 costo de administración cumpliendo metas de uso'],
      razon: isEn 
        ? 'Great option for everyday shopping and groceries.'
        : 'Excelente para tus compras del día a día y supermercado.'
    });

    if (!hasTenpo) {
      recs.push({
        id: 'rec-2',
        banco: 'Tenpo',
        producto: isEn ? 'Tenpo Prepaid Mastercard' : 'Cuenta y Tarjeta Tenpo Prepago',
        costoMensual: '$0 CLP',
        beneficios: isEn
          ? ['No monthly fees', 'Automatic savings feature', 'Great exchange rate for international purchases']
          : ['Sin costos de mantención', 'Funcionalidad de ahorro automático (Bolsillos)', 'Excelente tipo de cambio para compras internacionales'],
        razon: isEn
          ? 'Perfect for managing digital subscriptions and international purchases.'
          : 'Ideal para gestionar suscripciones digitales y comprar seguro por internet.'
      });
    } else {
      recs.push({
        id: 'rec-2',
        banco: 'Banco de Chile',
        producto: isEn ? 'Digital FAN Account' : 'Cuenta FAN',
        costoMensual: '$0 CLP',
        beneficios: isEn
          ? ['No maintenance costs', 'Access to Banco de Chile benefits', '100% digital onboarding']
          : ['Costo mensual $0', 'Acceso a red de beneficios del Banco de Chile', 'Apertura 100% online en minutos'],
        razon: isEn
          ? 'A great secondary digital account.'
          : 'Una excelente cuenta digital secundaria con buenos descuentos.'
      });
    }
    return recs;
  }

  // Colombian logic
  const hasNequi = currentProducts.some(p => p.banco.toLowerCase().includes('nequi'));
  const hasBancolombia = currentProducts.some(p => p.banco.toLowerCase().includes('bancolombia'));
  const hasDavivienda = currentProducts.some(p => p.banco.toLowerCase().includes('davivienda'));

  // Calculate expenses by category
  const categoryExpenses: Record<string, number> = {};
  transacciones
    .filter(t => t.tipo === 'Gasto')
    .forEach(t => {
      const cat = t.categoria || 'Otros';
      categoryExpenses[cat] = (categoryExpenses[cat] || 0) + t.monto;
    });

  // Find highest category
  let topCategory = '';
  let maxExpense = 0;
  Object.entries(categoryExpenses).forEach(([cat, val]) => {
    if (val > maxExpense) {
      maxExpense = val;
      topCategory = cat;
    }
  });

  // Recommendation 1 based on spending behavior or default
  if (topCategory === 'Alimentación' || topCategory === 'Food') {
    recs.push({
      id: 'rec-1',
      banco: 'Bancolombia',
      producto: isEn ? 'MasterCard Black Dining Credit Card' : 'Tarjeta de Crédito MasterCard Black Gastronómica',
      costoMensual: '$26.000 COP',
      beneficios: isEn 
        ? ['10% cashback on restaurants and delivery', 'No interest for first 3 months', 'Exclusive VIP passes to dining events']
        : ['15% de Cashback en restaurantes y domicilios todos los viernes', 'Acumula doble puntaje para viajes', 'Membresía gratis en apps de envíos favoritos'],
      razon: isEn 
        ? 'Since your top expense is Food, this card maximizes dining cashback.'
        : 'Como tu mayor gasto registrado es Alimentación, esta tarjeta te devolverá más dinero en tus restaurantes.'
    });
  } else if (topCategory === 'Transporte' || topCategory === 'Transport') {
    recs.push({
      id: 'rec-1',
      banco: 'Davivienda',
      producto: isEn ? 'Visa Transmi/Didi Transit Card' : 'Tarjeta Débito Davivienda Transmi-Glow',
      costoMensual: '$0 COP',
      beneficios: isEn
        ? ['Free monthly transit credits', '3% discount on fuel or taxi apps', 'No monthly fee with 2 dynamic payments']
        : ['Pasajes gratis mensuales con TransMilenio', 'Descuento de 4% en gasolineras seleccionadas', 'Sin cuota de manejo si es tu cuenta principal'],
      razon: isEn
        ? 'Based on your Transport expenses, this card offers free transit credits.'
        : 'Dado tu frecuente uso en Transporte, esta alianza optimiza tu movilidad diaria.'
    });
  } else if (topCategory === 'Compras' || topCategory === 'Shopping') {
    recs.push({
      id: 'rec-1',
      banco: 'Scotiabank Colpatria',
      producto: isEn ? 'Visa ShopPro Credit Premium' : 'Tarjeta Scotiabank One Light Shopping',
      costoMensual: '$15.500 COP',
      beneficios: isEn
        ? ['5% off in top department stores', '0% interest installment plans', 'Purchase protection insurance']
        : ['5% de descuento en almacenes de cadena y retail', 'Financiamiento a 0% de interés a 3 cuotas', 'Protección contra robo o daño de compras'],
      razon: isEn
        ? 'Recommended for your high shopping activity, helping you defer costs at 0%.'
        : 'Recomendado por tu alta actividad de Compras, ayudando a diferir sin pagar intereses.'
    });
  } else if (topCategory === 'Viajes' || topCategory === 'Trips') {
    recs.push({
      id: 'rec-1',
      banco: 'BBVA Colombia',
      producto: isEn ? 'Visa Infinite Latam Pass' : 'Tarjeta BBVA Latam Pass Premium',
      costoMensual: '$29.000 COP',
      beneficios: isEn
        ? ['Uncapped miles per USD spent', 'Free access to El Dorado VIP lounge', 'Premium travel cancellation backup']
        : ['Millas ilimitadas por cada dólar en compras', 'Acceso preferencial gratis a salas VIP El Dorado', 'Seguro de viaje con cobertura médica mundial'],
      razon: isEn
        ? 'Recommended for your Travel records, giving you faster access to flights.'
        : 'Recomendada por tus registros de Viajes, permitiendo redimir vuelos gratis rápido.'
    });
  } else if (topCategory === 'Cuidado Personal y Entretenimiento') {
    recs.push({
      id: 'rec-1',
      banco: 'Banco de Bogotá',
      producto: isEn ? 'Visa Play and Wellness Card' : 'Tarjeta Joven Visa Play & Bienestar',
      costoMensual: '$9.900 COP',
      beneficios: isEn
        ? ['2x1 cinema tickets always', '15% discount on spas and wellness centers', 'No handling fee if you are under 28']
        : ['2x1 en salas de cine e invitaciones a conciertos', '15% descuento en gimnasios y spas seleccionados', 'Cero cuota de manejo para menores de 28 años'],
      razon: isEn
        ? 'Since you enjoy personal care & entertainment, this card saves on fun & health.'
        : 'Por tus hábitos de autocuidado y entretenimiento, esta tarjeta reduce tus costos de recreación.'
    });
  } else {
    // Default fallback based on highest expense or general recommendation
    recs.push({
      id: 'rec-1',
      banco: 'Bancolombia',
      producto: isEn ? 'Visa Free Handling Fee Card' : 'Tarjeta de Crédito Libre Bancolombia',
      costoMensual: '$0 COP',
      beneficios: isEn
        ? ['Forever $0 monthly handling fee', 'Ideal for first-time credit building', '1.5% cashback on subscription services']
        : ['Cuota de manejo de por vida de $0 COP', 'Ideal para construir historial crediticio sin deudas', 'Descuento exclusivo en suscripciones de música/streaming'],
      razon: isEn
        ? 'A general-purpose card with zero maintenance cost to build healthy savings.'
        : 'Una tarjeta básica con costo cero de mantenimiento ideal para tu presupuesto actual.'
    });
  }

  // Recommendation 2: Fintech / Digital wallets if not added yet
  if (!hasNequi) {
    recs.push({
      id: 'rec-2',
      banco: 'Nu Colombia (Nubank)',
      producto: isEn ? 'Nu Credit Card' : 'Tarjeta de Crédito Nu',
      costoMensual: '$0 COP',
      beneficios: isEn
        ? ['Zero handling fees for life', 'No international transaction fees', 'Virtual card for safe online shopping']
        : ['Sin cuota de manejo de por vida', 'Sin cobros adicionales por compras internacionales', 'Tarjeta virtual para compras online seguras'],
      razon: isEn
        ? 'Perfect for standardising your credit safely without any hidden costs.'
        : 'Ideal para consolidar compras sin pagar costos fijos mensuales ni cuotas escondidas.'
    });
  } else if (!hasDavivienda && !currentProducts.some(p => p.banco === 'Daviplata')) {
    recs.push({
      id: 'rec-2',
      banco: 'RappiPay',
      producto: isEn ? 'RappiCard Visa' : 'RappiCard Visa',
      costoMensual: '$0 COP',
      beneficios: isEn
        ? ['1% Cashback on all purchases', 'No handling fees', 'Exclusive discounts in Rappi app']
        : ['1% de Cashback real en todas tus compras', 'Cero cuotas de manejo de por vida', 'Descuentos exclusivos y beneficios en Rappi'],
      razon: isEn
        ? 'Great option for earning money back on your daily expenses.'
        : 'Excelente opción si usas delivery y quieres recibir dinero real por cada compra.'
    });
  } else {
    recs.push({
      id: 'rec-2',
      banco: 'Lulo Bank',
      producto: isEn ? 'Lulo Credit' : 'Crédito de Libre Inversión Lulo',
      costoMensual: '$0 COP',
      beneficios: isEn
        ? ['Fixed personalized rate', 'Approval in minutes directly in the app', 'No physical branch visits required']
        : ['Tasa fija personalizada según tu perfil', 'Aprobación en minutos 100% desde la app', 'Sin papeleos ni visitas a sucursales'],
      razon: isEn
        ? 'Highly recommended for consolidating other debts quickly and securely.'
        : 'Recomendada para unificar deudas o capitalizar un consumo rápido a tasas claras.'
    });
  }

  return recs;
};

// Helper to get matching Lucide icon dynamically
const renderCategoriaIcon = (iconName: string, color: string, className = "w-5 h-5") => {
  switch (iconName) {
    case 'Home': return <Home className={className} style={{ color }} />;
    case 'Utensils': return <Utensils className={className} style={{ color }} />;
    case 'Car': return <Car className={className} style={{ color }} />;
    case 'ShoppingBag': return <ShoppingBag className={className} style={{ color }} />;
    case 'Plane': return <Plane className={className} style={{ color }} />;
    case 'Sparkles': return <Sparkles className={className} style={{ color }} />;
    case 'Heart': return <Heart className={className} style={{ color }} />;
    case 'Scissors': return <Scissors className={className} style={{ color }} />;
    case 'HeartPulse': return <HeartPulse className={className} style={{ color }} />;
    case 'Zap': return <Zap className={className} style={{ color }} />;
    case 'GraduationCap': return <GraduationCap className={className} style={{ color }} />;
    default: return <MoreHorizontal className={className} style={{ color }} />;
  }
};

export default function App() {
  // Customizable categories state loaded from localStorage with premium defaults
  const [categorias, setCategorias] = useState<Omit<Categoria, 'monto'>[]>(() => CATEGORIAS_POR_DEFECTO.map(c => ({ ...c })));

  // Explicitly save any changes to categories state
  const saveCategorias = (novas: Omit<Categoria, 'monto'>[]) => {
    setCategorias(novas);
    try {
      pushToFirestore(undefined, undefined, undefined, novas, undefined);
    } catch (e) {}
  };

  // Manage categories panel helper state
  const [showManageCategories, setShowManageCategories] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#008B81');
  const [newCatIcon, setNewCatIcon] = useState('Home');
  const [iconManuallySet, setIconManuallySet] = useState(false);

  // Suggest sensible icon and color automatically based on typed category name
  useEffect(() => {
    const term = newCatName.toLowerCase().trim();
    if (!term) {
      setIconManuallySet(false); // campo vacio: reactivar auto-deteccion
      return;
    }
    if (iconManuallySet) return; // icono elegido a mano: no sobrescribir

    const petKeywords = ['mascota', 'mascotas', 'perro', 'gato', 'animal', 'pet', 'pets', 'dog', 'cat', 'veterinari', 'veterinario', 'veterinaria', 'peludo', 'fiel'];
    const healthKeywords = ['salud', 'medicina', 'farmacia', 'doctor', 'clinica', 'hospital', 'dentista'];
    const foodKeywords = ['comida', 'restaurante', 'alimento', 'cena', 'almuerzo', 'desayuno', 'bocadillo', 'cafe', 'comidas', 'food', 'market', 'supermercado', 'fruta', 'verdura', 'domicilio', 'domicilios'];
    const travelKeywords = ['viaje', 'vuelo', 'avion', 'hotel', 'aeropuerto', 'pasaje', 'viajes', 'turismo', 'travel', 'trip', 'escapada'];
    const carKeywords = ['carro', 'transporte', 'auto', 'moto', 'gasolina', 'uber', 'taxi', 'peaje', 'vehiculo', 'gas', 'car', 'mantenimiento', 'taller', 'repuestos', 'coche', 'combustible', 'bencinera', 'nafta', 'estacionamiento', 'parking', 'lyft', 'cabify', 'beat', 'didi', 'bencina'];
    const shopKeywords = ['compras', 'compra', 'mercado', 'mall', 'shopp', 'shopping', 'regalo', 'regalos', 'tienda', 'retail', 'regalar'];
    const homeKeywords = ['casa', 'arriendo', 'hogar', 'vivienda', 'muebles', 'alquiler', 'luz', 'agua', 'gas', 'servicio', 'servicios', 'home', 'reparaciones'];
    const fashionKeywords = ['moda', 'ropa', 'fashion', 'peluqueria', 'tijeras', 'estilo', 'cortar', 'barbero', 'estilista', 'scissors', 'vestido', 'zapatos', 'corte', 'barba'];
    const sparklesKeywords = ['belleza', 'magia', 'limpieza', 'tecnologia', 'gadget', 'computador', 'diversion', 'ocio', 'entretenimiento', 'suscripcion', 'netflix', 'spotify', 'cine', 'luxury', 'brillo'];

    if (healthKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Heart');
      setNewCatColor('#F43F5E');
    } else if (petKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Heart');
      setNewCatColor('#F43F5E'); // Vibrant Rose-Pink
    } else if (foodKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Utensils');
      setNewCatColor('#F97316'); // Orange
    } else if (travelKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Plane');
      setNewCatColor('#3B82F6'); // Blue
    } else if (carKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Car');
      setNewCatColor('#EF4444'); // Red
    } else if (shopKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('ShoppingBag');
      setNewCatColor('#EC4899'); // Pink
    } else if (homeKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Home');
      setNewCatColor('#8B5A2B'); // Brown
    } else if (fashionKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Scissors');
      setNewCatColor('#9333EA'); // Purple
    } else if (sparklesKeywords.some(kw => term.includes(kw))) {
      setNewCatIcon('Sparkles');
      setNewCatColor('#10B981'); // Emerald
    } else {
      setNewCatIcon('MoreHorizontal');
      setNewCatColor('#6B7280'); // sin coincidencia: icono neutro
    }
  }, [newCatName, iconManuallySet]);

  // Simulator state VS Full Screen State
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [simulatedTime, setSimulatedTime] = useState('09:41');
  const [simulatedBattery] = useState(88);
  const [isMuted, setIsMuted] = useState(false);
  const [showSplash, setShowSplash] = useState(() => {
    try {
      const stored = localStorage.getItem('finanza_user_profile_v2');
      return !stored;
    } catch (e) {
      return true;
    }
  });

  const [user, setUser] = useState<any>(null);
  const [pideAceptacionLegal, setPideAceptacionLegal] = useState(false);
  // Primer uso guiado (UX 1, A3): una vez por usuario, solo cuentas nuevas sin datos.
  // La marca vive en localStorage por uid y en users/{uid}.primerUsoCompletado (otros dispositivos).
  const [primerUsoHecho, setPrimerUsoHecho] = useState<boolean | null>(null);
  useEffect(() => {
    const uid = user && !user.isAnonymous ? user.uid : null;
    if (!uid) { setPrimerUsoHecho(null); return; }
    let local = false;
    try { local = localStorage.getItem(clavePrimerUso(uid)) === 'true'; } catch {}
    if (local) { setPrimerUsoHecho(true); return; }
    let cancelado = false;
    setPrimerUsoHecho(null);
    (async () => {
      try {
        const { doc, getDoc } = await import('firebase/firestore');
        const { db } = await import('./firebase');
        const snap = await getDoc(doc(db, 'users', uid));
        if (!cancelado) setPrimerUsoHecho(Boolean(snap.exists() && snap.data()?.primerUsoCompletado));
      } catch {
        // Sin conexión (o sin poder leer la nube) no se sabe si ya se completó en otro dispositivo: no se abre el
        // primer uso, que antes aparecía encima de la app al abrirla sin conexión (QA PR #56, baja a).
        if (!cancelado) setPrimerUsoHecho(true);
      }
    })();
    return () => { cancelado = true; };
  }, [user?.uid]);
  // Una vez abierto, el asistente se queda hasta terminar o saltarlo (al crear el sueño ya hay datos).
  const [primerUsoActivo, setPrimerUsoActivo] = useState(false);
  const terminarPrimerUso = (irARuta: boolean) => {
    const uid = user?.uid;
    setPrimerUsoHecho(true);
    setPrimerUsoActivo(false);
    if (irARuta) setActiveTab('ruta');
    if (!uid) return;
    try { localStorage.setItem(clavePrimerUso(uid), 'true'); } catch {}
    (async () => {
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        const { db } = await import('./firebase');
        await setDoc(doc(db, 'users', uid), { primerUsoCompletado: true }, { merge: true });
      } catch (e) { console.warn('[primer uso] no se pudo guardar la marca', e); }
    })();
  };

  // Pestaña de entrada según la visita: la primera entrada abre Mi Ruta; desde la siguiente, Movimientos.
  // La marca users/{uid}.miRutaVista se guarda en la cuenta (vale en otros dispositivos) y en localStorage.
  const entradaDecididaRef = useRef<string | null>(null);
  const entradaTocadaRef = useRef(false);
  const pestanaRestauradaRef = useRef(false);
  const marcarMiRutaVista = (uid: string) => {
    try { localStorage.setItem(claveMiRutaVista(uid), 'true'); } catch {}
    (async () => {
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        const { db } = await import('./firebase');
        await setDoc(doc(db, 'users', uid), { [CAMPO_MI_RUTA_VISTA]: true }, { merge: true });
      } catch (e) { console.warn('[entrada] no se pudo guardar la marca', e); }
    })();
  };
  useEffect(() => {
    const uid = user && !user.isAnonymous ? user.uid : null;
    if (!uid) { entradaDecididaRef.current = null; return; }
    if (pestanaRestauradaRef.current) { pestanaRestauradaRef.current = false; entradaDecididaRef.current = uid; return; }
    if (entradaDecididaRef.current === uid) return;
    entradaDecididaRef.current = uid;
    entradaTocadaRef.current = false;
    let vistaLocal = false;
    try { vistaLocal = localStorage.getItem(claveMiRutaVista(uid)) === 'true'; } catch {}
    const enlaceBalance = pideAbrirBalance(window.location.search);
    const aplicar = (destino: PestanaEntrada) => {
      // Si la persona ya tocó una pestaña, o llegó por el enlace de presupuestos, se respeta.
      if (entradaTocadaRef.current || enlaceBalance) return;
      setActiveTab(destino);
    };
    if (vistaLocal) { aplicar('finance'); return; }
    let cancelado = false;
    (async () => {
      try {
        const { doc, getDoc } = await import('firebase/firestore');
        const { db } = await import('./firebase');
        const [u, co, cl] = await Promise.all([
          getDoc(doc(db, 'users', uid)),
          getDoc(doc(db, 'users', uid, 'paises', 'CO')),
          getDoc(doc(db, 'users', uid, 'paises', 'CL')),
        ]);
        if (cancelado) return;
        const perfil = u.exists() ? u.data() : null;
        const destino = decidirPestanaEntrada({
          yaVista: Boolean(perfil?.[CAMPO_MI_RUTA_VISTA]),
          tieneDatos: [perfil, co.exists() ? co.data() : null, cl.exists() ? cl.data() : null].some(documentoTieneDatos),
        });
        aplicar(destino);
        marcarMiRutaVista(uid);
      } catch {
        // Sin nube no se puede saber: se deja Movimientos y no se marca, para decidir en la próxima entrada.
      }
    })();
    return () => {
      cancelado = true;
      // Si se canceló antes de decidir (p. ej. el doble montaje de StrictMode), la próxima ejecución vuelve a decidir.
      if (entradaDecididaRef.current === uid) entradaDecididaRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const [showPluHint, setShowPlusHint] = useState<boolean>(() => {
    try {
      if (localStorage.getItem('findream_plus_hint_dismissed') === 'true') {
        return false;
      }
      const firstOpen = localStorage.getItem('findream_first_open');
      if (!firstOpen) {
        localStorage.setItem('findream_first_open', Date.now().toString());
        return true;
      }
      const diasDesdeApertura = (Date.now() - parseInt(firstOpen)) / (1000 * 60 * 60 * 24);
      return diasDesdeApertura < 3;
    } catch { return false; }
  });
  // El globo se oculta solo tras unos segundos en cada sesión (QA B8: tapaba montos en todas las pantallas)
  useEffect(() => {
    if (!showPluHint) return;
    const t = setTimeout(() => setShowPlusHint(false), SEGUNDOS_GLOBO_IMPORTAR * 1000);
    return () => clearTimeout(t);
  }, [showPluHint]);
  
  // Country & Language config state
  // País por cuenta (ronda UX 1, F1): sin sesión se usa el del dispositivo; con sesión, el de users/{uid}
  const [selectedCountry, setSelectedCountry] = useState<'CO' | 'CL'>(() => {
    const uid = auth.currentUser?.uid;
    return (uid && paisCuentaEnCache(uid)) || paisDispositivo();
  });
  // País por cuenta (ronda QA #28): carga y guardado en src/paisCuenta.ts (crearCargadorPais).
  // Nada se escribe en users/{uid} antes de leer ese perfil, y solo se guarda lo que la persona elige.
  // País por defecto (JAR-31): cambia cada vez que se aplica un país, para reevaluar la pregunta de país cuando llega el perfil.
  const [versionPais, setVersionPais] = useState(0);
  const cargadorPaisRef = useRef<ReturnType<typeof crearCargadorPais> | null>(null);
  if (!cargadorPaisRef.current) {
    cargadorPaisRef.current = crearCargadorPais({
      aplicar: (p) => { setSelectedCountry(p); setVersionPais(v => v + 1); },
      leerPerfil: (uid) => leerPerfilCuenta(uid),
      guardarCuenta: guardarPaisCuenta,
      leerCache: paisCuentaEnCache,
      escribirCache: (uid, p) => { try { localStorage.setItem(clavePaisCuenta(uid), p); } catch { /* sin almacenamiento */ } },
      leerDispositivo: paisDispositivo,
      guardarDispositivo: guardarPaisDispositivo,
      avisar: (msg, e) => console.warn(msg, e),
    });
  }
  const cargadorPais = cargadorPaisRef.current;
  /** Elección explícita de país (cabecera, primer uso, selector): la única que se guarda en la cuenta. */
  const elegirPais = (p: PaisApp) => cargadorPais.elegir(p);
  const [selectedLanguage, setSelectedLanguage] = useState<'ES' | 'EN'>(() => leerIdiomaGuardado());
  useEffect(() => {
    guardarIdioma(selectedLanguage);
    document.documentElement.lang = selectedLanguage === 'EN' ? 'en' : 'es';
  }, [selectedLanguage]);
  const [showCountrySelector, setShowCountrySelector] = useState(false);
  const [hasShownCountrySelector, setHasShownCountrySelector] = useState(false);

  // AI Chat Messages state (preserved across tabs)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // PDF password states
  const [pdfPasswordModalOpen, setPdfPasswordModalOpen] = useState(false);
  const [pdfPasswordInput, setPdfPasswordInput] = useState('');
  const [pdfPasswordResolve, setPdfPasswordResolve] = useState<((val: string) => void) | null>(null);
  const [pdfPasswordReject, setPdfPasswordReject] = useState<((err: any) => void) | null>(null);

  const askPdfPassword = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      setPdfPasswordInput('');
      setPdfPasswordResolve(() => resolve);
      setPdfPasswordReject(() => reject);
      setPdfPasswordModalOpen(true);
    });
  };

  // User profile and Colombia Financial products registry
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const savedTemp = localStorage.getItem('finanza_user_profile_v6_temp');
      if (savedTemp) return stripSecrets(JSON.parse(savedTemp));
      
      const savedReal = localStorage.getItem('finanza_user_profile_v2');
      if (savedReal) return stripSecrets(JSON.parse(savedReal));
    } catch {}

    return {
      nombre: 'Invitado',
      correo: '',
      celular: '',
      productos: [],
      portafolios: []
    };
  });

  // Enforce country configuration only for admin
  const MULTIPAIS_HABILITADO = true;
  const effectiveCountry = selectedCountry;
  const currencySymbol = '$';
  const monedaPais = effectiveCountry === 'CL' ? 'CLP' : 'COP';
  
  const activeBanks = effectiveCountry === 'CL' ? CHILEAN_BANKS : COLOMBIAN_BANKS;
  const activeProducts = effectiveCountry === 'CL' ? PRODUCT_TAB_DEBTS_ONLY_CL : PRODUCT_TAB_DEBTS_ONLY_CO;
  const activeFranchises = effectiveCountry === 'CL' ? CHILEAN_FRANCHISES : COLOMBIAN_FRANCHISES;

  // Translation Function (Dynamic Key Mapping)
  const t = (key: keyof typeof TRANSLATIONS.ES, replaces?: Record<string, string>): string => {
    const lang = selectedLanguage === 'EN' ? 'EN' : 'ES';
    let text = TRANSLATIONS[lang][key] || TRANSLATIONS.ES[key] || '';
    if (replaces) {
      Object.entries(replaces).forEach(([k, v]) => {
        text = text.replace(`{${k}}`, v);
      });
    }
    return text;
  };

  // Currency specific calculations
  const formatCurrency = (val: number): string => {
    const currencySettings: Record<string, { symbol: string; locale: string }> = {
      CO: { symbol: '$', locale: 'es-CO' },
      CL: { symbol: '$', locale: 'es-CL' },
    };
    const { symbol, locale } = currencySettings[effectiveCountry] || { symbol: '$', locale: 'es-CO' };
    // Signo delante del símbolo: "-$45.990" (antes "$-45.990")
    const formatted = Math.abs(val).toLocaleString(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });
    return `${val < 0 ? '-' : ''}${symbol}${formatted}`;
  };

  // Navigation tabs state
  // Movimientos es la pantalla de inicio al entrar o recargar (antes Mi Ruta, UX 1 A5)
  const [activeTab, setActiveTab] = useState<Pestana>(PESTANA_INICIO);
  // Si se recargó porque el código de una pestaña ya no existía, se vuelve a esa pestaña (QA PR #56).
  useLayoutEffect(() => {
    const guardada = tomarPestanaTrasRecarga(['finance', 'cloud']) as Pestana | null;
    if (guardada) {
      // La decisión de pestaña de entrada no debe pisarla al conocer la sesión.
      entradaTocadaRef.current = true;
      pestanaRestauradaRef.current = true;
      setActiveTab(guardada);
    }
  }, []);
  // Precarga en reposo del código de Movimientos y Sueños: solo con sesión iniciada y la portada cerrada, unos segundos
  // después, para no competir con la pantalla de inicio de sesión (QA PR #56, TBT).
  const conSesionReal = Boolean(user && !user.isAnonymous);
  useEffect(() => {
    if (!conSesionReal || showSplash) { setPideAceptacionLegal(false); return; }
    let cancelado = false;
    (async () => {
      try {
        const { legalConsent } = await leerConsentimientos(user.uid);
        if (!cancelado) setPideAceptacionLegal(!consentimientoLegalVigente(legalConsent));
      } catch {
        if (!cancelado) setPideAceptacionLegal(true);
      }
    })();
    return () => { cancelado = true; };
  }, [conSesionReal, showSplash, user?.uid]);
  useEffect(() => {
    if (!conSesionReal || showSplash) return;
    let cancelar = () => {};
    const espera = window.setTimeout(() => {
      if (!convienePrecargar()) return;
      cancelar = precargarEnReposo(() => { cargaResumen.precargar(); cargaSuenos.precargar(); });
    }, 3000);
    return () => { window.clearTimeout(espera); cancelar(); };
  }, [conSesionReal, showSplash]);
  // Pregunta sugerida para Finn al llegar desde el sueño, el Balance o Mi Cuenta (UX 1, M4)
  const [preguntaPrako, setPreguntaPrako] = useState<string | null>(null);
  const abrirPrako = (pregunta?: string) => {
    handleTap();
    setActiveInsightSubTab('asesor');
    setPreguntaPrako(pregunta ?? null);
    setActiveTab('insights');
    document.getElementById('main-scroll-container')?.scrollTo({ top: 0 });
  };
  const tn = textosNav(selectedLanguage);
  
  // Portafolio state
  const [nuevoPortafolio, setNuevoPortafolio] = useState({ nombre: '', valor: '', plataforma: '' });
  const [activeProductSubTab, setActiveProductSubTab] = useState<'actuales' | 'recomendaciones'>('actuales');
  const [activeInsightSubTab, setActiveInsightSubTab] = useState<'asesor' | 'insights'>('asesor');
  // El «+» flotante se oculta mientras el formulario de crear o editar un sueño está abierto (QA qc48-09/18)
  const [formularioSuenoAbierto, setFormularioSuenoAbierto] = useState(false);
  useEffect(() => {
    const revisar = () => setFormularioSuenoAbierto(!!document.querySelector('[data-form-sueno]'));
    revisar();
    const mo = new MutationObserver(revisar);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  const [activeBalanceSubTab, setActiveBalanceSubTab] = useState<'movimientos' | 'recurrentes' | 'cuotas'>('movimientos');
  const [cuotaDetailTx, setCuotaDetailTx] = useState<string | null>(null); // idCuotaPrincipal del modal abierto
  const [expandedMovCuota, setExpandedMovCuota] = useState<string | null>(null); // id de tx expandida en Movimientos
  const [portfolioFilter, setPortfolioFilter] = useState<'all' | 'debit' | 'credit' | 'credits'>('all');
  
  // States for Hidden Product Forms (Toggle with + button)
  const [showAddProductTab, setShowAddProductTab] = useState(false);
  const [showAddProductSettings, setShowAddProductSettings] = useState(false);

  // States for Editing Transaction
  const [editingTransaction, setEditingTransaction] = useState<Transaccion | null>(null);
  const [editingPortafolio, setEditingPortafolio] = useState<any | null>(null);
  const [isSearchingCustomProducts, setIsSearchingCustomProducts] = useState(false);
  const [customProductError, setCustomProductError] = useState<string | null>(null);
  const [customProductRecommendations, setCustomProductRecommendations] = useState<any[]>([]);
  const [customProductQuery, setCustomProductQuery] = useState('');
  const [recommendationMode, setRecommendationMode] = useState<'ai' | 'explore' | 'manual'>('ai');
  // Las recomendaciones de IA vienen en el idioma en que se pidieron: al cambiar de idioma se descartan
  // para no mostrar inglés en ES (QA ronda 2); el usuario las vuelve a pedir en el idioma actual.
  const idiomaRecomendacionesRef = useRef(selectedLanguage);
  useEffect(() => {
    if (idiomaRecomendacionesRef.current === selectedLanguage) return;
    idiomaRecomendacionesRef.current = selectedLanguage;
    setCustomProductRecommendations([]);
    setCustomProductError(null);
  }, [selectedLanguage]);

  const [editPortafolioNombre, setEditPortafolioNombre] = useState('');
  const [editPortafolioValor, setEditPortafolioValor] = useState('');
  const [editPortafolioPlataforma, setEditPortafolioPlataforma] = useState('');

  const [editingProducto, setEditingProducto] = useState<any | null>(null);

  const startEditingProducto = (p: any) => {
    setEditingProducto(p);
    setShowAddProductTab(true);
  };

  const handleSaveEditedProducto = () => {
    if (!editingProducto) return;
    const updated = (userProfile.productos || []).map(p =>
      p.id === editingProducto.id ? { ...editingProducto } : p
    );
    saveUserProfileData({ ...userProfile, productos: updated });
    setEditingProducto(null);
    setShowAddProductTab(false);
    triggerDynamicIsland(
      selectedLanguage === "ES" ? "Producto Actualizado" : "Product Updated",
      `${editingProducto.banco}`,
      true
    );
  };

  // Security Locking / Confirm Identity on start
  // Ya no se guardan PINs/contraseñas en el dispositivo; el bloqueo local queda desactivado
  // y, si se activa, se valida contra Firebase Auth (reautenticacion), nunca en texto plano.
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [lockPasswordInput, setLockPasswordInput] = useState('');
  const [lockIsScanning, setLockIsScanning] = useState(false);
  const [lockStatus, setLockStatus] = useState({ type: '', text: '' });

  // Biometrics enrollment & activation states
  const [isBiometricRegistered, setIsBiometricRegistered] = useState(() => {
    try {
      return localStorage.getItem('findream_biometric_registered') === 'true';
    } catch (e) {
      return false;
    }
  });
  const [isEnrollingBiometrics, setIsEnrollingBiometrics] = useState(false);
  const [biometricEnrollMsg, setBiometricEnrollMsg] = useState({ type: '', text: '' });

  // User profile and Colombia Financial products registry
  const [isCuentaOpen, setIsCuentaOpen] = useState(false);

  // Multiple Dreams (Sueño) persistent configuration
  const [suenos, setSuenos] = useState<Sueno[]>([]);
  const [activeSuenoId, setActiveSuenoId] = useState<string>('');

  // Load States on mount or when splash completes
  useEffect(() => {
    const savedTemp = localStorage.getItem('finanza_user_profile_v6_temp');
    if (savedTemp) {
      try {
        const parsed = JSON.parse(savedTemp);
        setUserProfile(parsed);
        localStorage.setItem('finanza_user_profile_v2', savedTemp);
        localStorage.removeItem('finanza_user_profile_v6_temp');
      } catch (e) {
        console.error(e);
      }
    } else {
      const savedReal = localStorage.getItem('finanza_user_profile_v2');
      if (savedReal) {
        try {
          setUserProfile(JSON.parse(savedReal));
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, [showSplash]);

  // Payment Methods persistent configuration
  const [paymentMethods, setPaymentMethods] = useState<string[]>([
    'Efectivo',
    'Tarjeta de Débito',
    'Tarjeta de Crédito',
    'Transferencia Bancaria'
  ]);

  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          // Sin datos personales en la consola (ronda UX 1, #28)
          setIsAppLocked(false);
          setShowSplash(false);

          const pendingScopes = sessionStorage.getItem('pending_sheets_scopes');
          if (pendingScopes) {
            const credential = GoogleAuthProvider.credentialFromResult(result);
            if (credential?.accessToken) {
              const scopes = JSON.parse(pendingScopes);
              setCachedAccessToken(credential.accessToken, scopes);
              sessionStorage.removeItem('pending_sheets_scopes');
              
              // Trigger sheets import
              setTimeout(() => {
                if (importFromSheetsRef.current) {
                  importFromSheetsRef.current();
                }
              }, 300);
            }
          }
        }
      })
      .catch((error) => {
        console.error('Error de redirect:', error);
        alert('Error al completar el inicio de sesión: ' + error.message);
      });
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      // Al entrar o cambiar de cuenta se carga SU país; al salir, el del dispositivo (ronda UX 1, F1; QA #28)
      cargadorPais.alCambiarSesion(currentUser && !currentUser.isAnonymous ? currentUser.uid : null);
      if (currentUser && !currentUser.isAnonymous) {
        // Sin datos personales en la consola (ronda UX 1, #28)
        setIsAppLocked(false);
      }
    });
    return () => unsub();
  }, []);

  const saveUserProfileData = (updatedRaw: UserProfile) => {
    const updated = stripSecrets(updatedRaw);
    setUserProfile(updated);
    localStorage.setItem('finanza_user_profile_v2', JSON.stringify(updated));
    pushToFirestore(updated, undefined, undefined, undefined, undefined);
  };

  // Migration: Limpiar datos obsoletos de localStorage (Solo una vez por sesión - Point 2)
  useEffect(() => {
    try {
      const isMigrated = sessionStorage.getItem('finanza_v2_migrated');
      if (!isMigrated) {
        localStorage.removeItem('finanza_user_profile_v6_temp');
        localStorage.removeItem('finanza_user_profile_v1');
        localStorage.removeItem('finanza_last_local_update_old');
        sessionStorage.setItem('finanza_v2_migrated', 'true');
      }
    } catch (e) {}
  }, []);

  // Foolproof stable date parser to prevent any UTC/timezone shifting across all regions.
  // We extract YYYY-MM-DD directly and construct a strictly local Date object at 12:00 PM noon.
  const formatSafeDateString = (isoString: string) => {
    if (!isoString) return new Date();
    const match = isoString.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
    }
    // Fallback if string is completely bizarre
    let dateObj = new Date(isoString);
    if (!isoString.includes('T')) {
      dateObj = new Date(isoString + "T12:00:00");
    }
    return dateObj;
  };

  // Create local YYYY-MM-DD string to feed into <input type="date">
  const formatLocalYYYYMMDD = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const normalizarFecha = (fechaStr: string): string => {
    if (!fechaStr || fechaStr.trim() === '') {
      return formatLocalYYYYMMDD(new Date());
    }
    
    // Intentar parsear fecha ISO YYYY-MM-DD
    const isoMatch = fechaStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const year = parseInt(isoMatch[1]);
      const month = isoMatch[2];
      const day = isoMatch[3];
      const today = new Date();
      
      // Si el año es menor al actual, asumir año actual
      if (year < today.getFullYear()) {
        return `${today.getFullYear()}-${month}-${day}`;
      }
      return `${year}-${month}-${day}`;
    }
    
    // Si no es ISO, intentar parsear con parsedate o devolver hoy
    // (Gemini a veces extrae "5 jun" sin año, en ese caso usar hoy)
    return formatLocalYYYYMMDD(new Date());
  };

  const startEditingPortafolio = (p: any) => {
    setEditingPortafolio(p);
    setEditPortafolioNombre(p.nombre);
    setEditPortafolioValor(String(p.valor));
    setEditPortafolioPlataforma(p.plataforma);
  };

  const handleCustomProductSearch = async (queryText: string) => {
    if (!queryText.trim()) return;
    setIsSearchingCustomProducts(true);
    setCustomProductError(null);

    const catTotals: { [category: string]: number } = {};
    (transacciones || []).forEach(t => {
      if (t.tipo !== 'Ingreso') {
        const cat = t.categoria || 'Otros';
        catTotals[cat] = (catTotals[cat] || 0) + (t.monto || 0);
      }
    });
    const top3Categories = Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([cat]) => cat);

    try {
      const response = await apiFetch("/api/gemini/recommend-custom-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: queryText,
          country: effectiveCountry === 'CO' ? 'Colombia' : 'Chile',
          language: selectedLanguage,
          totalActivos,
          totalPasivos,
          topCategorias: top3Categories
        })
      });

      const grupoLimiteRec = await grupoCupoDiario(response, 'auxiliares');
      if (grupoLimiteRec) throw new ErrorCupoDiario(selectedLanguage, grupoLimiteRec);
      if (!response.ok) {
        throw new Error(selectedLanguage === 'ES' ? "No se pudo obtener las recomendaciones de la IA." : "Failed to obtain AI recommendations.");
      }

      const data = await response.json();
      if (data && data.products) {
        setCustomProductRecommendations(data.products);
      } else {
        throw new Error(selectedLanguage === 'ES' ? "Respuesta inválida de la IA." : "Invalid response from AI.");
      }
    } catch (err: any) {
      console.error(err);
      setCustomProductError(esErrorCupoDiario(err) ? `cupo:${grupoDeErrorCupo(err)}` : (err.message || "Ocurrió un error."));
    } finally {
      setIsSearchingCustomProducts(false);
    }
  };



  const handleLinkRecommendedProduct = (rec: RecommendedProduct) => {
    let tipo: any = 'Tarjeta de Crédito';
    const lowerProd = rec.producto.toLowerCase();
    if (lowerProd.includes('cuenta') || lowerProd.includes('ahorro') || lowerProd.includes('débito') || lowerProd.includes('debito')) {
      tipo = 'Cuenta de Ahorros';
    } else if (lowerProd.includes('cdt')) {
      tipo = 'CDT';
    } else if (lowerProd.includes('inversión') || lowerProd.includes('inversion')) {
      tipo = 'Inversión Digital';
    } else if (lowerProd.includes('crédito') || lowerProd.includes('credito') || lowerProd.includes('prestamo') || lowerProd.includes('préstamo')) {
      tipo = 'Crédito de Consumo';
    }

    const newProd: ProductoFinanciero = {
      id: `prod-rec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      banco: rec.banco,
      tipo: tipo,
      alias: rec.producto,
      montoTotal: undefined,
      montoUtilizado: undefined
    };

    const updatedProds = [...(userProfile.productos || []), newProd];
    saveUserProfileData({ ...userProfile, productos: updatedProds });
    playTone('success', isMuted);
    triggerDynamicIsland(
      selectedLanguage === 'ES' ? "Portafolio Agregado" : "Portfolio Added",
      `${rec.banco} • ${rec.producto}`,
      true
    );
  };

  const getMergedPaymentMethods = (): string[] => {
    const defaults = formasDePagoPorDefecto(effectiveCountry);
    if (userProfile.productos && userProfile.productos.length > 0) {
      const bankProducts = userProfile.productos.map(p => {
        const aliasStr = p.alias ? ` (${p.alias})` : '';
        return `${p.banco} - ${p.tipo}${aliasStr}`;
      });
      return Array.from(new Set([...defaults, ...bankProducts]));
    }
    return defaults;
  };

  const getProductUtilizado = (prod: ProductoFinanciero): number => {
    const matchingOptionName = `${prod.banco} - ${prod.tipo}${prod.alias ? ` (${prod.alias})` : ''}`;
    const extraUsed = transacciones.reduce((total, t) => {
      if (t.formaPago === matchingOptionName) {
        if (t.tipo === 'Gasto') {
          return total + t.monto;
        } else if (t.tipo === 'Ingreso') {
          return total - t.monto;
        }
      }
      return total;
    }, 0);
    return Math.max(0, (prod.montoUtilizado || 0) + extraUsed);
  };



  // Initialize chat messages reactively on Language, Dream, or Country changes
  useEffect(() => {
    const actDream = suenos.find(s => s.id === activeSuenoId);
    const dreamName = actDream ? actDream.nombre : (selectedLanguage === 'ES' ? 'tu sueño' : 'your dream');
    const dreamMeta = actDream ? formatCurrency(actDream.meta) : (selectedLanguage === 'ES' ? 'tu sueño' : 'your dream');
    
    const rawGreeting = t('chat_initial_greeting');
    const greeting = rawGreeting
      .replace('{dream}', dreamName)
      .replace('{meta}', dreamMeta);

    
  }, [selectedLanguage, activeSuenoId, suenos, effectiveCountry]);

  // Translate Category name dynamically for display
  const translateCategory = (catName: string): string => {
    if (selectedLanguage === 'EN') {
      switch (catName) {
        case 'Vivienda': return 'Housing';
        case 'Alimentación': return 'Food';
        case 'Transporte': return 'Transport';
        case 'Compras': return 'Shopping';
        case 'Viajes': return 'Trips';
        case 'Cuidado Personal y Entretenimiento': return 'Personal Care & Entertainment';
        case 'Salud': return 'Health';
        case 'Servicios': return 'Utilities';
        case 'Educación': return 'Education';
        case 'Mascotas': return 'Pets';
        case 'Moda y Estilo': return 'Fashion & Style';
        case 'Otros': return 'Others';
        default: return catName;
      }
    }
    return catName;
  };

  // Securely translate bold markings & bullet lists from raw Markdown output
  const renderMarkdownMsg = (rawText: string) => {
    const parts = rawText.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-extrabold text-[#006050] bg-teal-50 px-1 py-0.5 rounded-sm border border-teal-100/30">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={i} className="font-medium">{part}</span>;
    });
  };

  const saveSuenosList = (updated: Sueno[]) => {
    if (!puedeEditarDatos()) return;
    setSuenos(updated);
    pushToFirestore(undefined, undefined, updated, undefined, undefined);
  };

  const handleSelectSueno = (id: string) => {
    setActiveSuenoId(id);
    localStorage.setItem('finanza_suenos_active_id_v2', id);
    playTone('tap', isMuted);
  };

  const handleAddSueno = (nombre: string, meta: number, manualRate: number, usarReal: boolean, metaUF?: number) => {
    const paisMoneda = effectiveCountry === 'CL' ? 'CLP' : 'COP';
    const newSueno: Sueno = {
      id: `sueno-${Date.now()}`,
      nombre,
      meta,
      ahorroManual: manualRate,
      usarReal,
      paisMoneda, // <-- NUEVO
      // Solo Chile: meta definida en UF (meta queda en CLP al valor de la UF de hoy)
      ...(paisMoneda === 'CLP' && metaUF && metaUF > 0 ? { metaUF } : {}),
    };
    const updated = [...suenos, newSueno];
    saveSuenosList(updated);
    setActiveSuenoId(newSueno.id);
    localStorage.setItem('finanza_suenos_active_id_v2', newSueno.id);
    playTone('success', isMuted);
    triggerDynamicIsland((selectedLanguage === 'ES' ? "Nuevo Sueño" : "New dream"), (selectedLanguage === 'ES' ? `"${nombre}" añadido` : `"${nombre}" added`), true);
  };

  // UF oficial (solo se consulta en Chile)
  const { uf: valorUF } = useUF(effectiveCountry === 'CL');

  // Chile: las metas definidas en UF se re-expresan en pesos con el valor vigente de la UF
  // (solo con un valor real de la API o guardado; nunca con el valor de respaldo aproximado).
  useEffect(() => {
    if (!valorUF || valorUF.esRespaldo || effectiveCountry !== 'CL') return;
    let cambio = false;
    const actualizados = suenos.map(s => {
      if (s.paisMoneda !== 'CLP' || !s.metaUF || s.metaUF <= 0) return s;
      const metaCLP = ufACLP(s.metaUF, valorUF.valor);
      if (metaCLP > 0 && metaCLP !== s.meta) {
        cambio = true;
        return { ...s, meta: metaCLP };
      }
      return s;
    });
    if (cambio) saveSuenosList(actualizados);
  }, [valorUF, suenos, effectiveCountry]);

  const handleUpdateSueno = (updatedSueno: Sueno) => {
    const updated = suenos.map(s => s.id === updatedSueno.id ? updatedSueno : s);
    saveSuenosList(updated);
  };

  const handleDeleteSueno = (id: string) => {
    requestConfirmation(
      selectedLanguage === 'ES' ? "Eliminar Sueño" : "Delete Dream",
      selectedLanguage === 'ES' ? "¿Estás seguro de que deseas eliminar este sueño? La planificación asociada se perderá." : "Are you sure you want to delete this dream? Its planning will be lost.",
      () => {
        const filtered = suenos.filter(s => s.id !== id);
        saveSuenosList(filtered);
        if (filtered.length > 0) {
          setActiveSuenoId(filtered[0].id);
          localStorage.setItem('finanza_suenos_active_id_v2', filtered[0].id);
        } else {
          setActiveSuenoId('');
          localStorage.setItem('finanza_suenos_active_id_v2', '');
        }
        playTone('delete', isMuted);
        triggerDynamicIsland((selectedLanguage === 'ES' ? "Sueño eliminado" : "Dream deleted"), (selectedLanguage === 'ES' ? "Se removió de tu lista." : "Removed from your list."), false);
      }
    );
  };

  const savePaymentMethods = (updated: string[]) => {
    setPaymentMethods(updated);
    pushToFirestore(undefined, undefined, undefined, undefined, updated);
  };

  // Core Financial State
  const [transacciones, setTransacciones] = useState<Transaccion[]>([]);
  const [filtroSeleccionado, setFiltroSeleccionado] = useState<FiltroTiempo>("Mes");
  const [busquedaGasto, setBusquedaGasto] = useState<string>('');
  const [rangoInicio, setRangoInicio] = useState<string>(''); // 'YYYY-MM-DD'
  const [rangoFin, setRangoFin] = useState<string>(''); // 'YYYY-MM-DD'
  const [ordenSeleccionado, setOrdenSeleccionado] = useState<'MasReciente' | 'MayorGasto' | 'EnCuotas'>('MasReciente');

  // Duplicate detection state
  const [duplicatesPending, setDuplicatesPending] = useState<Transaccion[]>([]);
  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);
  const [isReviewingDetail, setIsReviewingDetail] = useState(false);
  const [selectedDuplicateIds, setSelectedDuplicateIds] = useState<string[]>([]);
  const [showMixedImportModal, setShowMixedImportModal] = useState(false);
  const [mixedImportState, setMixedImportState] = useState<{
    nuevos: Transaccion[];
    duplicados: Transaccion[];
    totalNuevos: number;
    totalDuplicados: number;
  } | null>(null);
  // Bottom Sheet State
  const [isAddingOpen, setIsAddingOpen] = useState(false);
  const [autoOpenSubModal, setAutoOpenSubModal] = useState(false);
  const [startVoiceOnAdd, setStartVoiceOnAdd] = useState(false);
  // La señal de voz vale solo para la apertura actual: al cerrar el formulario (fondo, «x», guardar) se apaga.
  useEffect(() => { if (!isAddingOpen) setStartVoiceOnAdd(false); }, [isAddingOpen]);
  const [popupInitialChoice, setPopupInitialChoice] = useState<'choice' | 'form' | null>('choice');
  const [prefilledCategory, setPrefilledCategory] = useState<string | null>(null);
  const [initialTransactionForModal, setInitialTransactionForModal] = useState<any | null>(null);

  // Quick Category Add States
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddCategory, setQuickAddCategory] = useState('');
  const [quickAddMonto, setQuickAddMonto] = useState('');
  const [quickAddDescripcion, setQuickAddDescripcion] = useState('');
  const [quickAddFormaPago, setQuickAddFormaPago] = useState('Efectivo');
  const [quickAddFecha, setQuickAddFecha] = useState(() => hoyLocal());

  // Custom iOS Confirm Dialog State (completely bypassing blocked iframe popups)
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: (seleccion?: string) => void;
    // Selector opcional dentro del diálogo (p. ej. forma de pago al importar)
    select?: { label: string; options: string[]; value: string };
    // Vista previa opcional (importación): lista de movimientos que se van a agregar
    vistaPrevia?: { descripcion: string; detalle: string; monto: string; esIngreso: boolean }[];
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const [deleteCuotaDialog, setDeleteCuotaDialog] = useState<{
    isOpen: boolean;
    tx: Transaccion | null;
  }>({
    isOpen: false,
    tx: null,
  });

  const [errorDialog, setErrorDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
  });

  const requestConfirmation = (
    title: string,
    message: string,
    onConfirm: (seleccion?: string) => void,
    select?: { label: string; options: string[]; value: string },
    vistaPrevia?: { descripcion: string; detalle: string; monto: string; esIngreso: boolean }[]
  ) => {
    setConfirmDialog({
      isOpen: true,
      title,
      message,
      select,
      vistaPrevia,
      onConfirm: (seleccion?: string) => {
        onConfirm(seleccion);
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  // Auth Guide helper states
  const [showAuthGuide, setShowAuthGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);


  // Avisos globales (Dynamic Island): estado + temporizador; se pintan en <CapaAvisos />.
  const { aviso: notchAlert, triggerDynamicIsland, cerrar: cerrarAvisoGlobal } = useAvisoGlobal();
  // Cambio de país desde el encabezado: avisa que los datos del otro país siguen guardados (UX 1, M3)
  const cambiarPaisConAviso = (pais: 'CO' | 'CL') => {
    if (pais === selectedCountry) return;
    elegirPais(pais); // elección explícita: se guarda en la cuenta (ronda QA #28)
    const aviso = textoCambioPais(pais, selectedLanguage);
    triggerDynamicIsland(aviso.titulo, aviso.texto, true);
  };

  // Aviso tras "Borrar mis datos" / "Eliminar mi cuenta" (la app recarga al terminar).
  // Tras eliminar la cuenta se ve el splash (encima de los avisos): el mensaje va en el splash (QA #17).
  const [accionPostBorrado] = useState<string | null>(() => {
    try {
      const a = sessionStorage.getItem('findream_aviso_post_borrado');
      sessionStorage.removeItem('findream_aviso_post_borrado');
      return a;
    } catch (e) { return null; }
  });
  const avisoPostBorrado = accionPostBorrado
    ? (accionPostBorrado === 'cuenta'
        ? { titulo: selectedLanguage === 'ES' ? 'Cuenta eliminada' : 'Account deleted', texto: selectedLanguage === 'ES' ? 'Tus datos y tu usuario se borraron.' : 'Your data and login were deleted.' }
        : { titulo: selectedLanguage === 'ES' ? 'Datos borrados' : 'Data deleted', texto: selectedLanguage === 'ES' ? 'Empiezas desde cero.' : 'You are starting from scratch.' })
    : null;
  useEffect(() => {
    const accion = accionPostBorrado;
    if (!accion || showSplash) return;
    const t = setTimeout(() => {
      if (accion === 'cuenta') {
        triggerDynamicIsland(selectedLanguage === 'ES' ? 'Cuenta eliminada' : 'Account deleted', selectedLanguage === 'ES' ? 'Tus datos y tu usuario se borraron.' : 'Your data and login were deleted.', true);
      } else {
        triggerDynamicIsland(selectedLanguage === 'ES' ? 'Datos borrados' : 'Data deleted', selectedLanguage === 'ES' ? 'Empiezas desde cero.' : 'You are starting from scratch.', true);
      }
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Speech Recognition hook states
  const [isUploadingDocument, setIsUploadingDocument] = useState(false);

  // Suscripciones state and persistence handler
  const [suscripciones, setSuscripciones] = useState<Suscripcion[]>([]);
  const saveSuscripcionesList = (updated: Suscripcion[]) => {
    setSuscripciones(updated);
    pushToFirestore(undefined, undefined, undefined, undefined, undefined, updated);
  };

  // Gastos Recurrentes state and persistence handler
  const [gastosRecurrentes, setGastosRecurrentes] = useState<GastoRecurrente[]>([]);
  const saveGastosRecurrentes = (updated: GastoRecurrente[]) => {
    if (!puedeEditarDatos()) return;
    setGastosRecurrentes(updated);
    pushToFirestore(
      undefined, undefined, undefined, undefined,
      undefined, undefined, updated
    );
  };

  // Presupuestos mensuales y alertas (ver src/presupuestos.ts)
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [alertasPresupuesto, setAlertasPresupuesto] = useState<string[]>([]);
  const alertasPresupuestoRef = useRef<string[]>([]);
  const [datosCargados, setDatosCargados] = useState(false);
  // Esqueleto del sueño mientras llegan los datos, pero no para siempre: si la nube no responde en 10 s se muestra el estado vacío
  const [esperaDatosAgotada, setEsperaDatosAgotada] = useState(false);
  useEffect(() => {
    if (datosCargados) { setEsperaDatosAgotada(false); return; }
    const t = setTimeout(() => setEsperaDatosAgotada(true), 10000);
    return () => clearTimeout(t);
  }, [datosCargados]);
  useEffect(() => {
    if (primerUsoActivo || primerUsoHecho !== false || showSplash) return;
    if (debeMostrarPrimerUso({
      conSesion: Boolean(user && !user.isAnonymous),
      datosCargados,
      yaCompletado: false,
      creationTime: user?.metadata?.creationTime,
      cantidadMovimientos: transacciones.length,
      cantidadSuenos: suenos.length,
    })) setPrimerUsoActivo(true);
  }, [primerUsoActivo, primerUsoHecho, showSplash, user, datosCargados, transacciones.length, suenos.length]);
  const [toastsPresupuesto, setToastsPresupuesto] = useState<Array<AlertaPresupuesto & { id: string }>>([]);
  // Notificaciones del sistema para las alertas (opt-in por dispositivo; ver src/notificacionesPresupuesto.ts).

  const { rates, loading: exchangeLoading, convertir } = useExchangeRate();
  const totalSuscripcionesMes = useMemo(() => {
    return (suscripciones || []).reduce((sum, s) => {
      const convertedMonto = convertir(s.monto, s.moneda, effectiveCountry === 'CL' ? 'CLP' : 'COP');
      return sum + (s.frecuencia === "Anual" ? convertedMonto / 12 : convertedMonto);
    }, 0);
  }, [suscripciones, convertir, effectiveCountry]);

  const totalRecurrentesPeriodo = useMemo(() => {
    const monedaActiva = effectiveCountry === 'CL' ? 'CLP' : 'COP';
    const recurrentesActivos = (gastosRecurrentes || []).filter(g =>
      g.activo && tipoRecurrente(g) === 'Gasto' && (!g.paisMoneda || g.paisMoneda === monedaActiva)
    );
    const montoMensual = recurrentesActivos.reduce((sum, g) => sum + Math.abs(g.monto || 0), 0);
    // Escalar segun el filtro activo
    switch (filtroSeleccionado) {
      case 'Dia': return Math.round(montoMensual / 30);
      case 'Semana': return Math.round(montoMensual / 4);
      case 'Mes': return montoMensual;
      case 'Ano': return montoMensual * 12;
      case 'Historico': return montoMensual * 12;
      default: return montoMensual;
    }
  }, [gastosRecurrentes, effectiveCountry, filtroSeleccionado]);

  // Plan de la cuenta (plan, planHasta, codigoCanjeado): lo escribe solo el servidor; aquí se lee de users/{uid}.
  const [planDoc, setPlanDoc] = useState<{ uid: string; campos: CamposPlan } | undefined>(undefined);
  const alLeerPlan = (uid: string, perfil: any) => {
    const campos: CamposPlan = perfil ? { plan: perfil.plan, planHasta: perfil.planHasta, codigoCanjeado: perfil.codigoCanjeado } : {};
    setPlanDoc(prev => (prev && prev.uid === uid && mismosCamposPlan(prev.campos, campos) ? prev : { uid, campos }));
  };
  const [isPlanesOpen, setIsPlanesOpen] = useState(false);

  const { isSyncing, lastSyncedTime, pushToFirestore, isLocalMode, availableCountries, marcarAlertasPendientesPush, detenerSincronizacion } = useFirestore(
    showSplash,
    userProfile, setUserProfile,
    transacciones, setTransacciones,
    suenos, setSuenos,
    categorias, setCategorias,
    paymentMethods, setPaymentMethods,
    suscripciones, setSuscripciones,
    gastosRecurrentes, setGastosRecurrentes,
    triggerDynamicIsland,
    selectedLanguage,
    effectiveCountry,
    setPresupuestos,
    setAlertasPresupuesto,
    setDatosCargados,
    (uid, perfil) => cargadorPais.alLeerPerfil(uid, perfil),
    alLeerPlan
  );

  // Planes APAGADOS por defecto (config/planes.activos en el servidor): acceso completo, sin prueba, sin pantalla de planes
  // y solo el campo del código en Mi Cuenta. Encendidos, el solo lectura (config/planes.soloLectura) se aplica aquí y en las reglas.
  const planUid: string | null = user && !user.isAnonymous ? user.uid : null;
  // Carga automática desde el correo (Beta): apagada por defecto; la preferencia vive en users/{uid}/correoConfig/ajustes.
  const cargaCorreo = useCargaCorreo(planUid);
  const [porConfirmarAbierto, setPorConfirmarAbierto] = useState(false);
  const plan = usePlan({
    uid: planUid,
    camposDoc: planDoc && planDoc.uid === planUid ? planDoc.campos : undefined,
    creacionAuth: user?.metadata?.creationTime ?? null,
  });
  const idiomaPlanes = selectedLanguage === 'EN' ? 'EN' : 'ES';
  /** false (y avisa) cuando el plan terminó y el solo lectura está encendido: no se agregan ni editan movimientos, recurrentes ni sueños. */
  const puedeEditarDatos = (): boolean => {
    if (!plan.estado.bloqueaEscritura) return true;
    const tp = textosPlanes(idiomaPlanes);
    triggerDynamicIsland(tp.avisoBloqueoTitulo, tp.avisoBloqueoTexto, false);
    return false;
  };

  // --- Presupuestos: guardar / eliminar / alertas ---
  const monedaPresupuesto = effectiveCountry === 'CL' ? 'CLP' : 'COP';
  const guardarAlertasPresupuesto = (lista: string[]) => {
    alertasPresupuestoRef.current = lista;
    setAlertasPresupuesto(lista);
  };
  const persistirPresupuestos = (lista: Presupuesto[] | undefined, alertas: string[]) => {
    pushToFirestore(undefined, undefined, undefined, undefined, undefined, undefined, undefined, lista, alertas);
  };

  const handleGuardarPresupuesto = (entrada: EntradaPresupuesto) => {
    const nuevos = guardarPresupuesto(
      presupuestos,
      entrada,
      () => `pre-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    );
    // Al crear o cambiar un límite se reinician sus avisos y se dan por vistos los umbrales que ya se cumplen:
    // solo un gasto nuevo debe disparar una alerta.
    const alertas = sembrarAlertas(
      olvidarAlertasDe(alertasPresupuestoRef.current, entrada.moneda, entrada.categoria),
      nuevos, transacciones, entrada.moneda
    );
    setPresupuestos(nuevos);
    guardarAlertasPresupuesto(alertas);
    persistirPresupuestos(nuevos, alertas);
    playTone('success', isMuted);
  };

  const handleEliminarPresupuesto = (p: Presupuesto) => {
    const nombre = p.categoria === null ? textoPresupuesto(selectedLanguage as 'ES' | 'EN', 'global') : translateCategory(p.categoria);
    requestConfirmation(
      textoPresupuesto(selectedLanguage as 'ES' | 'EN', 'confirmarTitulo'),
      textoPresupuesto(selectedLanguage as 'ES' | 'EN', 'confirmarMensaje', { nombre }),
      () => {
        const nuevos = eliminarPresupuesto(presupuestos, p.id);
        const alertas = olvidarAlertasDe(alertasPresupuestoRef.current, p.moneda, p.categoria);
        setPresupuestos(nuevos);
        guardarAlertasPresupuesto(alertas);
        persistirPresupuestos(nuevos, alertas);
        playTone('delete', isMuted);
      }
    );
  };

  // Debe ir ANTES del efecto de alertas: al cargar datos, ese efecto tiene que ver las alertas ya mostradas
  // que llegaron de Firestore (si no, repetía los avisos de presupuesto en cada recarga; QA M6).
  useEffect(() => { alertasPresupuestoRef.current = alertasPresupuesto; }, [alertasPresupuesto]);

  // Los avisos de presupuesto se cierran solos aunque el componente se vuelva a montar (QA M6).
  const timersToastsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  useEffect(() => {
    const timers = timersToastsRef.current;
    const vivos = new Set(toastsPresupuesto.map(t => t.id));
    for (const t of toastsPresupuesto) {
      if (timers.has(t.id)) continue;
      timers.set(t.id, setTimeout(() => {
        timers.delete(t.id);
        setToastsPresupuesto(prev => prev.filter(x => x.id !== t.id));
      }, SEGUNDOS_TOAST_PRESUPUESTO * 1000));
    }
    for (const [id, timer] of timers) {
      if (!vivos.has(id)) { clearTimeout(timer); timers.delete(id); }
    }
  }, [toastsPresupuesto]);
  useEffect(() => () => { timersToastsRef.current.forEach(clearTimeout); timersToastsRef.current.clear(); }, []);

  // Alertas: cada vez que cambian los gastos o los presupuestos (gasto manual, importado o recurrente).
  // La primera evaluacion tras cargar los datos es silenciosa (solo marca lo que ya estaba cumplido).
  const baseDeAlertasListaRef = useRef<string | null>(null); // moneda cuya primera evaluacion ya paso
  useEffect(() => {
    const listo = datosCargados || isLocalMode === true;
    if (!listo) { baseDeAlertasListaRef.current = null; return; }
    const previas = alertasPresupuestoRef.current;
    const paso = avanzarAlertas(baseDeAlertasListaRef.current === monedaPresupuesto, presupuestos, transacciones, monedaPresupuesto, previas);
    baseDeAlertasListaRef.current = monedaPresupuesto;
    if (paso.mostrar.length > 0) {
      const marca = Date.now();
      setToastsPresupuesto(prev => agregarToastsPresupuesto(prev, paso.mostrar.map(a => ({ ...a, id: `${a.clave}@${marca}` }))));
      playTone('delete', isMuted);
      // Ademas del aviso interno, notificacion del sistema si el usuario la activo y la app no esta a la vista.
      // Lo que no llegue (app en segundo plano sin notificacion local) queda pendiente para el push del servidor.
      void notifPresupuestoRef.current.notificar(paso.mostrar, selectedLanguage === 'EN' ? 'EN' : 'ES', a => ({
        nombreCategoria: a.estado.presupuesto.categoria === null ? undefined : translateCategory(a.estado.presupuesto.categoria),
        ocultar: hideBalances,
      })).then(pendientes => { if (pendientes.length > 0) void marcarAlertasPendientesPush(pendientes); });
    }
    if (paso.guardadas !== previas) {
      guardarAlertasPresupuesto(paso.guardadas);
      persistirPresupuestos(undefined, paso.guardadas); // solo las alertas
    }
  }, [datosCargados, isLocalMode, presupuestos, transacciones, monedaPresupuesto]);


  // Tocar una notificacion de presupuesto abre Balance y baja a la tarjeta de presupuestos.
  // Llega por la URL (app cerrada: /?abrir=balance) o por mensaje del service worker (app ya abierta).
  useEffect(() => {
    const irAPresupuestos = () => {
      setActiveTab('finance');
      setActiveBalanceSubTab('movimientos');
      let intentos = 0;
      const buscar = () => {
        const el = document.getElementById('presupuestos');
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
        if (++intentos < 20) setTimeout(buscar, 250);
      };
      setTimeout(buscar, 150);
    };
    if (pideAbrirBalance(window.location.search)) {
      irAPresupuestos();
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${limpiarParametroAbrir(window.location.search)}${window.location.hash}`);
      } catch { /* sin history API */ }
    }
    if (!('serviceWorker' in navigator)) return;
    const alMensaje = (ev: MessageEvent) => { if (ev.data?.type === MENSAJE_ABRIR_BALANCE) irAPresupuestos(); };
    navigator.serviceWorker.addEventListener('message', alMensaje);
    return () => navigator.serviceWorker.removeEventListener('message', alMensaje);
  }, []);

  useEffect(() => {
    if (!showSplash && availableCountries) {
      if (availableCountries.length > 1 && !hasShownCountrySelector) {
        // País por defecto (JAR-31): se entra directo al país por defecto; solo se pregunta si no hay ninguno conocido.
        const conSesion = Boolean(user && !user.isAnonymous);
        const { cargado, origen } = cargadorPais.estado();
        const decision = decidirPaisAlAbrir({ conSesion, paisesConDatos: availableCountries.length, cargado, origen, ultimoDispositivo: ultimoPaisDispositivo() });
        if (decision === 'esperar') return;
        setHasShownCountrySelector(true);
        if (decision === 'preguntar') setShowCountrySelector(true);
        else if (decision === 'usar-ultimo-y-guardar') elegirPais(selectedCountry);
      } else if (availableCountries.length === 1) {
        const singleCountry = availableCountries[0];
        // El país guardado o elegido en la cuenta manda sobre la subcolección paises/ (ronda QA #28)
        const { origen } = cargadorPais.estado();
        if (origen === 'perfil' || origen === 'eleccion') return;
        if (selectedCountry !== singleCountry) {
          setSelectedCountry(singleCountry);
        }
      }
    }
  }, [availableCountries, showSplash, hasShownCountrySelector, selectedCountry, user, versionPais]);

  // C2 — Auto-registro diario
  useEffect(() => {
    const user = auth.currentUser;
    // Con el plan terminado y el solo lectura encendido no se registra nada solo.
    if (showSplash || !user || plan.estado.bloqueaEscritura) return;
    const hoy = new Date();
    const fechaHoyISO = fechaLocalISO(hoy);
    const monedaActiva = effectiveCountry === 'CL' ? 'CLP' : 'COP';
    const nuevasTx: Transaccion[] = [];
    const gastosActualizados = gastosRecurrentes.map(g => {
      // Solo procesar si: activo + autoRegistrar + mismo pais
      // + dia de pago coincide (30/31 = fin de mes) + no registrado hoy ya
      if (!debeRegistrarseHoy(g, hoy, monedaActiva)) return g;
      // Crear la transaccion automaticamente (gasto o ingreso)
      const nuevaTx = crearTransaccionRecurrente(g, fechaHoyISO);
      // Evitar duplicados si el registro ya existe pero el recurrente no quedo marcado
      if (transacciones.some(t => t.id === nuevaTx.id)) return { ...g, ultimoRegistro: fechaHoyISO };
      nuevasTx.push(nuevaTx);

      // Trigger user push/PWA notification if enabled
      if (g.notificacionActiva && typeof Notification !== 'undefined') {
        if (Notification.permission === 'granted') {
          try {
            new Notification(
              tipoRecurrente(g) === 'Ingreso'
                ? (selectedLanguage === 'ES' ? 'Ingreso Recurrente Registrado' : 'Recurring Income Registered')
                : (selectedLanguage === 'ES' ? 'Gasto Recurrente Registrado' : 'Recurring Expense Registered'), {
              body: selectedLanguage === 'ES'
                ? `Se registró automáticamente: ${g.nombre} por $${g.monto.toLocaleString('es-CO')}`
                : `Automatically registered: ${g.nombre} for $${g.monto.toLocaleString('es-CO')}`,
            });
          } catch (e) {
            console.warn("Browser notification blocked:", e);
          }
        }
      }

      return { ...g, ultimoRegistro: fechaHoyISO };
    });
    if (nuevasTx.length > 0) {
      const txActualizadas = [...transacciones, ...nuevasTx];
      setTransacciones(txActualizadas);
      pushToFirestore(undefined, txActualizadas);
      saveGastosRecurrentes(gastosActualizados);
      triggerDynamicIsland(
        selectedLanguage === 'ES'
          ? `Se registraron ${nuevasTx.length} movimiento(s) recurrente(s) automáticamente`
          : `Automatically registered ${nuevasTx.length} recurring transaction(s)`,
        selectedLanguage === 'ES'
          ? `Se han creado los registros en tu balance`
          : `They have been registered in your balance`,
        true
      );
    }
  }, [showSplash, effectiveCountry, gastosRecurrentes, selectedLanguage, plan.estado.bloqueaEscritura]);

  // Handlers



  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [hideBalances, setHideBalances] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('finanza_hide_balances_v2');
      // Cifras visibles por defecto (UX 1, A3/M5); ocultarlas es una opción que se recuerda.
      return stored !== null ? stored === 'true' : false;
    } catch (e) {
      return false;
    }
  });

  // Notificaciones del sistema para las alertas (opt-in por dispositivo; ver src/notificacionesPresupuesto.ts
  // y src/pushServidor.ts para las que llegan con la app cerrada).
  const notifPresupuesto = useNotificacionesPresupuesto(user?.uid, {
    idioma: selectedLanguage === 'EN' ? 'EN' : 'ES',
    ocultarMontos: hideBalances,
  });
  const notifPresupuestoRef = useRef(notifPresupuesto);
  notifPresupuestoRef.current = notifPresupuesto;

  useEffect(() => {
    try {
      localStorage.setItem('finanza_hide_balances_v2', String(hideBalances));
    } catch (e) {}
  }, [hideBalances]);

  const triggerDuplicatesModal = (dups: Transaccion[]) => {
    setDuplicatesPending(dups);
    setSelectedDuplicateIds([]);
    setIsReviewingDetail(false);
    setShowDuplicatesModal(true);
  };

  const handleMixedImportAddAll = () => {
    if (!mixedImportState) return;
    const allToAdd = [...mixedImportState.nuevos, ...mixedImportState.duplicados];
    saveTransacciones([...allToAdd, ...transacciones]);
    triggerDynamicIsland(
      selectedLanguage === 'ES' ? 'Completado' : 'Done',
      selectedLanguage === 'ES'
        ? `Se ${allToAdd.length === 1 ? 'agregó' : 'agregaron'} ${conCantidad(allToAdd.length, 'movimiento', 'movimientos')} (${conCantidad(mixedImportState.totalNuevos, 'nuevo', 'nuevos')} + ${conCantidad(mixedImportState.totalDuplicados, 'duplicado', 'duplicados')}).`
        : `${conCantidad(allToAdd.length, 'transaction', 'transactions')} added (${mixedImportState.totalNuevos} new + ${conCantidad(mixedImportState.totalDuplicados, 'duplicate', 'duplicates')}).`,
      true
    );
    playTone('success', isMuted);
    setShowMixedImportModal(false);
    setMixedImportState(null);
  };

  const handleMixedImportOnlyNew = () => {
    if (!mixedImportState) return;
    saveTransacciones([...mixedImportState.nuevos, ...transacciones]);
    triggerDynamicIsland(
      selectedLanguage === 'ES' ? 'Completado' : 'Done',
      selectedLanguage === 'ES'
        ? `Se agregaron ${mixedImportState.totalNuevos} movimientos (${mixedImportState.totalDuplicados} omitidos por estar duplicados).`
        : `${mixedImportState.totalNuevos} new transactions added (${mixedImportState.totalDuplicados} duplicates skipped).`,
      true
    );
    playTone('success', isMuted);
    setShowMixedImportModal(false);
    setMixedImportState(null);
  };

  const handleMixedImportReviewDuplicates = () => {
    if (!mixedImportState) return;
    // Primero agregar los nuevos
    saveTransacciones([...mixedImportState.nuevos, ...transacciones]);
    triggerDynamicIsland(
      selectedLanguage === 'ES' ? 'Completado' : 'Done',
      selectedLanguage === 'ES'
        ? `Se agregaron ${mixedImportState.totalNuevos} movimientos nuevos.`
        : `${mixedImportState.totalNuevos} new transactions added.`,
      true
    );
    playTone('success', isMuted);
    // Luego mostrar el modal de duplicados para que el usuario decida
    const originalDups = mixedImportState.duplicados;
    setShowMixedImportModal(false);
    setMixedImportState(null);
    triggerDuplicatesModal(originalDups);
  };

  // CSV/Excel se leen en el dispositivo, sin IA: el aviso de proceso no debe mencionar IA.
  const esHojaCalculo = (file: File) => /\.(csv|xlsx|xls)$/i.test(file.name) || file.type === 'text/csv' || /spreadsheet|excel/i.test(file.type);

  const extractTransactionsFromFile = async (file: File): Promise<Transaccion[]> => {
    const uidIA = user && !user.isAnonymous ? user.uid : null;
    const idiomaIA = selectedLanguage === 'EN' ? 'EN' as const : 'ES' as const;
    const hojaSinIA = esHojaCalculo(file);
    if (!hojaSinIA && !(await pedirConsentimientoIA(uidIA, idiomaIA))) return [];
    const isVideo = (file.type && file.type.startsWith('video/')) || 
                    file.name.toLowerCase().endsWith('.mp4') || 
                    file.name.toLowerCase().endsWith('.mov') || 
                    file.name.toLowerCase().endsWith('.avi') || 
                    file.name.toLowerCase().endsWith('.mkv') ||
                    file.name.toLowerCase().endsWith('.3gp');
    if (isVideo) {
      triggerDynamicIsland(selectedLanguage === 'ES' ? "Procesando" : "Processing", selectedLanguage === 'ES' ? `Analizando video con IA: ${file.name}...` : `Analyzing video with AI: ${file.name}...`, true);
      
      let wakeLock: any = null;
      try {
        if ('wakeLock' in navigator) {
          wakeLock = await (navigator as any).wakeLock.request('screen');
        }
      } catch (e) {
        console.warn('Wake Lock no disponible:', e);
      }

      try {
        const videoUrl = URL.createObjectURL(file);
        const videoEl = document.createElement('video');
        videoEl.src = videoUrl;
        videoEl.muted = true;
        videoEl.playsInline = true;
        // Esperar canplay garantiza que el primer frame esta decodificado
        // y listo para ser capturado con drawImage
        await new Promise<void>((resolve, reject) => {
          videoEl.oncanplay = () => resolve();
          videoEl.onerror = () => reject(new Error('No se pudo cargar el video'));
          setTimeout(() => reject(new Error('Timeout')), 15000); // +5s por seguridad
          videoEl.load(); // forzar carga del primer frame
        });
        const duration = videoEl.duration || 10;
        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = Math.round(
          720 * (videoEl.videoHeight / (videoEl.videoWidth || 720)));
        const ctx = canvas.getContext('2d')!;
        
        // 1 frame por segundo, maximo 60 frames
        // Gemini 2.5 Flash soporta hasta 100 imagenes por llamada
        const MAX_FRAMES = 60;
        const NUM_FRAMES = Math.min(
          Math.ceil(duration) + 1, // 1 frame x segundo + frame inicial
          MAX_FRAMES
        );
        const frames: string[] = [];
        for (let i = 0; i < NUM_FRAMES; i++) {
          // Distribuir de 0 a duration inclusive
          // i=0 -> segundo 0 (inicio exacto)
          // i=NUM_FRAMES-1 -> segundo final
          const seekTime = NUM_FRAMES === 1
            ? 0
            : (duration / (NUM_FRAMES - 1)) * i;
          // Proteger contra valores que excedan la duracion
          const seekTimeSafe = Math.min(seekTime, duration - 0.05);
          await new Promise<void>((resolve) => {
            videoEl.currentTime = seekTimeSafe;
            videoEl.onseeked = () => {
              ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
              const frameBase64 = canvas.toDataURL('image/jpeg', 0.85) // mejor calidad
                .split(',')[1];
              frames.push(frameBase64);
              resolve();
            };
          });
        }
        URL.revokeObjectURL(videoUrl);

        const resp = await apiFetch('/api/gemini/extract-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ frames, country: selectedCountry })
        });
        const grupoLimiteVideo = await grupoCupoDiario(resp, 'extraccion');
        if (grupoLimiteVideo) {
          avisarCupoImportacion(grupoLimiteVideo);
          return [];
        }
        if (!resp.ok) {
          if (resp.status === 413) {
            setErrorDialog({
              isOpen: true,
              title: selectedLanguage === 'ES' ? 'Archivo demasiado grande' : 'File too large',
              message: selectedLanguage === 'ES'
                ? 'El video es demasiado grande para procesarse. Intenta con un video más corto o de menor peso.'
                : 'The video is too large to process. Try a shorter or smaller video.',
            });
            return [];
          }
          throw new Error('Error en el servidor');
        }
        const data = await resp.json();
        const txs = data.transacciones || [];
        
        if (txs.length === 0) {
          triggerDynamicIsland("Error", selectedLanguage === 'ES' ? `No se encontraron transacciones en el video: ${file.name}.` : `No transactions found in video: ${file.name}.`, false);
          return [];
        }

        let currentCatsVideo = [...categorias];
        const newTxList = txs.map((data: any) => {
          let cat = 'Otros';
          if (data.categoria) {
            let matchedCat = currentCatsVideo.find(c => c.nombre.toLowerCase() === data.categoria.toLowerCase());
            if (!matchedCat) {
              matchedCat = currentCatsVideo.find(c => data.categoria.toLowerCase().includes(c.nombre.toLowerCase()) || 
                                               c.nombre.toLowerCase().includes(data.categoria.toLowerCase()));
            }
            if (matchedCat) {
              cat = matchedCat.nombre;
            } else {
              const nombreNuevo = data.categoria.charAt(0).toUpperCase() + data.categoria.slice(1).toLowerCase();
              const yaExiste = currentCatsVideo.some(c => c.nombre.toLowerCase() === nombreNuevo.toLowerCase());
              if (!yaExiste) {
                const nuevaCat = {
                  nombre: nombreNuevo,
                  icon: 'MoreHorizontal',
                  color: '#64748B',
                };
                currentCatsVideo.push(nuevaCat);
                saveCategorias(currentCatsVideo);
              }
              cat = nombreNuevo;
            }
          }
          
          const forma = inferirFormaPago(
            { medioPago: data.medioPago, banco: data.banco, origen: 'recibo' },
            getMergedPaymentMethods()
          );
          
          const tx: Transaccion = {
            id: Math.random().toString(36).substring(2, 9),
            tipo: data.tipo === 'Ingreso' ? 'Ingreso' : 'Gasto',
            monto: Math.abs(normalizarMonto(data.monto, monedaDePais(effectiveCountry))) || 0,
            categoria: cat,
            fecha: normalizarFecha(data.fecha || ''),
            descripcion: data.descripcion || `Transacción en ${cat}`,
            formaPago: forma,
            paisMoneda: effectiveCountry === 'CL' ? 'CLP' : 'COP',
          };
          return tx;
        });

        return newTxList;
      } catch (error) {
        console.error(error);
        triggerDynamicIsland("Error", selectedLanguage === 'ES' ? `No se pudo extraer información del video: ${file.name}` : `Could not extract info from video: ${file.name}`, false);
        return [];
      } finally {
        if (wakeLock) {
          try {
            await wakeLock.release();
          } catch (err) {
            console.error('Error releasing wake lock:', err);
          }
          wakeLock = null;
        }
      }
    } else {
      triggerDynamicIsland(selectedLanguage === 'ES' ? "Procesando" : "Processing", esHojaCalculo(file)
        ? (selectedLanguage === 'ES' ? `Leyendo archivo: ${file.name}...` : `Reading file: ${file.name}...`)
        : (selectedLanguage === 'ES' ? `Analizando documento con IA: ${file.name}...` : `Analyzing document with AI: ${file.name}...`), true);
      try {
        let fileBase64 = '';
        let mimeType = file.type;
        let textContent = '';
        // PDF / Excel / CSV = extracto; foto = recibo (define el medio de pago por defecto)
        const esExtracto = /\.(pdf|xlsx|xls|csv)$/i.test(file.name) || file.type === 'application/pdf' || file.type === 'text/csv';

        if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
          textContent = await spreadsheetToCsv(await file.arrayBuffer());
          mimeType = 'text/csv';
        } else if (file.type === 'text/csv' || file.name.endsWith('.csv')) {
          textContent = await file.text();
          mimeType = 'text/csv';
        } else if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
          try {
            textContent = await extractPdfText(file);
            mimeType = 'text/plain';
          } catch (err: any) {
            if (err?.name === 'PasswordException') {
              try {
                const password = await askPdfPassword(file);
                textContent = await extractPdfText(file, password);
                mimeType = 'text/plain';
              } catch (wrongPassErr: any) {
                if (wrongPassErr?.name === 'PasswordException') {
                  triggerDynamicIsland('Error',
                    selectedLanguage === 'ES'
                      ? 'Contraseña incorrecta. El PDF no pudo abrirse.'
                      : 'Wrong password. Could not open the PDF.',
                    false);
                  return [];
                }
                throw wrongPassErr;
              }
            } else {
              throw err;
            }
          }
        } else {
          const buffer = await file.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = '';
          for (let i = 0; i < bytes.byteLength; i++) {
              binary += String.fromCharCode(bytes[i]);
          }
          fileBase64 = window.btoa(binary);
        }

        // CSV/Excel con encabezados reconocibles: montos, fechas e ingresos/gastos se leen directo del archivo
        // (la IA solo propone categorías). Así no se pierden los ingresos (QA A3).
        const monedaImport = monedaDePais(effectiveCountry);
        const filasCsv = mimeType === 'text/csv' ? leerCsvMovimientos(textContent, monedaImport) : null;

        let dataArray: any = [];
        try {
          // CSV/Excel con encabezados reconocibles: se lee en el propio dispositivo; la IA solo sugería categorías.
          // No se llama a la IA, así que no gasta el cupo diario de importaciones.
          if (filasCsv) throw new Error('csv-sin-ia');
          const response = await apiFetch('/api/gemini/extract-document', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileBase64, mimeType, textContent, country: selectedCountry })
          });
          const grupoLimiteDoc = await grupoCupoDiario(response, 'extraccion');
          if (grupoLimiteDoc) throw new ErrorCupoDiario(selectedLanguage, grupoLimiteDoc);
          if (!response.ok) throw new Error('Error en el servidor');
          dataArray = await response.json();
        } catch (errIA) {
          if (filasCsv) {
            // CSV leído sin IA: sigue con las filas del archivo (categoría «Otros» si no hay otra pista).
          } else {
            if (esErrorCupoDiario(errIA)) {
              avisarCupoImportacion(grupoDeErrorCupo(errIA));
              return [];
            }
            throw errIA;
          }
        }

        const respuestaIA: any[] = (Array.isArray(dataArray) ? dataArray : [dataArray]).filter(Boolean);
        const primeraIA = respuestaIA[0] || {};
        const parsedArray: any[] = filasCsv
          ? categoriasDesdeIA(filasCsv, respuestaIA, monedaImport).map(f => ({
              fecha: f.fecha, monto: f.monto, nombre: f.descripcion, tipo: f.tipo,
              // CSV en el dispositivo (sin IA): si no hay categoría de IA, se sugiere por palabras clave.
              categoria: f.tipo !== 'Ingreso' && (!f.categoria || f.categoria === 'Otros') ? categoriaPorPalabras(f.descripcion) : f.categoria,
              banco: primeraIA.banco, medioPago: primeraIA.medioPago,
            }))
          : respuestaIA;
        const esCuenta = parsedArray.some(d => interpretarTipo(d.tipo, d.monto) === 'Ingreso');
        
        let currentCatsPhoto = [...categorias];
        const newTxList = parsedArray.map(data => {
          const tipoMov = interpretarTipo(data.tipo, data.monto);
          let cat = 'Otros';
          if (tipoMov === 'Gasto' && data.categoria) {
            let matchedCat = currentCatsPhoto.find(c => c.nombre.toLowerCase() === data.categoria.toLowerCase());
            if (!matchedCat) {
              matchedCat = currentCatsPhoto.find(c => data.categoria.toLowerCase().includes(c.nombre.toLowerCase()) || 
                                               c.nombre.toLowerCase().includes(data.categoria.toLowerCase()));
            }
            if (matchedCat) {
              cat = matchedCat.nombre;
            } else {
              const nombreNuevo = data.categoria.charAt(0).toUpperCase() + data.categoria.slice(1).toLowerCase();
              const yaExiste = currentCatsPhoto.some(c => c.nombre.toLowerCase() === nombreNuevo.toLowerCase());
              if (!yaExiste) {
                const nuevaCat = {
                  nombre: nombreNuevo,
                  icon: 'MoreHorizontal',
                  color: '#64748B',
                };
                currentCatsPhoto.push(nuevaCat);
                saveCategorias(currentCatsPhoto);
              }
              cat = nombreNuevo;
            }
          }
          
          const forma = inferirFormaPago(
            { medioPago: data.medioPago, banco: data.banco, origen: esExtracto ? 'extracto' : 'recibo', esCuenta },
            getMergedPaymentMethods()
          );
          
          const tx: Transaccion = {
            id: Math.random().toString(36).substring(2, 9),
            tipo: tipoMov,
            // El signo solo dice si es ingreso o gasto: el monto se guarda siempre positivo
            monto: Math.abs(normalizarMonto(data.monto, monedaImport) || 0),
            ...(tipoMov === 'Gasto' ? { categoria: cat } : {}),
            fecha: normalizarFecha(data.fecha || ''),
            descripcion: data.nombre || (tipoMov === 'Ingreso' ? (selectedLanguage === 'ES' ? 'Ingreso importado' : 'Imported income') : `Gasto en ${cat}`),
            formaPago: forma,
            paisMoneda: effectiveCountry === 'CL' ? 'CLP' : 'COP',
          };
          return tx;
        });
        
        return newTxList;
      } catch (error) {
        console.error(error);
        triggerDynamicIsland("Error", selectedLanguage === 'ES' ? `No se pudo extraer información del documento: ${file.name}` : `Could not extract info from document: ${file.name}`, false);
        return [];
      }
    }
  };

  // Tope diario de IA: dentro de una tanda de archivos el aviso se muestra una sola vez.
  const avisoCupoTandaRef = useRef(false);
  const avisarCupoImportacion = (grupo: 'chat' | 'extraccion' | 'auxiliares') => {
    if (avisoCupoTandaRef.current) return;
    avisoCupoTandaRef.current = true;
    triggerDynamicIsland('Finn', mensajeCupoDiario(selectedLanguage, grupo), true, 8000, { neutro: true });
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;
    setIsUploadingDocument(true);
    avisoCupoTandaRef.current = false;
    // Si quedó abierto el aviso de duplicados de una importación anterior, se cierra al empezar otra.
    setShowDuplicatesModal(false);
    setDuplicatesPending([]);
    setShowMixedImportModal(false);
    let allNewTxList: Transaccion[] = [];
    try {
      for (const file of files) {
        const txList = await extractTransactionsFromFile(file);
        allNewTxList = [...allNewTxList, ...txList];
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsUploadingDocument(false);
    }

    if (allNewTxList.length === 0) return;

    setIsAddingOpen(false);

    // Se detectan los repetidos ANTES de preguntar, para avisarlo en el mismo diálogo.
    // (Misma fecha + mismo monto + descripción parecida; ver src/importacion.ts)
    const lote = deduplicarLote(allNewTxList);
    const { nuevos: nuevosPrevios, duplicados: dupsPrevios } = separarDuplicados(lote, transacciones);
    const metodosPago = getMergedPaymentMethods();
    const formaPagoSugerida = formaPagoMasFrecuente(
      lote.map(t => t.formaPago || metodosPago[0]),
      metodosPago[0]
    );
    const monedaLote = monedaDePais(effectiveCountry);
    const resumenLote = textoResumenLote(lote, monedaLote, selectedLanguage);
    const vistaPreviaLote = lote.map(t => ({
      descripcion: t.descripcion,
      detalle: `${fechaLegible(t.fecha, selectedLanguage)}${t.tipo === 'Gasto' && t.categoria ? ` · ${translateCategory(t.categoria)}` : ''}`,
      monto: `${t.tipo === 'Ingreso' ? '+' : '-'}${formatearMontoImport(t.monto, monedaLote)}`,
      esIngreso: t.tipo === 'Ingreso',
    }));
    const avisoDup = dupsPrevios.length > 0
      ? (selectedLanguage === 'ES'
          ? ` ${dupsPrevios.length === 1 ? '1 parece estar repetido' : `${dupsPrevios.length} parecen estar repetidos`} (ya lo tienes registrado); después te pregunto qué hacer.`
          : ` ${dupsPrevios.length} look like duplicates (already recorded); I'll ask what to do next.`)
      : '';

    requestConfirmation(
      selectedLanguage === 'ES' ? 'Confirmar importación' : 'Confirm Import',
      selectedLanguage === 'ES'
        ? `${resumenLote}${avisoDup} ¿Deseas agregarlos?`
        : `${resumenLote}${avisoDup} Do you want to add them?`,
      async (formaPagoElegida?: string) => {
        // Forma de pago: la inferida por movimiento, salvo que el usuario haya elegido otra en el diálogo
        const aplicarForma = (lista: Transaccion[]) =>
          formaPagoElegida && formaPagoElegida !== formaPagoSugerida
            ? lista.map(t => ({ ...t, formaPago: formaPagoElegida }))
            : lista;
        const dups = aplicarForma(dupsPrevios);
        let nuevos = aplicarForma(nuevosPrevios);

        // GUARDAR INMEDIATAMENTE sin esperar al revisor
        if (nuevos.length === 0 && dups.length > 0) {
          triggerDuplicatesModal(dups);
        } else if (nuevos.length > 0 && dups.length === 0) {
          saveTransacciones([...nuevos, ...transacciones]);
          triggerDynamicIsland(
            selectedLanguage === 'ES' ? 'Completado' : 'Done',
            selectedLanguage === 'ES'
              ? `Se ${nuevos.length === 1 ? 'agregó' : 'agregaron'} ${conCantidad(nuevos.length, 'movimiento', 'movimientos')}.`
              : `${conCantidad(nuevos.length, 'transaction', 'transactions')} added.`,
            true
          );
          playTone('success', isMuted);
        } else if (nuevos.length > 0 && dups.length > 0) {
          setMixedImportState({
            nuevos: nuevos,
            duplicados: dups,
            totalNuevos: nuevos.length,
            totalDuplicados: dups.length
          });
          setShowMixedImportModal(true);
        }

        // --- Revisor semantico BATCH en background (no bloquea) ---
        if (nuevos.length > 0) {
          const gastosParaRevisar = nuevos.map((nt, idx) => ({
            id: nt.id || `batch-${idx}`,
            monto: nt.monto,
            descripcion: nt.descripcion,
            categoria: nt.categoria,
            fecha: nt.fecha,
            formaPago: nt.formaPago
          }));
          apiFetch('/api/gemini/review-expense', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nuevosGastos: gastosParaRevisar,
              transaccionesRecientes: transacciones
                .filter(t => {
                  const monedaActiva = effectiveCountry === 'CL' ? 'CLP' : 'COP';
                  return !t.paisMoneda ? effectiveCountry === 'CO' : t.paisMoneda === monedaActiva;
                })
                .slice(0, 30)
                .map(t => ({
                  id: t.id,
                  monto: t.monto,
                  descripcion: t.descripcion,
                  categoria: t.categoria,
                  fecha: t.fecha
                })),
              categoriasUsuario: categorias.map(c => c.nombre),
              language: selectedLanguage,
              country: effectiveCountry
            })
          }).then(r => r.ok ? r.json() : null)
          .then(data => {
            if (!data) return;
            const dups2 = (data.alertas || []).filter((a: any) => a.tipo === 'duplicado_semantico');
            if (dups2.length > 0) {
              triggerDynamicIsland(
                selectedLanguage === 'ES' ? 'Posibles duplicados' : 'Possible duplicates',
                selectedLanguage === 'ES'
                  ? `Se detectaron ${dups2.length} posibles repetidos`
                  : `${dups2.length} possible duplicates detected`,
                false
              );
            }
          }).catch(() => {});
        }
        // --- Fin revisor semantico batch ---
      },
      {
        label: selectedLanguage === 'ES' ? 'Forma de pago' : 'Payment method',
        options: metodosPago,
        value: formaPagoSugerida,
      },
      vistaPreviaLote
    );
    e.target.value = '';
  };

  const importFromSheetsRef = useRef<(() => Promise<void>) | null>(null);

  // --- CONTROLES DE MANTENER PRESIONADO (LONG PRESS) PARA EL BOTÓN + ---
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isHoldingRef = useRef<boolean>(false);

  const startPressLong = (e: React.MouseEvent | React.TouchEvent) => {
    isHoldingRef.current = false;
    
    longPressTimerRef.current = setTimeout(() => {
      isHoldingRef.current = true;
      handleTap(); // Sonido háptico/clic
      
      // Activa dictado por voz directamente, saltando la pantalla de selección
      setPopupInitialChoice('form');
      setIsAddingOpen(true);
      
      // Esperar brevemente que abra la hoja deslizable e iniciar dictado
      setTimeout(() => {
        setStartVoiceOnAdd(true);
      }, 350);
    }, 600); // Tiempo límite para mantener apretado (600ms)
  };

  const endPressLong = (e: React.MouseEvent | React.TouchEvent) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    
    // Si NO llegó a considerarse mantener presionado (fue un clic corto)
    if (!isHoldingRef.current) {
      // Toque corto (también en pantallas táctiles, donde no llega el click): formulario directo (ronda UX 1, #27)
      handleTap();
      setInitialTransactionForModal(null);
      setPopupInitialChoice('form');
      setIsAddingOpen(true);
      setShowPlusHint(false);
      try { localStorage.setItem('findream_plus_hint_dismissed', 'true'); } catch {}
    }
    
    isHoldingRef.current = false;
  };

  const cancelPressLong = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    isHoldingRef.current = false;
  };



  const saveTransacciones = (novas: Transaccion[]) => {
    if (!puedeEditarDatos()) return;
    setTransacciones(novas);
    pushToFirestore(undefined, novas, undefined, undefined, undefined);
  };

  useEffect(() => {
    if (showDuplicatesModal && duplicatesPending.length > 0) {
      setSelectedDuplicateIds(duplicatesPending.map(d => d.id));
      setIsReviewingDetail(false);
    }
  }, [showDuplicatesModal, duplicatesPending]);

  const handleAddAllDuplicates = () => {
    saveTransacciones([...duplicatesPending, ...transacciones]);
    triggerDynamicIsland(
      selectedLanguage === "ES" ? "Gastos agregados" : "Expenses added",
      selectedLanguage === "ES" ? `Agregaste ${conCantidad(duplicatesPending.length, 'gasto', 'gastos')}` : `Added ${conCantidad(duplicatesPending.length, 'expense', 'expenses')}`,
      true
    );
    setDuplicatesPending([]);
    setShowDuplicatesModal(false);
  };

  const handleDiscardDuplicates = () => {
    setDuplicatesPending([]);
    setShowDuplicatesModal(false);
  };

  const handleAddSelectedDuplicates = () => {
    const chosen = duplicatesPending.filter(d => selectedDuplicateIds.includes(d.id));
    if (chosen.length > 0) {
      saveTransacciones([...chosen, ...transacciones]);
      triggerDynamicIsland(
        selectedLanguage === "ES" ? "Gastos agregados" : "Expenses added",
        selectedLanguage === "ES" ? `Agregaste ${conCantidad(chosen.length, 'gasto', 'gastos')}` : `Added ${conCantidad(chosen.length, 'expense', 'expenses')}`,
        true
      );
    }
    setDuplicatesPending([]);
    setShowDuplicatesModal(false);
  };

  const handleToggleSelectDuplicate = (id: string) => {
    setSelectedDuplicateIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllDuplicates = () => {
    if (selectedDuplicateIds.length === duplicatesPending.length) {
      setSelectedDuplicateIds([]);
    } else {
      setSelectedDuplicateIds(duplicatesPending.map(d => d.id));
    }
  };

  // Clock Update for iOS top tier
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hh = now.getHours().toString().padStart(2, '0');
      const mm = now.getMinutes().toString().padStart(2, '0');
      setSimulatedTime(`${hh}:${mm}`);
    };
    updateTime();
    const timer = setInterval(updateTime, 10000);
    return () => clearInterval(timer);
  }, []);



  const {
    isListening: isListeningCustomProduct,
    startListening: startCustomProductSpeechRecognition,
    recognitionError: speechError,
  } = useSpeechRecognition({
    selectedLanguage,
    onTranscriptChange: (text) => setCustomProductQuery(text),
    triggerDynamicIsland,
    playTone,
    isMuted,
  });

  useEffect(() => {
    if (speechError) {
      setCustomProductError(speechError);
    }
  }, [speechError]);

  const { importFromSheets, isImportingSheets } = useGoogleSheets({
    categorias,
    getMergedPaymentMethods,
    selectedLanguage,
    triggerDynamicIsland,
    requestConfirmation,
    setIsAddingOpen,
    isMuted,
    playTone,
    onImportSuccess: (newTxList) => {
      saveTransacciones([...newTxList, ...transacciones]);
    }
  });

  useEffect(() => {
    importFromSheetsRef.current = importFromSheets;
  }, [importFromSheets]);

  // Filter algorithms for current period
  const filterTransactions = useMemo(() => (items: Transaccion[]): Transaccion[] => {
    const now = new Date();
    // Limites inferiores
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfDay - (now.getDay() || 7 - 1) * 24 * 3600 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
    // Limites superiores (fin del periodo activo, inclusive)
    const endOfDay = startOfDay + 24 * 3600 * 1000 - 1;
    const endOfWeek = startOfWeek + 7 * 24 * 3600 * 1000 - 1;
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
    const endOfYear = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999).getTime();

    const monedaActiva = effectiveCountry === 'CL' ? 'CLP' : 'COP';

    // 1. Expandir cuotas legacy en transacciones individuales de cuota
    const expandedItems: Transaccion[] = [];
    items.forEach(item => {
      // Filtrar por pais: legacy sin paisMoneda se asigna implicitamente a CO
      const matchPais = !item.paisMoneda
        ? effectiveCountry === 'CO' // transacciones sin campo -> solo CO
        : item.paisMoneda === monedaActiva;
      if (!matchPais) return;

      if (item.cuotasTotal && item.cuotasTotal > 1 && !item.idCuotaPrincipal) {
        const fechaCompra = new Date(item.fecha + 'T12:00:00');
        for (let i = 1; i <= item.cuotasTotal; i++) {
          const dateCopy = new Date(fechaCompra);
          dateCopy.setMonth(fechaCompra.getMonth() + i - 1);
          const fechaCuotaStr = formatLocalYYYYMMDD(dateCopy);
          
          expandedItems.push({
            ...item,
            id: `${item.id}-cuota-${i}`,
            fecha: fechaCuotaStr,
            cuotaActual: i,
            monto: Math.round(item.monto / item.cuotasTotal),
            montoOriginal: Math.round(item.monto / item.cuotasTotal),
            montoTotalCompra: item.monto,
            idCuotaPrincipal: `legacy-${item.id}`
          });
        }
      } else {
        expandedItems.push(item);
      }
    });

    // 2. Filtrar los items expandidos por el periodo seleccionado
    return expandedItems.filter(item => {
      const itemTime = formatSafeDateString(item.fecha).getTime();
      switch (filtroSeleccionado) {
        case 'Día':
          return itemTime >= startOfDay && itemTime <= endOfDay;
        case 'Semana':
          return itemTime >= startOfWeek && itemTime <= endOfWeek;
        case 'Mes':
          return itemTime >= startOfMonth && itemTime <= endOfMonth;
        case 'Año':
          return itemTime >= startOfYear && itemTime <= endOfYear;
        case 'Personalizado': {
          return enRangoPersonalizado(item.fecha, rangoInicio, rangoFin); // sin rango aún: mostrar todo; el día final entra completo
        }
        case 'Histórico':
        default:
          return true;
      }
    });
  }, [filtroSeleccionado, effectiveCountry, rangoInicio, rangoFin, transacciones]);

  const q = busquedaGasto.trim().toLowerCase();
  const qNum = q.replace(/[^0-9]/g, ''); // solo digitos, para buscar por monto
  const transaccionesFiltradasLista = useMemo(() => {
    const baseLista = q ? transacciones : filterTransactions(transacciones);
    return [...baseLista]
      .filter((t) => {
        if (ordenSeleccionado === 'EnCuotas') {
          if (t.cuotasTotal === undefined || t.cuotasTotal <= 1) return false;
        }
        if (!q) return true;
        const enTexto =
          (t.descripcion || '').toLowerCase().includes(q) ||
          (t.categoria || '').toLowerCase().includes(q) ||
          (t.formaPago || '').toLowerCase().includes(q);
        const enMonto = qNum !== '' && String(t.monto).includes(qNum);
        return enTexto || enMonto;
      })
      .sort((a, b) => {
        if (ordenSeleccionado === 'MayorGasto') return b.monto - a.monto;
        if (ordenSeleccionado === 'EnCuotas') return (a.cuotaActual ?? 0) - (b.cuotaActual ?? 0);
        return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
      });
  }, [transacciones, q, qNum, ordenSeleccionado, filterTransactions, effectiveCountry]);

  const { transaccionesFiltradas, totalActivos, totalPasivos, realAhorroNeto } = useMemo(() => {
    const filtradas = filterTransactions(transacciones);
    const activos = filtradas
      .filter(t => t.tipo === 'Ingreso')
      .reduce((s, t) => s + Math.abs(t.monto), 0);
    const pasivos = filtradas
      .filter(t => t.tipo === 'Gasto')
      .reduce((s, t) => s + Math.abs(t.monto), 0);
    return {
      transaccionesFiltradas: filtradas,
      totalActivos: activos,
      totalPasivos: pasivos,
      realAhorroNeto: activos - pasivos
    };
  }, [transacciones, filterTransactions]);

  const getCategoriaMonto = (catNombre: string) => {
    const catNombreLow = catNombre.toLowerCase();
    const nombresCatLow = categorias.map(c => c.nombre.toLowerCase());

    if (catNombreLow === 'otros') {
      return transaccionesFiltradas
        .filter(t => {
          if (t.tipo !== 'Gasto') return false;
          const catLow = (t.categoria || '').toLowerCase();
          return (
            catLow === 'otros' ||
            !t.categoria ||
            !nombresCatLow.includes(catLow)
          );
        })
        .reduce((sum, t) => sum + t.monto, 0);
    }

    return transaccionesFiltradas
      .filter(t =>
        t.tipo === 'Gasto' &&
        (t.categoria || '').toLowerCase() === catNombreLow
      )
      .reduce((sum, t) => sum + t.monto, 0);
  };

  const handleSaveEditedPortafolio = (e: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editingPortafolio) return;
    
    if (!editPortafolioNombre || !editPortafolioValor || !editPortafolioPlataforma) {
      triggerDynamicIsland("Error", selectedLanguage === 'ES' ? "Todos los campos son obligatorios" : "All fields are required", false);
      return;
    }
    const val = parseFloat(editPortafolioValor.replace(/,/g, ''));
    if (isNaN(val) || val <= 0) {
      triggerDynamicIsland("Error", selectedLanguage === 'ES' ? "Valor inválido" : "Invalid value", false);
      return;
    }
    
    const updatedProfile = {
      ...userProfile,
      portafolios: (userProfile.portafolios || []).map(p => p.id === editingPortafolio.id ? {
        ...p,
        nombre: editPortafolioNombre,
        valor: val,
        plataforma: editPortafolioPlataforma
      } : p)
    };
    
    saveUserProfileData(updatedProfile);
    setEditingPortafolio(null);
    triggerDynamicIsland("Portafolio", selectedLanguage === 'ES' ? "Activo actualizado" : "Asset updated", true);
    playTone('success', isMuted);
  };

  const handleBorrarTransaccion = (id: string, monto: number, tipo: string) => {
    const tx = transacciones.find(t => t.id === id);
    if (tx && (tx.idCuotaPrincipal || (tx.cuotasTotal && tx.cuotasTotal > 1))) {
      setDeleteCuotaDialog({
        isOpen: true,
        tx: tx
      });
      return;
    }

    requestConfirmation(
      selectedLanguage === 'ES' ? "Eliminar movimiento" : "Delete transaction",
      selectedLanguage === 'ES' ? "¿Estás seguro de que quieres eliminar este movimiento?" : "Are you sure you want to delete this transaction?",
      () => {
        const filtered = transacciones.filter(t => t.id !== id);
        saveTransacciones(filtered);
        playTone('delete', isMuted);
        triggerDynamicIsland(
          (selectedLanguage === 'ES' ? "Movimiento borrado" : "Transaction deleted"), 
          `${tipo === 'Ingreso' ? '-' : '+'}$${monto.toLocaleString('es-CO')}`, 
          false
        );
      }
    );
  };

  const handleClearAll = () => {
    // Solo borra los movimientos del país activo (QA M9): los de otro país se conservan.
    const { conservar, borrar } = separarMovimientosPorPais(transacciones, monedaDePais(effectiveCountry));
    const es = selectedLanguage === 'ES';
    const pais = effectiveCountry === 'CL' ? (es ? 'Chile' : 'Chile') : 'Colombia';
    requestConfirmation(
      es ? 'Limpiar movimientos' : 'Clear transactions',
      textoLimpiarMovimientos(borrar.length, pais, es ? 'ES' : 'EN'),
      () => {
        saveTransacciones(conservar);
        playTone('delete', isMuted);
        triggerDynamicIsland(
          es ? 'Movimientos eliminados' : 'Transactions deleted',
          es ? `Se ${borrar.length === 1 ? 'borró' : 'borraron'} ${conCantidad(borrar.length, 'movimiento', 'movimientos')} de ${pais}.` : `${conCantidad(borrar.length, 'transaction', 'transactions')} for ${pais} ${borrar.length === 1 ? 'was' : 'were'} deleted.`,
          true
        );
      }
    );
  };

  const handleCargarEjemplo = () => {
    const demo: Transaccion[] = [
      {
        id: 'ex-1',
        tipo: 'Ingreso',
        monto: 4200,
        descripcion: 'Salario Recibido',
        fecha: fechaLocalISO(new Date(Date.now() - 5 * 24 * 3600 * 1000))
      },
      {
        id: 'ex-2',
        tipo: 'Gasto',
        monto: 950,
        categoria: categorias.length > 0 ? categorias[0].nombre : 'Otros',
        descripcion: 'Abono Hipotecario',
        fecha: fechaLocalISO(new Date(Date.now() - 4 * 24 * 3600 * 1000))
      },
      {
        id: 'ex-3',
        tipo: 'Gasto',
        monto: 124,
        categoria: 'Alimentación',
        descripcion: 'Compra quincenal Alsuper',
        fecha: fechaLocalISO(new Date(Date.now() - 3 * 24 * 3600 * 1000))
      },
      {
        id: 'ex-4',
        tipo: 'Gasto',
        monto: 85,
        categoria: 'Transporte',
        descripcion: 'Tarjeta recarga Metro',
        fecha: fechaLocalISO(new Date(Date.now() - 1 * 24 * 3600 * 1000))
      },
      {
        id: 'ex-5',
        tipo: 'Gasto',
        monto: 340,
        categoria: 'Viajes',
        descripcion: 'Reserva Hotel Fin de Semana',
        fecha: hoyLocal()
      },
      {
        id: 'ex-6',
        tipo: 'Gasto',
        monto: 55,
        categoria: 'Compras',
        descripcion: 'Auriculares deportivos',
        fecha: hoyLocal()
      },
    ];
    saveTransacciones(demo);
    playTone('success', isMuted);
    triggerDynamicIsland((selectedLanguage === 'ES' ? "Datos de ejemplo" : "Sample data"), (selectedLanguage === 'ES' ? "Se cargaron 6 movimientos." : "6 transactions loaded."), true);
  };

  const handleTap = () => {
    playTone('tap', isMuted);
  };

  const [errorPortafolio, setErrorPortafolio] = useState<string | null>(null);
  const handleAddPortafolio = (e: React.FormEvent) => {
    e.preventDefault();
    const errorActivo = errorActivoPortafolio(nuevoPortafolio, selectedLanguage, monedaDePais(effectiveCountry));
    setErrorPortafolio(errorActivo);
    if (errorActivo) return;
    const val = normalizarMonto(nuevoPortafolio.valor, monedaDePais(effectiveCountry));
    
    const newActivo = {
      id: `portafolio-${Date.now()}`,
      nombre: nuevoPortafolio.nombre,
      valor: val,
      plataforma: nuevoPortafolio.plataforma
    };
    
    const updatedProfile = {
      ...userProfile,
      portafolios: [...(userProfile.portafolios || []), newActivo]
    };
    saveUserProfileData(updatedProfile);
    setNuevoPortafolio({ nombre: '', valor: '', plataforma: '' });
    triggerDynamicIsland("Portafolio", selectedLanguage === 'ES' ? "Activo agregado" : "Asset added", true);
    playTone('success', isMuted);
  };

  const handleDeletePortafolio = (id: string) => {
    const activo = (userProfile.portafolios || []).find(p => p.id === id);
    requestConfirmation(
      selectedLanguage === 'ES' ? 'Eliminar activo' : 'Delete asset',
      selectedLanguage === 'ES'
        ? `¿Seguro que quieres eliminar "${activo?.nombre || 'este activo'}" de tu portafolio?`
        : `Are you sure you want to delete "${activo?.nombre || 'this asset'}" from your portfolio?`,
      () => {
        const updatedProfile = {
          ...userProfile,
          portafolios: (userProfile.portafolios || []).filter(p => p.id !== id)
        };
        saveUserProfileData(updatedProfile);
        triggerDynamicIsland("Portafolio", selectedLanguage === 'ES' ? "Activo eliminado" : "Asset removed", true);
        playTone('delete', isMuted);
      }
    );
  };

  const handleAddCategory = () => {
    if (!newCatName.trim()) {
      triggerDynamicIsland((selectedLanguage === 'ES' ? "Escribe un nombre" : "Enter a name"), (selectedLanguage === 'ES' ? "Ingresa un nombre para la categoría" : "Enter a name for the category"), false);
      return;
    }
    const nameExists = categorias.some(c => c.nombre.toLowerCase() === newCatName.trim().toLowerCase());
    if (nameExists) {
      triggerDynamicIsland((selectedLanguage === 'ES' ? "Ya existe" : "Already exists"), (selectedLanguage === 'ES' ? "Esta categoría ya se encuentra registrada" : "This category already exists"), false);
      return;
    }
    const newCat = {
      nombre: newCatName.trim(),
      icon: newCatIcon,
      color: newCatColor
    };
    saveCategorias([...categorias, newCat]);
    setNewCatName('');
    setIconManuallySet(false);
    triggerDynamicIsland((selectedLanguage === 'ES' ? "Añadida" : "Added"), (selectedLanguage === 'ES' ? `Categoría "${newCat.nombre}" agregada con éxito` : `Category "${newCat.nombre}" added`), true);
    playTone('success', isMuted);
    // NO cerrar el modal ni redirigir: el usuario puede seguir agregando
  };

  // Agregado rapido desde el grid de categorias sugeridas (un solo toque)
  const handleQuickAddCategory = (nombre: string, icon: string) => {
    handleTap();
    const yaExiste = categorias.some(
      c => c.nombre.toLowerCase() === nombre.toLowerCase()
    );
    if (yaExiste) {
      triggerDynamicIsland((selectedLanguage === 'ES' ? "Ya existe" : "Already exists"), (selectedLanguage === 'ES' ? `"${nombre}" ya está en tus categorías` : `"${nombre}" is already in your categories`), false);
      return;
    }
    const colorByIcon: Record<string, string> = {
      Home: '#8B5A2B', Utensils: '#F97316', Car: '#EF4444', ShoppingBag: '#EC4899',
      Plane: '#3B82F6', Sparkles: '#10B981', Heart: '#F43F5E', Scissors: '#9333EA',
      HeartPulse: '#0EA5E9', Zap: '#EAB308', GraduationCap: '#6366F1',
    };
    const newCat = { nombre, icon, color: colorByIcon[icon] || '#008B81' };
    saveCategorias([...categorias, newCat]);
    triggerDynamicIsland((selectedLanguage === 'ES' ? "Añadida" : "Added"), (selectedLanguage === 'ES' ? `Categoría "${nombre}" agregada con éxito` : `Category "${nombre}" added`), true);
    playTone('success', isMuted);
  };

  const handleDeleteCategory = (nombre: string) => {
    if (nombre === 'Otros') {
      triggerDynamicIsland((selectedLanguage === 'ES' ? "No permitido" : "Not allowed"), (selectedLanguage === 'ES' ? "La categoría de respaldo no se puede borrar" : "The fallback category cannot be deleted"), false);
      return;
    }
    // --- NUEVO: bloquear si tiene gastos asociados ---
    const gastosAsociados = transacciones.filter(
      t => t.tipo === 'Gasto' &&
      (t.categoria || '').toLowerCase() === nombre.toLowerCase()
    ).length;
    if (gastosAsociados > 0) {
      // Cerrar modal primero para que la notificacion sea visible
      setShowManageCategories(false);
      setTimeout(() => {
        triggerDynamicIsland(
          selectedLanguage === 'ES' ? 'No permitido' : 'Not allowed',
          selectedLanguage === 'ES'
            ? `No puedes eliminar "${nombre}" porque tiene ${gastosAsociados} gasto(s) asociado(s). Reasigna los gastos primero.`
            : `Cannot delete "${nombre}" — it has ${gastosAsociados} associated expense(s). Reassign them first.`,
          false
        );
      }, 300); // esperar a que cierre el modal
      return;
    }
    // --- FIN NUEVO ---
    requestConfirmation(
      selectedLanguage === 'ES' ? "Eliminar Categoría" : "Delete Category",
      selectedLanguage === 'ES' ? `¿Estás seguro de que quieres eliminar la categoría "${nombre}"?` : `Are you sure you want to delete the category "${nombre}"?`,
      () => {
        const filtered = categorias.filter(c => c.nombre !== nombre);
        saveCategorias(filtered);
        triggerDynamicIsland((selectedLanguage === 'ES' ? "Eliminada" : "Deleted"), (selectedLanguage === 'ES' ? `Categoría "${nombre}" borrada` : `Category "${nombre}" deleted`), false);
        playTone('delete', isMuted);
        
        // Smoothly close categories modal and navigate home
        setShowManageCategories(false);
        setActiveTab('finance');
      }
    );
  };

  const simulateCloudSync = () => {    playTone('voice', isMuted);
    triggerDynamicIsland("FinDream Cloud", (selectedLanguage === 'ES' ? "Comenzando respaldo..." : "Starting backup..."), true);
    
    setTimeout(() => {      const now = new Date();
      
      playTone('success', isMuted);
      triggerDynamicIsland((selectedLanguage === 'ES' ? "Nube actualizada" : "Cloud updated"), (selectedLanguage === 'ES' ? "Sincronización completa" : "Sync complete"), true);
    }, 2000);
  };

  // Find max category value to scale progress indicators proportionally
  const montosDeCategorias = categorias.map(c => getCategoriaMonto(c.nombre));
  const maxCategoriaMonto = Math.max(...montosDeCategorias, 1);

  // Dynamic calculation of highest spending category for the Cloud AI predictions tab
  const getMajorGastoCat = (): { nombre: string; total: number; color: string; percentage: number } => {
    let maxVal = -1;
    let maxCat = 'Ninguno';
    let color = '#6B7280';
    
    categorias.forEach(c => {
      const v = getCategoriaMonto(c.nombre);
      if (v > maxVal) {
        maxVal = v;
        maxCat = c.nombre;
        color = c.color;
      }
    });

    const totalEgresos = totalPasivos;
    const pct = totalEgresos > 0 ? Math.round((maxVal / totalEgresos) * 100) : 0;
    
    return {
      nombre: maxCat,
      total: maxVal,
      color,
      percentage: pct
    };
  };

  const majorGasto = getMajorGastoCat();

  // App Main Render within optional Simulator Screen
  // Datos del país activo (sin field `paisMoneda` = Colombia). Los sueños se separan por país y no se convierten (QA M8).
  const monedaPaisActivo = effectiveCountry === 'CL' ? 'CLP' : 'COP';
  const transaccionesPais = useMemo(
    () => delPais(transacciones, monedaPaisActivo),
    [transacciones, monedaPaisActivo]
  );
  const suenosPais = useMemo(
    () => delPais(suenos, monedaPaisActivo),
    [suenos, monedaPaisActivo]
  );
  const recurrentesPais = useMemo(
    () => delPais(gastosRecurrentes, monedaPaisActivo),
    [gastosRecurrentes, monedaPaisActivo]
  );

  const renderAppContent = () => {
    if (isAppLocked) {
      return (
        <div id="ios-lock-screen" className="flex flex-col h-full bg-[#0d0e14] text-white p-6 justify-between relative overflow-y-auto">
          {lockIsScanning && (
            <div className="absolute inset-0 bg-[#0d0e14]/98 z-50 flex flex-col items-center justify-center p-6 space-y-4 animate-fade-in text-center">
              <div className="relative flex items-center justify-center w-28 h-28">
                {/* Scanning radar circles */}
                <div className="absolute inset-0 bg-teal-500 rounded-full animate-ping opacity-25" />
                <div className="absolute -inset-4 bg-teal-500/10 rounded-full animate-pulse opacity-20" />
                <div className="w-20 h-20 rounded-full border-4 border-dashed border-teal-500 animate-spin flex items-center justify-center bg-slate-900 shadow-xl relative animate-pulse">
                  <Fingerprint className="w-10 h-10 text-teal-400" />
                </div>
                <div className="absolute h-0.5 w-16 bg-teal-400 rounded-full top-[42%] left-[21%] animate-bounce shadow-[0_0_12px_rgba(45,212,191,0.8)]" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-black text-white uppercase tracking-widest">
                  {selectedLanguage === 'ES' ? 'Verificando Identidad...' : 'Confirming Identity...'}
                </p>
                <p className="text-xs text-slate-500 font-bold">
                  {selectedLanguage === 'ES' 
                    ? 'Iniciando módulo seguro FaceID / Biometría' 
                    : 'Initializing hardware enclave biometric scanner'}
                </p>
              </div>
            </div>
          )}

          {/* Header */}
          <div className="text-center pt-8 space-y-4">
            <div className="mx-auto w-16 h-16 bg-gradient-to-tr from-teal-500 to-[#312E81] rounded-2xl flex items-center justify-center shadow-lg border border-teal-400/30">
              <Shield className="w-8 h-8 text-teal-300 animate-pulse" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight">
                {selectedLanguage === 'ES' ? 'Acceso Seguro FinDream' : 'Secure Access FinDream'}
              </h2>
              <p className="text-xs font-bold text-teal-400 mt-1 uppercase tracking-widest">
                {userProfile.nombre ? `Hola, ${userProfile.nombre}` : (selectedLanguage === 'ES' ? 'Hola de nuevo' : 'Hello again')}
              </p>
            </div>
          </div>

          {/* Body Passcode / Password Form */}
          <div className="space-y-6 my-auto pt-6">
            <p className="text-[11px] text-center font-bold text-slate-500 leading-tight">
              {selectedLanguage === 'ES' 
                ? 'Ingresa tu contraseña de usuario o utiliza FaceID para ingresar' 
                : 'Enter your profile password or bypass with rapid biometrics scan'}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                playTone('tap', isMuted);
                
                const currentUser = auth.currentUser;
                const onUnlockOk = () => {
                  setLockStatus({ type: 'success', text: selectedLanguage === 'ES' ? '¡Identidad Confirmada!' : 'Identity Confirmed!' });
                  playTone('success', isMuted);
                  setTimeout(() => {
                    setIsAppLocked(false);
                    setLockPasswordInput('');
                    setLockStatus({ type: '', text: '' });
                  }, 600);
                };
                if (currentUser && currentUser.email && lockPasswordInput) {
                  const pwd = lockPasswordInput;
                  import('firebase/auth').then(({ EmailAuthProvider, reauthenticateWithCredential }) =>
                    reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email!, pwd))
                  ).then(onUnlockOk).catch(() => {
                    setLockStatus({
                      type: 'error',
                      text: selectedLanguage === 'ES'
                        ? 'Contraseña incorrecta. Inténtalo de nuevo.'
                        : 'Incorrect password. Try again.'
                    });
                  });
                } else {
                  setLockStatus({ 
                    type: 'error', 
                    text: selectedLanguage === 'ES' 
                      ? 'Contraseña o PIN incorrecto. Inténtalo de nuevo.' 
                      : 'Incorrect passcode/password. Try again.' 
                  });
                  playTone('delete', isMuted);
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="text-[11px] uppercase font-black tracking-wider text-slate-500 block mb-1">
                  {selectedLanguage === 'ES' ? 'Contraseña o PIN de Seguridad' : 'Security Passcode / Password'}
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-xs">🔑</span>
                  <input
                    type="password"
                    required
                    placeholder={selectedLanguage === 'ES' ? 'Ingresa tu PIN / Clave' : 'Enter your key'}
                    value={lockPasswordInput}
                    onChange={(e) => setLockPasswordInput(e.target.value)}
                    className="w-full bg-slate-900/90 border border-slate-800 rounded-xl py-3 pl-10 pr-4 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent text-center"
                  />
                </div>
              </div>

              {lockStatus.text && (
                <div className={`p-2.5 rounded-lg border text-center text-[10.5px] font-bold ${
                  lockStatus.type === 'success' 
                    ? 'bg-teal-950/40 border-teal-900 text-teal-400' 
                    : 'bg-rose-950/40 border-rose-950 text-rose-400'
                }`}>
                  {lockStatus.text}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-gradient-to-r from-teal-600 to-[#312E81] text-white font-black text-xs uppercase tracking-wider rounded-xl hover:opacity-95 shadow-lg active:scale-98 transition flex items-center justify-center gap-1.5 cursor-pointer text-center"
              >
                <Check className="w-4 h-4" />
                <span>{selectedLanguage === 'ES' ? 'Confirmar Identidad' : 'Confirm Identity'}</span>
              </button>
            </form>

            <div className="flex items-center gap-3 py-1">
              <hr className="flex-1 border-slate-800" />
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">
                {selectedLanguage === 'ES' ? 'Acceso rápido' : 'Fast Access'}
              </span>
              <hr className="flex-1 border-slate-800" />
            </div>

            {/* Quick biometric trigger */}
            <button
              type="button"
              onClick={() => {
                playTone('tap', isMuted);
                setLockIsScanning(true);
                setTimeout(() => {
                  setLockIsScanning(false);
                  playTone('success', isMuted);
                  setIsAppLocked(false);
                  triggerDynamicIsland(
                    selectedLanguage === 'ES' ? "FaceID Verificado" : "FaceID Verified",
                    selectedLanguage === 'ES' ? "Acceso concedido con éxito." : "Authorized successfully.",
                    true
                  );
                }, 1400);
              }}
              className="w-full py-3 bg-slate-900 hover:bg-slate-900 border border-slate-800 hover:border-teal-500/50 rounded-xl text-xs font-black text-teal-400 flex items-center justify-center gap-2.5 transition active:scale-97 cursor-pointer group"
            >
              <div className="relative">
                <Fingerprint className="w-5 h-5 text-teal-400 group-hover:scale-110 transition-all animate-pulse" />
                <ScanFace className="w-3.5 h-3.5 text-teal-300 absolute -bottom-1 -right-1 bg-slate-900 rounded-full p-0.2" />
              </div>
              <span>{selectedLanguage === 'ES' ? 'Ingresar con FaceID' : 'Log In with FaceID'}</span>
            </button>
          </div>

          {/* Footer brand info */}
          <div className="text-center pt-2 text-[11px] text-gray-500 space-y-1">
            <p>© FinDream FaceID Enclave Security.</p>
          </div>
        </div>
      );
    }

    return (
      <div id="ios-app-container" className="flex flex-col h-full bg-[#f4f5f9] text-gray-950 overflow-hidden relative lg:pl-[72px] xl:pl-60">
      {/* Escritorio (≥1024 px): barra lateral en lugar de la barra inferior y los «+» flotantes (JAR-29, fase 1) */}
      <BarraLateral
        idioma={selectedLanguage === 'ES' ? 'ES' : 'EN'}
        pestanaActiva={pestanaActivaPrincipal(activeTab)}
        onPestana={(id) => {
          handleTap();
          entradaTocadaRef.current = true;
          setActiveTab(id);
          document.getElementById("main-scroll-container")?.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onAgregar={() => {
          if (plan.estado.bloqueaEscritura) { handleTap(); puedeEditarDatos(); setIsPlanesOpen(true); return; }
          if (!isAddingOpen) {
            handleTap();
            setInitialTransactionForModal(null);
            setPopupInitialChoice('form');
            setIsAddingOpen(true);
            setShowPlusHint(false);
            try { localStorage.setItem('findream_plus_hint_dismissed', 'true'); } catch {}
          }
        }}
        onNuevoRecurrente={(tipo) => {
          handleTap();
          if (plan.estado.bloqueaEscritura) { puedeEditarDatos(); setIsPlanesOpen(true); return; }
          entradaTocadaRef.current = true;
          setActiveTab('finance');
          setActiveBalanceSubTab('recurrentes');
          pedirNuevoRecurrente(tipo);
        }}
        onMiCuenta={() => { handleTap(); setIsCuentaOpen(true); }}
        etiquetaMiCuenta={t('mi_cuenta')}
        inicialUsuario={userProfile.nombre ? userProfile.nombre.charAt(0).toUpperCase() : 'P'}
        sugerencia={showPluHint && activeTab !== 'insights' && (activeTab !== 'finance' || activeBalanceSubTab !== 'recurrentes') ? {
          texto: selectedLanguage === 'ES' ? '✨ ¡Prueba importar tu extracto bancario!' : '✨ Try importing your bank statement!',
          etiquetaCerrar: selectedLanguage === 'ES' ? 'Cerrar sugerencia' : 'Dismiss tip',
          onCerrar: () => { setShowPlusHint(false); try { localStorage.setItem('findream_plus_hint_dismissed', 'true'); } catch {} },
        } : null}
      />
      {/* iOS App Top Bar Style */}
      <div className="flex justify-between items-center gap-2 px-4 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-3 bg-white border-b border-gray-100 sticky top-0 z-20 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Detailed beautiful turquoise vector logo of FinDream attached reference */}
          <div className="relative w-11 h-11 flex items-center justify-center bg-white rounded-xl border border-teal-100 p-0.5 flex-shrink-0 shadow-xs lg:hidden">
            <FinDreamLogo size="sm" variant="icon-only" animated={false} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[17px] font-black tracking-tight text-slate-900 leading-tight flex items-center gap-1.5 min-w-0">
              <span className="min-w-0 break-words line-clamp-2">{activeTab === 'finance' 
                ? t('tab_resumen') 
                : activeTab === 'cloud' 
                  ? t('tab_sueno') 
                  : activeTab === 'productos' 
                    ? t('tab_productos') 
                    : activeTab === 'portafolios'
                      ? t('tab_portafolio')
                      : activeTab === 'suscripciones'
                        ? t('tab_suscripciones')
                        : activeTab === 'ruta'
                          ? t('MI_RUTA')
                        : activeTab === 'recurrentes'
                          ? (selectedLanguage === 'ES' ? 'Recurrentes' : 'Recurring')
                          : t('tab_insights')}</span>
              <span className="shrink-0">{effectiveCountry === 'CO' ? '🇨🇴' : '🇨🇱'}</span>
            </h1>
          </div>
        </div>

        {/* --- COUNTRY, LANGUAGE AND USER PROFILE SECTION --- */}
        <div className="flex items-center gap-1.5 flex-shrink-0 ml-auto">
          {/* País e idioma se cambian desde Mi Cuenta > Preferencias */}
          {/* Selector de país CO/CL (JAR-31): cambia la vista y deja ese país como el de defecto al abrir. */}
          {MULTIPAIS_HABILITADO && (
            <div
              id="selector-pais-cabecera"
              role="group"
              aria-label={selectedLanguage === 'ES' ? 'País' : 'Country'}
              title={selectedLanguage === 'ES' ? 'Cambiar de país. El país elegido queda como el de defecto al abrir.' : 'Change country. The chosen country becomes the default when opening.'}
              className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 border border-slate-200"
            >
              {(['CO', 'CL'] as const).map((pais) => {
                const activo = effectiveCountry === pais;
                const nombre = pais === 'CO' ? (selectedLanguage === 'ES' ? 'Colombia (COP)' : 'Colombia (COP)') : 'Chile (CLP)';
                return (
                  <button
                    key={pais}
                    type="button"
                    aria-pressed={activo}
                    aria-label={nombre}
                    onClick={() => { if (activo) return; handleTap(); cambiarPaisConAviso(pais); }}
                    className={'min-h-[40px] min-w-[40px] px-1.5 rounded-[10px] flex items-center justify-center gap-1 text-[11px] font-black transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00897B] focus-visible:ring-offset-1 ' + (activo ? 'bg-white text-[#00796B] shadow-sm ring-1 ring-[#00897B]/30' : 'text-slate-500 hover:text-slate-700')}
                  >
                    <span aria-hidden="true" className="text-[15px] leading-none">{pais === 'CO' ? '🇨🇴' : '🇨🇱'}</span>
                    <span className="hidden min-[360px]:inline">{pais}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* --- MI CUENTA BUTTON --- */}
          <button
            id="btn-mi-cuenta"
            aria-label={t('mi_cuenta')}
            title={t('mi_cuenta')}
            onClick={() => { handleTap(); setIsCuentaOpen(true); }}
            className="lg:hidden flex items-center gap-1 px-2 py-1 bg-gradient-to-tr from-[#00897B]/5 to-[#00897B]/15 hover:from-[#00897B]/15 hover:to-[#00897B]/25 text-[#00796B] rounded-xl text-[10.5px] font-black tracking-tight transition-all cursor-pointer border border-[#00897B]/20 active:scale-95 shadow-sm"
          >
            <div className="w-4.5 h-4.5 rounded-full bg-[#00897B] text-white flex items-center justify-center font-bold text-[9px]">
              {userProfile.nombre ? userProfile.nombre.charAt(0).toUpperCase() : 'P'}
            </div>
            <span className="font-extrabold whitespace-nowrap hidden min-[430px]:inline">{t('mi_cuenta')}</span>
          </button>
        </div>
      </div>

      {/* Plan terminado (solo lectura) o prueba por terminar */}
      {plan.activos && <BannerPlan idioma={idiomaPlanes} estado={plan.estado} onVerPlanes={() => setIsPlanesOpen(true)} />}

      {/* Main Screen Scroll Viewport */}
      <div id="main-scroll-container" className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar pb-6 mb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] relative lg:mb-0">
        {/* Escritorio: ancho máximo centrado. En móvil «contents» no crea caja (sin cambios). */}
        <div id="contenido-escritorio" className="contents lg:block lg:max-w-6xl xl:max-w-7xl lg:mx-auto lg:w-full lg:px-8">
        {/* Secciones de «Movimientos»: Balance, Suscripciones, Tarjetas y cuentas, Activos (UX 1, A5) */}
        {esSeccionDeMovimientos(activeTab) && (
          <nav aria-label={tn.navMovimientos} className="px-5 pt-4 -mb-2">
            {/* Etiquetas cortas y con salto de línea: a 375 px «Tarjetas y cue…» se cortaba (revisión UX de PRs) */}
            <div className="flex flex-wrap gap-2">
              {SECCIONES_MOVIMIENTOS.map(sec => {
                const activa = activeTab === sec.tab;
                return (
                  <button
                    key={sec.tab}
                    type="button"
                    aria-current={activa ? 'page' : undefined}
                    onClick={() => { handleTap(); setActiveTab(sec.tab); }}
                    className={`min-h-[40px] px-3.5 rounded-full text-xs font-black whitespace-nowrap border transition ${activa ? 'bg-[#00796B] text-white border-[#00796B]' : 'bg-white text-slate-700 border-slate-300 hover:border-teal-400'}`}
                  >
                    <span aria-hidden="true">{sec.emoji}</span> {sec.etiqueta[selectedLanguage]}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
        {/* B15 (UX PR #59): acceso discreto a «Por confirmar» desde Movimientos, solo si hay avisos del país activo. */}
        {activeTab === 'finance' && cargaCorreo.activa && Boolean(planUid) && (() => {
          const paisCorreo = effectiveCountry === 'CL' ? 'CL' : 'CO';
          const n = cargaCorreo.pendientes.filter(p => p.pais === paisCorreo).length;
          if (n === 0) return null;
          const es = selectedLanguage !== 'EN';
          return (
            <div className="px-5 pt-3">
              <button
                type="button"
                data-testid="acceso-por-confirmar"
                onClick={() => setPorConfirmarAbierto(true)}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full border border-teal-200 bg-teal-50 text-[#00796B] text-xs font-bold cursor-pointer hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00796B] focus-visible:ring-offset-2"
              >
                <Inbox className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{es ? (n === 1 ? '1 aviso por confirmar' : `${n} avisos por confirmar`) : (n === 1 ? '1 alert to confirm' : `${n} alerts to confirm`)}</span>
              </button>
            </div>
          );
        })()}
        {activeTab === 'finance' ? (
          <LimiteCargaPantalla idioma={selectedLanguage} onReintentar={() => cargaResumen.reintentar()} recargarSiNoExiste={() => { guardarPestanaParaRecarga(activeTab); return cargaResumen.recargarSiNoExiste(); }}><React.Suspense fallback={<EsqueletoPestana idioma={selectedLanguage} />}>
          <cargaResumen.Vista
            activeBalanceSubTab={activeBalanceSubTab}
            busquedaGasto={busquedaGasto}
            categorias={categorias}
            cuotaDetailTx={cuotaDetailTx}
            effectiveCountry={effectiveCountry}
            expandedMovCuota={expandedMovCuota}
            filterTransactions={filterTransactions}
            filtroSeleccionado={filtroSeleccionado}
            formatLocalYYYYMMDD={formatLocalYYYYMMDD}
            formatSafeDateString={formatSafeDateString}
            gastosRecurrentes={gastosRecurrentes}
            getCategoriaMonto={getCategoriaMonto}
            handleBorrarTransaccion={handleBorrarTransaccion}
            handleClearAll={handleClearAll}
            handleEliminarPresupuesto={handleEliminarPresupuesto}
            handleGuardarPresupuesto={handleGuardarPresupuesto}
            handleTap={handleTap}
            hideBalances={hideBalances}
            hoveredSlice={hoveredSlice}
            isMuted={isMuted}
            maxCategoriaMonto={maxCategoriaMonto}
            monedaPresupuesto={monedaPresupuesto}
            notifPresupuesto={notifPresupuesto}
            ordenSeleccionado={ordenSeleccionado}
            presupuestos={presupuestos}
            rangoFin={rangoFin}
            rangoInicio={rangoInicio}
            saveGastosRecurrentes={saveGastosRecurrentes}
            selectedLanguage={selectedLanguage}
            setActiveBalanceSubTab={setActiveBalanceSubTab}
            setBusquedaGasto={setBusquedaGasto}
            setCuotaDetailTx={setCuotaDetailTx}
            setEditingTransaction={setEditingTransaction}
            setExpandedMovCuota={setExpandedMovCuota}
            setFiltroSeleccionado={setFiltroSeleccionado}
            setHideBalances={setHideBalances}
            setHoveredSlice={setHoveredSlice}
            setInitialTransactionForModal={setInitialTransactionForModal}
            setIsAddingOpen={setIsAddingOpen}
            setOrdenSeleccionado={setOrdenSeleccionado}
            setPopupInitialChoice={setPopupInitialChoice}
            setQuickAddCategory={setQuickAddCategory}
            setQuickAddDescripcion={setQuickAddDescripcion}
            setQuickAddFecha={setQuickAddFecha}
            setQuickAddFormaPago={setQuickAddFormaPago}
            setQuickAddMonto={setQuickAddMonto}
            setQuickAddOpen={setQuickAddOpen}
            setRangoFin={setRangoFin}
            setRangoInicio={setRangoInicio}
            setShowManageCategories={setShowManageCategories}
            t={t}
            totalActivos={totalActivos}
            totalPasivos={totalPasivos}
            totalRecurrentesPeriodo={totalRecurrentesPeriodo}
            transacciones={transacciones}
            transaccionesFiltradas={transaccionesFiltradas}
            transaccionesFiltradasLista={transaccionesFiltradasLista}
            transaccionesPais={transaccionesPais}
            translateCategory={translateCategory}
            triggerDynamicIsland={triggerDynamicIsland}
            CATEGORIAS_PREDEFINIDAS={CATEGORIAS_PREDEFINIDAS}
            playTone={playTone}
            renderCategoriaIcon={renderCategoriaIcon}
            preguntarPrako={{ etiqueta: tn.preguntaBalance, onClick: () => abrirPrako(tn.preguntaBalanceTexto) }}
          />
          </React.Suspense></LimiteCargaPantalla>
        ) : activeTab === 'cloud' ? (
          <LimiteCargaPantalla idioma={selectedLanguage} onReintentar={() => cargaSuenos.reintentar()} recargarSiNoExiste={() => { guardarPestanaParaRecarga(activeTab); return cargaSuenos.recargarSiNoExiste(); }}><React.Suspense fallback={<EsqueletoSuenoDiferido idioma={selectedLanguage} />}>
          <cargaSuenos.Vista
            activeSuenoId={activeSuenoId}
            effectiveCountry={effectiveCountry}
            handleAddSueno={handleAddSueno}
            handleDeleteSueno={handleDeleteSueno}
            handleSelectSueno={handleSelectSueno}
            handleUpdateSueno={handleUpdateSueno}
            realAhorroNeto={realAhorroNeto}
            saveUserProfileData={saveUserProfileData}
            selectedCountry={selectedCountry}
            selectedLanguage={selectedLanguage}
            suenos={suenos}
            suenosPais={suenosPais}
            totalActivos={totalActivos}
            totalPasivos={totalPasivos}
            transacciones={transacciones}
            userProfile={userProfile}
            valorUF={valorUF}
            preguntarPrako={{ etiqueta: tn.preguntaSueno, onClick: (nombre) => abrirPrako(tn.preguntaSuenoTexto(nombre)) }}
            cargando={!datosCargados && isLocalMode !== true && !esperaDatosAgotada}
          />
          </React.Suspense></LimiteCargaPantalla>
        ) : activeTab === 'productos' ? (
          <ProductosPanel
            isListeningCustomProduct={isListeningCustomProduct}
            startCustomProductSpeechRecognition={startCustomProductSpeechRecognition}
            activeBanks={activeBanks}
            activeFranchises={activeFranchises}
            activeProductSubTab={activeProductSubTab}
            activeProducts={activeProducts}
            customProductError={customProductError}
            customProductQuery={customProductQuery}
            customProductRecommendations={customProductRecommendations}
            editingProducto={editingProducto}
            effectiveCountry={effectiveCountry}
            getProductUtilizado={getProductUtilizado}
            getRecommendedProducts={getRecommendedProducts}
            handleCustomProductSearch={handleCustomProductSearch}
            handleLinkRecommendedProduct={handleLinkRecommendedProduct}
            handleTap={handleTap}
            isMuted={isMuted}
            isSearchingCustomProducts={isSearchingCustomProducts}
            matchesFilter={matchesFilter}
            playTone={playTone}
            portfolioFilter={portfolioFilter}
            rates={rates}
            recommendationMode={recommendationMode}
            saveUserProfileData={saveUserProfileData}
            selectedLanguage={selectedLanguage}
            setActiveProductSubTab={setActiveProductSubTab}
            setCustomProductQuery={setCustomProductQuery}
            setCustomProductRecommendations={setCustomProductRecommendations}
            setEditingProducto={setEditingProducto}
            setRecommendationMode={setRecommendationMode}
            setShowAddProductTab={setShowAddProductTab}
            showAddProductTab={showAddProductTab}
            startEditingProducto={startEditingProducto}
            t={t}
            transacciones={transacciones}
            translateFranchise={translateFranchise}
            translateProduct={translateProduct}
            triggerDynamicIsland={triggerDynamicIsland}
            userProfile={userProfile}
          />
        ) : activeTab === 'portafolios' ? (
          <PortafolioPanel
            selectedLanguage={selectedLanguage}
            effectiveCountry={effectiveCountry}
            userProfile={userProfile}
            nuevoPortafolio={nuevoPortafolio}
            setNuevoPortafolio={setNuevoPortafolio}
            errorPortafolio={errorPortafolio}
            formatCurrency={formatCurrency}
            handleTap={handleTap}
            handleAddPortafolio={handleAddPortafolio}
            handleDeletePortafolio={handleDeletePortafolio}
            startEditingPortafolio={startEditingPortafolio}
          />
        ) : activeTab === 'insights' ? (
          <InsightsPanel
            totalActivos={totalActivos}
            totalPasivos={totalPasivos}
            triggerDynamicIsland={triggerDynamicIsland}
            selectedLanguage={selectedLanguage}
            selectedCountry={selectedCountry}
            effectiveCountry={effectiveCountry}
            userProfile={userProfile}
            categorias={categorias}
            saveCategorias={saveCategorias}
            transacciones={transacciones}
            saveTransacciones={saveTransacciones}
            suenos={suenos}
            suenosPais={suenosPais}
            saveSuenosList={saveSuenosList}
            activeSuenoId={activeSuenoId}
            suscripciones={suscripciones}
            saveSuscripcionesList={saveSuscripcionesList}
            gastosRecurrentes={gastosRecurrentes}
            saveUserProfileData={saveUserProfileData}
            filtroSeleccionado={filtroSeleccionado}
            isMuted={isMuted}
            playTone={playTone}
            translateCategory={translateCategory}
            formatCurrency={formatCurrency}
            majorGasto={majorGasto}
            t={t}
            handleTap={handleTap}
            activeInsightSubTab={activeInsightSubTab}
            setActiveInsightSubTab={setActiveInsightSubTab}
            setActiveTab={setActiveTab}
            chatMessages={chatMessages}
            setChatMessages={setChatMessages}
            askPdfPassword={askPdfPassword}
            getMergedPaymentMethods={getMergedPaymentMethods}
            triggerDuplicatesModal={triggerDuplicatesModal}
            preguntaPrako={preguntaPrako}
            onPreguntaUsada={() => setPreguntaPrako(null)}
          />
        ) : activeTab === 'suscripciones' ? (
          <SuscripcionesPanel
            suscripciones={suscripciones}
            saveSuscripcionesList={saveSuscripcionesList}
            selectedCountry={effectiveCountry}
            selectedLanguage={selectedLanguage}
            autoOpenAdd={autoOpenSubModal}
            onAddOpened={() => setAutoOpenSubModal(false)}
          />
        ) : activeTab === 'ruta' ? (
          <RutaFinanciera
            selectedLanguage={selectedLanguage}
            userProfile={userProfile}
            transaccionesPais={transaccionesPais}
            suenosPais={suenosPais}
            recurrentesPais={recurrentesPais}
            handleTap={handleTap}
            setActiveTab={setActiveTab}
            setActiveBalanceSubTab={setActiveBalanceSubTab}
          />
        ) : null}
        </div>
      </div>

      {/* Hint animado en el boton '+' */}
      {showPluHint && activeTab !== 'insights' && (activeTab !== 'finance' || activeBalanceSubTab !== 'recurrentes') && (
        <div 
          className="absolute left-1/2 -translate-x-1/2 z-50 lg:hidden"
          style={{
            bottom: 'calc(4rem + 45px + env(safe-area-inset-bottom, 0px))'
          }}
        >
          <div role="status" className="relative bg-[#312E81] text-white text-[11px] font-black pl-4 pr-1.5 py-1.5 rounded-2xl shadow-xl whitespace-nowrap animate-bounce border border-indigo-700 flex items-center gap-1.5">
            {selectedLanguage === 'ES' ? '✨ ¡Prueba importar tu extracto bancario!' : '✨ Try importing your bank statement!'}
            {/* Se puede cerrar (y se oculta solo) para no tapar montos (QA B8) */}
            <button
              type="button"
              onClick={() => { setShowPlusHint(false); try { localStorage.setItem('findream_plus_hint_dismissed', 'true'); } catch {} }}
              aria-label={selectedLanguage === 'ES' ? 'Cerrar sugerencia' : 'Dismiss tip'}
              className="ml-1 w-6 h-6 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#312E81] rotate-45 border-r border-b border-indigo-700" />
          </div>
        </div>
      )}

      {/* Floating Action Button (Moved to bottom right to avoid overlap with 5 tabs) */}
      {activeTab !== 'insights' && (activeTab !== 'finance' || activeBalanceSubTab !== 'recurrentes') && !(activeTab === 'cloud' && formularioSuenoAbierto) && (
        <div className="absolute left-1/2 -translate-x-1/2 z-40 lg:hidden"
          style={{
            bottom: 'calc(4rem - 11px + env(safe-area-inset-bottom, 0px))'
          }}>
          <button
            id="btn-center-plus"
            onMouseDown={startPressLong}
            onMouseUp={endPressLong}
            onMouseLeave={cancelPressLong}
            onTouchStart={startPressLong}
            onTouchEnd={(e) => { e.preventDefault(); endPressLong(e); }}
            onClick={() => {
              if (plan.estado.bloqueaEscritura) { handleTap(); puedeEditarDatos(); setIsPlanesOpen(true); return; }
              if (!isAddingOpen) {
                handleTap();
                setInitialTransactionForModal(null);
                // El «+» abre directo el formulario Gasto | Ingreso (UX 1, M1); voz, documento y Sheets quedan en «Más formas»
                setPopupInitialChoice('form');
                setIsAddingOpen(true);
                setShowPlusHint(false);
                try { localStorage.setItem('findream_plus_hint_dismissed', 'true'); } catch {}
              }
            }}
            className="w-14 h-14 bg-[#0d9488] rounded-full flex items-center justify-center text-white border-[3px] border-white shadow-lg active:scale-95 duration-200 cursor-pointer select-none"
            aria-label={selectedLanguage === 'ES' ? 'Agregar movimiento' : 'Add transaction'}
            title={selectedLanguage === 'ES' ? 'Toca para registrar; mantén presionado para dictar con voz' : 'Tap to add; press and hold to dictate by voice'}
          >
            <Plus className="w-7 h-7 stroke-[3px]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Barra inferior: 4 pestañas y el «+» al centro (UX 1, A5) */}
      <nav id="bottom-nav-scroll" aria-label={tn.navPrincipal} className="absolute bottom-0 inset-x-0 h-[calc(4rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-white/95 backdrop-blur-md border-t border-gray-200 grid grid-cols-5 items-center justify-items-center z-30 shadow-[0_-4px_12px_rgba(0,0,0,0.03)] px-1 overflow-hidden lg:hidden">
        {[...PESTANAS_PRINCIPALES.slice(0, 2), null, ...PESTANAS_PRINCIPALES.slice(2)].map((tab, i) => {
          if (!tab) return <div key="centro" className="w-full h-8 pointer-events-none" aria-hidden="true" />;
          const isActive = pestanaActivaPrincipal(activeTab) === tab.id;
          const etiqueta = tab.etiqueta[selectedLanguage];
          return (
            <button
              key={`btn-${tab.id}`}
              id={`tab-btn-${tab.id}`}
              type="button"
              aria-label={etiqueta}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                handleTap();
                entradaTocadaRef.current = true;
                setActiveTab(tab.id);
                document.getElementById("main-scroll-container")?.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`flex flex-col items-center justify-center w-full min-h-[48px] py-1 transition-all cursor-pointer select-none ${isActive ? "text-[#00796B]" : "text-slate-500"}`}
            >
              {tab.icono === "Navigation" && <Navigation className="w-5.5 h-5.5 stroke-[2.5px]" aria-hidden="true" />}
              {tab.icono === "Wallet" && <Wallet className="w-5.5 h-5.5 stroke-[2.5px]" aria-hidden="true" />}
              {tab.icono === "Cloud" && <Cloud className="w-5.5 h-5.5 stroke-[2.5px]" aria-hidden="true" />}
              {tab.icono === "Sparkles" && <Sparkles className="w-5.5 h-5.5 stroke-[2.5px]" aria-hidden="true" />}
              <span className={`text-[10px] mt-1 leading-tight text-center w-full whitespace-nowrap ${isActive ? 'font-black' : 'font-bold'}`} lang={selectedLanguage === 'ES' ? 'es' : 'en'}>
                {etiqueta}
              </span>
            </button>
          );
        })}
      </nav>

      {/* --- ADDING DIALOG/BOTTOM SHEET (Aesthetic Apple iOS-style drawer modal bottom sheet) --- */}
      <AnimatePresence>
        {showManageCategories && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowManageCategories(false)}
              className="absolute inset-0 bg-black/60 z-40 backdrop-blur-[2px]"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
              transition={{ type: 'spring', damping: 24, stiffness: 220 }}
              className="absolute bottom-0 inset-x-0 bg-white rounded-t-[30px] z-50 p-6 shadow-2xl flex flex-col border-t border-slate-100 max-h-[92%] overflow-y-auto text-left"
            >
              <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-indigo-50 rounded-lg text-indigo-600">⚙️</span>
                  <h3 className="text-sm font-extrabold text-black uppercase tracking-wider">
                    {selectedLanguage === 'ES' ? 'Modificar Categoría' : 'Modify Category'}
                  </h3>
                </div>
                <button
                  aria-label={selectedLanguage === 'ES' ? 'Cerrar categorías' : 'Close categories'}
                  onClick={() => { handleTap(); setShowManageCategories(false); }}
                  className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* LIST OF CURRENT CATEGORIES */}
              <div className="space-y-2 mb-6">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500 text-left">
                  {selectedLanguage === 'ES' ? 'Categorías Activas' : 'Active Categories'}
                </h4>
                <div className="grid grid-cols-1 gap-2 max-h-[220px] overflow-y-auto pr-1">
                  {categorias.map((c) => (
                    <div key={c.nombre} className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div 
                        className="flex items-center gap-2.5 cursor-pointer flex-1"
                        onClick={() => {
                          handleTap();
                          setPrefilledCategory(c.nombre);
                          setPopupInitialChoice('form');
                          setShowManageCategories(false);
                          setIsAddingOpen(true);
                        }}
                      >
                        <div className="p-1.5 rounded-lg bg-white shadow-3xs">
                          {renderCategoriaIcon(c.icon, c.color, "w-4.5 h-4.5")}
                        </div>
                        <span className="text-xs font-extrabold text-slate-950">
                          {translateCategory(c.nombre)}
                        </span>
                      </div>

                      {c.nombre !== 'Otros' && (
                        <button
                          onClick={() => { handleTap(); handleDeleteCategory(c.nombre); }}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* ADD NEW CATEGORY PANEL */}
              <div className="border-t border-slate-100 pt-5 space-y-5">
                {/* 1. SECCIÓN DE AGREGADO RÁPIDO */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-indigo-600">
                    {selectedLanguage === 'ES' ? '1. Recomendadas (Un toque para Agregar)' : '1. Suggested (One tap to Add)'}
                  </h4>
                  <p className="text-[11px] text-slate-500 font-semibold">
                    {selectedLanguage === 'ES' ? 'Toca cualquier categoría para agregarla instantáneamente:' : 'Tap any category to instantly add it to your list:'}
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { key: 'Home', label: '\u{1F3E0} Vivienda', name: 'Vivienda' },
                      { key: 'Utensils', label: '\u{1F374} Comida', name: 'Alimentación' },
                      { key: 'Car', label: '\u{1F697} Auto', name: 'Transporte' },
                      { key: 'ShoppingBag', label: '\u{1F6CD}\u{FE0F} Compras', name: 'Compras' },
                      { key: 'Plane', label: '\u{2708}\u{FE0F} Viajes', name: 'Viajes' },
                      { key: 'Sparkles', label: '\u{2728} Especial', name: 'Cuidado Personal y Entretenimiento' },
                      { key: 'Heart', label: '\u{2764}\u{FE0F} Mascota', name: 'Mascotas' },
                      { key: 'Scissors', label: '\u{2702}\u{FE0F} Moda', name: 'Moda y Estilo' },
                      { key: 'HeartPulse', label: '\u{1FA7A} Salud', name: 'Salud' },
                      { key: 'Zap', label: '\u{26A1} Servicios', name: 'Servicios' },
                      { key: 'GraduationCap', label: '\u{1F393} Educación', name: 'Educación' }
                    ].map((iconData) => {
                      const yaExiste = categorias.some(
                        c => c.nombre.toLowerCase() === iconData.name.toLowerCase()
                      );
                      return (
                        <button
                          key={iconData.key}
                          type="button"
                          onClick={() => {
                            if (!yaExiste) {
                              handleQuickAddCategory(iconData.name, iconData.key);
                            }
                          }}
                          className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-all cursor-pointer ${
                            yaExiste
                              ? 'border-emerald-100 bg-emerald-50 text-emerald-700 font-extrabold cursor-default opacity-85'
                              : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 active:scale-95 shadow-3xs'
                          }`}
                        >
                          <span className="text-base shrink-0 mb-1">
                            {iconData.label.split(' ')[0]}
                          </span>
                          <span className="text-[9px] leading-tight font-extrabold tracking-tight block text-center truncate w-full">
                            {translateCategory(iconData.name)}
                          </span>
                          {yaExiste && (
                            <span className="text-[11px] bg-emerald-500 text-white rounded-full px-1.5 py-0.2 mt-1 scale-90">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. SECCIÓN DE CREACIÓN PERSONALIZADA */}
                <div className="border-t border-dashed border-slate-200 pt-4 space-y-3.5">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    {selectedLanguage === 'ES' ? '2. O crea una Personalizada' : '2. Or Create Custom Category'}
                  </h4>

                  <div>
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1 block">
                      {selectedLanguage === 'ES' ? 'Nombre de Categoría' : 'Category Name'}
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      maxLength={20}
                      placeholder={selectedLanguage === 'ES' ? 'Ej: Cumpleaños, Suscripciones...' : 'Ej: Birthday, Subscriptions...'}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* SELECT ICON FOR CUSTOM CATEGORY */}
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1 block">
                      {selectedLanguage === 'ES' ? 'Icono de Categoría' : 'Category Icon'}
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { key: 'Sparkles', label: '✨' },
                        { key: 'Heart', label: '❤️' },
                        { key: 'ShoppingBag', label: '🛍️' },
                        { key: 'Utensils', label: '🍴' },
                        { key: 'Car', label: '🚗' },
                        { key: 'Home', label: '🏠' },
                        { key: 'Plane', label: '✈️' },
                        { key: 'Scissors', label: '✂️' }
                      ].map((iconData) => {
                        const isSelected = newCatIcon === iconData.key;
                        return (
                          <button
                            key={iconData.key}
                            type="button"
                            onClick={() => {
                              handleTap();
                              setNewCatIcon(iconData.key);
                              setIconManuallySet(true);
                            }}
                            className={`p-2 rounded-xl border text-base font-bold flex flex-col items-center justify-center transition-all cursor-pointer ${
                              isSelected
                                ? 'border-[#312E81] bg-indigo-50 leading-none shadow-3xs ring-2 ring-[#312E81]/30 scale-102'
                                : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                            }`}
                          >
                            <span>{iconData.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* COLOR CHOOSER */}
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1.5 block">
                      {selectedLanguage === 'ES' ? 'Color de Categoría' : 'Category Color'}
                    </label>
                    <div className="flex flex-wrap gap-2.5">
                      {[
                        '#8B5A2B', // Brown
                        '#F97316', // Orange
                        '#EF4444', // Red
                        '#EC4899', // Pink
                        '#3B82F6', // Blue
                        '#10B981', // Emerald
                        '#F43F5E', // Rose
                        '#9333EA', // Purple
                        '#14B8A6', // Teal
                        '#EAB308', // Yellow
                        '#6366F1'  // Indigo
                      ].map((col) => {
                        const isSel = newCatColor === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => { handleTap(); setNewCatColor(col); }}
                            className={`w-6 h-6 rounded-full border transition-all cursor-pointer flex items-center justify-center ${
                              isSel ? 'ring-2 ring-indigo-700 scale-110 shadow-3xs border-white' : 'border-transparent hover:scale-105'
                            }`}
                            style={{ backgroundColor: col }}
                          >
                            {isSel && <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CONFIRM ADD BUTTON */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleAddCategory();
                    }}
                    className="w-full py-3 bg-gradient-to-r from-teal-600 to-[#312E81] text-white font-black text-xs uppercase tracking-wider rounded-xl hover:opacity-95 shadow-lg active:scale-98 transition flex items-center justify-center gap-1.5 cursor-pointer mt-2"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{selectedLanguage === 'ES' ? 'Confirmar Nueva Categoría' : 'Confirm New Category'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}

        {isAddingOpen && (
          <>
            {/* Backdrop Overlay slider block */}
            <motion.div
              id="sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddingOpen(false)}
              className="absolute inset-0 bg-black/60 z-40 backdrop-blur-[2px]"
            />

            {/* iOS Bottom Sheet Sheet core */}
            <motion.div
              id="movement-popup-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 24, stiffness: 220 }}
              className="absolute bottom-0 inset-x-0 bg-white rounded-t-[30px] z-50 p-6 shadow-2xl flex flex-col border-t border-slate-100 max-h-[92%] overflow-hidden lg:inset-0 lg:m-auto lg:h-fit lg:w-[calc(100%-2rem)] lg:max-w-lg lg:rounded-[30px]"
            >
              <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-4" />

              <div className="flex justify-between items-center mb-4">
                <h3 className="text-[17px] font-black text-slate-900 tracking-tight">{selectedLanguage === 'ES' ? 'Nuevo Movimiento' : 'New Transaction'}</h3>
                <button
                  aria-label={selectedLanguage === 'ES' ? 'Cerrar nuevo movimiento' : 'Close new transaction'}
                  id="btn-sheet-close"
                  onClick={() => setIsAddingOpen(false)}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1.5 bg-gray-100 text-gray-500 rounded-full hover:bg-gray-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {popupInitialChoice === 'choice' ? (
                <div className="space-y-6 pt-2 pb-4 text-center">
                  <p className="text-xs font-semibold text-gray-500">{selectedLanguage === 'ES' ? '¿Cómo deseas registrar tu nuevo movimiento?' : 'How do you want to record your new transaction?'}</p>
                  
                  <div className="grid grid-cols-2 gap-4">
                    {/* Manual Form Choice */}
                    <button
                      id="btn-choice-write"
                      type="button"
                      onClick={() => {
                        handleTap();
                        setPopupInitialChoice('form');
                      }}
                      className="p-5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-100 flex flex-col items-center justify-center text-center cursor-pointer transition-all active:scale-95 duration-200"
                    >
                      <div className="p-3 bg-slate-900 text-white rounded-full mb-3 shadow-md">
                        <Sparkles className="w-6 h-6 text-indigo-400" />
                      </div>
                      <span className="text-xs font-extrabold text-slate-800">{selectedLanguage === 'ES' ? 'Escribir Manual' : 'Type Manually'}</span>
                      <span className="text-[9px] text-gray-500 mt-1 block h-8 leading-relaxed">
                        {selectedLanguage === 'ES' ? 'Ingresa montos y detalles con el teclado' : 'Enter amounts and details with the keyboard'}
                      </span>
                    </button>

                    {/* Dictation Choice */}
                    <button
                      id="btn-choice-voice"
                      type="button"
                      onClick={() => {
                        handleTap();
                        setPopupInitialChoice('form');
                        setTimeout(() => {
                          setStartVoiceOnAdd(true);
                        }, 250);
                      }}
                      className="p-5 rounded-2xl border border-indigo-100 bg-indigo-50/20 hover:bg-indigo-50 flex flex-col items-center justify-center text-center cursor-pointer transition-all active:scale-95 duration-200"
                    >
                      <div className="p-3 bg-indigo-600 text-white rounded-full mb-3 shadow-[0_4px_10px_rgba(79,70,229,0.25)]">
                        <Mic className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-extrabold text-slate-800">{selectedLanguage === 'ES' ? 'Dictar por Voz' : 'Dictate by Voice'}</span>
                      <span className="text-[9px] text-gray-500 mt-1 block h-8 leading-relaxed">
                        {selectedLanguage === 'ES' ? 'Habla y captura automáticamente el monto y categoría' : 'Speak and capture the amount and category automatically'}
                      </span>
                    </button>

                    {/* Subscription Quick Option */}
                    <button
                      id="btn-choice-subscription"
                      type="button"
                      onClick={() => {
                        handleTap();
                        setIsAddingOpen(false);
                        setActiveTab('suscripciones');
                        setAutoOpenSubModal(true);
                      }}
                      className="col-span-2 p-4 rounded-2xl border border-indigo-100 bg-indigo-50/10 hover:bg-indigo-50/30 flex flex-row items-center justify-center gap-3.5 text-center cursor-pointer transition-all active:scale-[0.99] duration-200"
                    >
                      <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-md shrink-0">
                        <Repeat className="w-5 h-5 text-teal-300" />
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-xs font-black text-indigo-900">
                          {selectedLanguage === 'ES' ? 'Agregar Nueva Suscripción' : 'Add New Subscription'}
                        </span>
                        <span className="text-[11px] text-gray-500 mt-0.5 leading-relaxed font-semibold">
                          {selectedLanguage === 'ES' 
                            ? 'Controla plataformas (Netflix, Claude, iCloud) con conversión instantánea de monedas.' 
                            : 'Manage subscriptions with dynamic currency and exchange rates.'}
                        </span>
                      </div>
                    </button>
                    
                    {/* Document Upload Choice */}
                    <input 
                      type="file" 
                      multiple
                      accept="video/*,image/*,application/pdf,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.mp4,.mov"
                      style={{ display: 'none' }}
                      id="file-upload-input"
                      onChange={handleDocumentUpload}
                    />
                    <button
                      id="btn-choice-document"
                      type="button"
                      disabled={isUploadingDocument}
                      onClick={() => {
                        handleTap();
                        document.getElementById('file-upload-input')?.click();
                      }}
                      className="col-span-2 p-5 rounded-2xl border border-emerald-100 bg-emerald-50/20 hover:bg-emerald-50 flex flex-row items-center justify-center gap-4 text-center cursor-pointer transition-all active:scale-95 duration-200"
                    >
                      <div className="p-3 bg-emerald-600 text-white rounded-full shadow-[0_4px_10px_rgba(16,185,129,0.25)] shrink-0">
                        {isUploadingDocument ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-xs font-extrabold text-slate-800">
                          {selectedLanguage === 'ES' ? 'Importar extracto o documento (PDF, Excel, foto o video)' : 'Import statement or document (PDF, Excel, photo or video)'}
                        </span>
                        <span className="text-[9px] text-gray-500 mt-1 leading-relaxed">
                          {selectedLanguage === 'ES' 
                            ? 'La IA extraerá transacciones y detalles de cualquier archivo o video automáticamente.' 
                            : 'The AI will extract transactions and details from any document or video automatically.'}
                        </span>
                      </div>
                    </button>
                    
                    {/* Sheets Upload Choice */}
                    <button
                      id="btn-choice-sheets"
                      type="button"
                      disabled={isImportingSheets}
                      onClick={() => {
                        handleTap();
                        importFromSheets();
                      }}
                      className="col-span-2 p-5 rounded-2xl border border-blue-100 bg-blue-50/20 hover:bg-blue-50 flex flex-row items-center justify-center gap-4 text-center cursor-pointer transition-all active:scale-95 duration-200 mt-[-10px]"
                    >
                      <div className="p-3 bg-blue-600 text-white rounded-full shadow-[0_4px_10px_rgba(37,99,235,0.25)] shrink-0">
                        {isImportingSheets ? <Loader2 className="w-6 h-6 animate-spin" /> : <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/></svg>}
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-xs font-extrabold text-slate-800">{selectedLanguage === 'ES' ? 'Conectar Google Sheets' : 'Connect Google Sheets'}</span>
                        <span className="text-[9px] text-gray-500 mt-1 leading-relaxed">
                          {selectedLanguage === 'ES' ? 'La IA extraerá y analizará el movimiento desde tu hoja de cálculo.' : 'AI will extract and analyze the transaction from your spreadsheet.'}
                        </span>
                      </div>
                    </button>
                  </div>

                  <button
                    id="btn-choice-volver"
                    type="button"
                    onClick={() => { handleTap(); setPopupInitialChoice('form'); }}
                    className="w-full min-h-[44px] py-2.5 text-xs font-black text-white bg-[#00796B] hover:bg-[#00695C] rounded-xl cursor-pointer"
                  >
                    {tn.volverFormulario}
                  </button>
                  <button
                    id="btn-choice-cancel"
                    type="button"
                    onClick={() => setIsAddingOpen(false)}
                    className="w-full py-2.5 text-xs font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer mt-2"
                  >
                    {selectedLanguage === 'ES' ? 'Cerrar' : 'Close'}
                  </button>
                </div>
              ) : (
                <>
                {!initialTransactionForModal?.id && (
                  <button
                    id="btn-mas-formas"
                    type="button"
                    onClick={() => { handleTap(); setPopupInitialChoice('choice'); }}
                    className="w-full min-h-[44px] mb-3 flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left"
                  >
                    <Mic className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                    <span className="flex-1">
                      <span className="block text-xs font-black text-slate-800">{tn.masFormas}</span>
                      <span className="block text-[11px] font-semibold text-slate-600">{tn.masFormasDetalle}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  </button>
                )}
                              <TransactionForm
                selectedCountry={effectiveCountry}
                transaccionesExistentes={transacciones}
                startWithVoice={startVoiceOnAdd}
                initialTransaction={initialTransactionForModal || (prefilledCategory ? { id: '', tipo: 'Gasto', monto: 0, categoria: prefilledCategory, descripcion: '', formaPago: '', fecha: formatLocalYYYYMMDD(new Date()) } : undefined)}
                onSave={(tx) => {
                  const paisMoneda = effectiveCountry === 'CL' ? 'CLP' : 'COP';
                  const txConPais = { ...tx, paisMoneda };
                  const txToSave: Transaccion[] = [];
                  if (txConPais.cuotasTotal && txConPais.cuotasTotal > 1) {
                    const montoParaCuota = txConPais.monto / txConPais.cuotasTotal;
                    const dateParts = txConPais.fecha.split('-');
                    const year = dateParts[0];
                    const month = dateParts[1];
                    const day = dateParts[2];
                    
                    const timestampId = Date.now();
                    for (let i = 1; i <= txConPais.cuotasTotal; i++) {
                      const futureDate = new Date(
                        parseInt(year),
                        parseInt(month) - 1 + (i - 1),
                        parseInt(day)
                      );
                      txToSave.push({
                        ...txConPais,
                        id: `cuota-${timestampId}-${i}`,
                        fecha: formatLocalYYYYMMDD(futureDate),
                        cuotaActual: i,
                        cuotasTotal: txConPais.cuotasTotal, // guardar explicitamente para filtros
                        monto: montoParaCuota,
                        montoOriginal: montoParaCuota, // valor de la cuota individual
                        montoTotalCompra: txConPais.monto, // total original de la compra
                        idCuotaPrincipal: `cuota-${timestampId}`
                      });
                    }
                  } else {
                    txToSave.push({
                      ...txConPais,
                      id: `trx-${Date.now()}`
                    });
                  }

                  saveTransacciones([
                    ...txToSave,
                    ...transacciones
                  ]);
                  setIsAddingOpen(false);
                  setPrefilledCategory(null);
                  setInitialTransactionForModal(null);
                }}
                onCancel={() => { setIsAddingOpen(false); setStartVoiceOnAdd(false); setPrefilledCategory(null); setInitialTransactionForModal(null); }}
                getMergedPaymentMethods={getMergedPaymentMethods}
                CATEGORIAS_PREDEFINIDAS={CATEGORIAS_PREDEFINIDAS}
                categorias={categorias}
                COLOMBIAN_PRODUCTS={COLOMBIAN_PRODUCTS}
                translateProduct={translateProduct}
                selectedLanguage={selectedLanguage}
                renderCategoriaIcon={renderCategoriaIcon}
                triggerDynamicIsland={triggerDynamicIsland}
                playTone={playTone}
                isMuted={isMuted}
                formatLocalYYYYMMDD={formatLocalYYYYMMDD}
              />
                </>
            )}
          </motion.div>
          </>
        )}

        {editingTransaction && (
          <>
            {/* Backdrop Overlay slider block */}
            <motion.div
              id="edit-sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingTransaction(null)}
              className="absolute inset-0 bg-black/60 z-45 backdrop-blur-[2px]"
            />

            {/* iOS Bottom Sheet Sheet core */}
            <motion.div
              id="edit-movement-popup-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 24, stiffness: 220 }}
              className="absolute bottom-0 inset-x-0 bg-white rounded-t-[30px] z-50 p-6 shadow-2xl flex flex-col border-t border-slate-100 max-h-[92%] overflow-hidden lg:inset-0 lg:m-auto lg:h-fit lg:w-[calc(100%-2rem)] lg:max-w-lg lg:rounded-[30px]"
            >
              <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-4 animate-pulse" />

              <div className="flex justify-between items-center mb-4 flex-shrink-0">
                <h3 className="text-[17px] font-black text-slate-900 tracking-tight">
                  {selectedLanguage === 'ES' ? 'Modificar Movimiento' : 'Modify Transaction'}
                </h3>
                <button
                  aria-label={selectedLanguage === 'ES' ? 'Cerrar edición' : 'Close editing'}
                  id="btn-edit-sheet-close"
                  onClick={() => setEditingTransaction(null)}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1.5 bg-gray-100 text-gray-500 rounded-full hover:bg-gray-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <TransactionForm
                key={editingTransaction.id}
                selectedCountry={effectiveCountry}
                transaccionesExistentes={transacciones}
                initialTransaction={editingTransaction}
                onSave={(updatedTx) => {
                  const updated: Transaccion = {
                    ...editingTransaction,
                    ...updatedTx,
                    paisMoneda: editingTransaction.paisMoneda || (effectiveCountry === 'CL' ? 'CLP' : 'COP')
                  };
                  const updatedList = transacciones.map(t => t.id === editingTransaction.id ? updated : t);
                  saveTransacciones(updatedList);
                  setEditingTransaction(null);
                  playTone('success', isMuted);
                  triggerDynamicIsland(
                    selectedLanguage === 'ES' ? "Modificado con éxito" : "Modified successfully",
                    selectedLanguage === 'ES' ? "Movimiento de caja actualizado." : "Cashflow registry updated.",
                    true
                  );
                }}
                onCancel={() => setEditingTransaction(null)}
                getMergedPaymentMethods={getMergedPaymentMethods}
                CATEGORIAS_PREDEFINIDAS={CATEGORIAS_PREDEFINIDAS}
                categorias={categorias}
                COLOMBIAN_PRODUCTS={COLOMBIAN_PRODUCTS}
                translateProduct={translateProduct}
                selectedLanguage={selectedLanguage}
                renderCategoriaIcon={renderCategoriaIcon}
                triggerDynamicIsland={triggerDynamicIsland}
                playTone={playTone}
                isMuted={isMuted}
                formatLocalYYYYMMDD={formatLocalYYYYMMDD}
              />
            </motion.div>
          </>
        )}

        {quickAddOpen && (
          <>
            {/* Backdrop Overlay */}
            <motion.div
              initial={{ bgOpacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                handleTap();
                setQuickAddOpen(false);
              }}
              className="absolute inset-0 bg-slate-950 backdrop-blur-xs z-45"
            />

            {/* iOS Bottom Sheet core for Quick Category Expense */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 24, stiffness: 220 }}
              className="absolute bottom-0 inset-x-0 bg-white rounded-t-[30px] z-50 p-6 shadow-2xl flex flex-col border-t border-slate-100 max-h-[92%] overflow-hidden text-left"
            >
              <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto mb-4 animate-pulse" />

              <div className="flex justify-between items-center mb-4">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#00897B] block">{selectedLanguage === 'ES' ? 'Gasto Rápido' : 'Quick expense'}</span>
                  <h3 className="text-[16px] font-black text-slate-900 tracking-tight">
                    {selectedLanguage === 'ES' ? 'Registrar en' : 'Record in'} {translateCategory(quickAddCategory)}
                  </h3>
                </div>
                <button
                  aria-label={selectedLanguage === 'ES' ? 'Cerrar registro rápido' : 'Close quick entry'}
                  onClick={() => {
                    handleTap();
                    setQuickAddOpen(false);
                  }}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1.5 bg-gray-100 text-gray-500 rounded-full hover:bg-gray-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const valueFloat = parseFloat(quickAddMonto);
                  if (isNaN(valueFloat) || valueFloat <= 0) {
                    triggerDynamicIsland("Error", (selectedLanguage === 'ES' ? "Monto inválido" : "Invalid amount"), false);
                    return;
                  }

                  const newTx = {
                    tipo: 'Gasto' as const,
                    monto: valueFloat,
                    categoria: quickAddCategory,
                    descripcion: quickAddDescripcion.trim() || `Gasto en ${quickAddCategory}`,
                    formaPago: quickAddFormaPago,
                    fecha: quickAddFecha || hoyLocal()
                  };

                  saveTransacciones([
                    { ...newTx, id: `trx-${Date.now()}` },
                    ...transacciones
                  ]);

                  setQuickAddOpen(false);
                  playTone('success', isMuted);
                  triggerDynamicIsland((selectedLanguage === 'ES' ? "Gasto registrado" : "Expense recorded"), (selectedLanguage === 'ES' ? `Monto: $${valueFloat.toLocaleString('es-CO')}` : `Amount: $${valueFloat.toLocaleString('es-CO')}`), true);
                }}
                className="space-y-4 pt-1 pb-4"
              >
                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Monto total ($)' : 'Total amount ($)'}</label>
                  <div className="relative flex items-center col">
                    <div className="absolute left-4 top-0 bottom-0 flex items-center justify-center pointer-events-none">
                      <span className="font-black text-lg text-slate-500">$</span>
                    </div>
                    <input
                      type="number"
                      required
                      placeholder="0"
                      value={quickAddMonto}
                      onChange={(e) => setQuickAddMonto(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl py-3 pl-9 pr-4 text-base font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00897B]/30 focus:bg-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Descripción (Opcional)' : 'Description (optional)'}</label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder={selectedLanguage === 'ES' ? `Ej: Compra rápida en ${translateCategory(quickAddCategory)}` : `E.g. Quick purchase: ${translateCategory(quickAddCategory)}`}
                    value={quickAddDescripcion}
                    onChange={(e) => setQuickAddDescripcion(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-4 text-xs font-bold text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00897B]/30 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Forma de pago' : 'Payment method'}</label>
                  <select
                    value={quickAddFormaPago}
                    onChange={(e) => { handleTap(); setQuickAddFormaPago(e.target.value); }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-4 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00897B]/30 focus:bg-white cursor-pointer"
                  >
                    {getMergedPaymentMethods().map(p => (
                      <option key={p} value={p}>{/^efectivo$/i.test(p) ? '💵 ' : ''}{traducirFormaPago(p, selectedLanguage)}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Fecha del Movimiento' : 'Transaction date'}</label>
                  <InputFecha
                    idioma={selectedLanguage}
                    aria-label={selectedLanguage === 'ES' ? 'Fecha del movimiento' : 'Transaction date'}
                    value={quickAddFecha}
                    onValor={(v) => { handleTap(); setQuickAddFecha(v); }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-4 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00897B]/30 focus:bg-white"
                  />
                </div>

                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      handleTap();
                      setQuickAddOpen(false);
                    }}
                    className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold rounded-xl text-xs transition duration-200 cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-[#00897B] hover:bg-[#00796B] text-white font-extrabold rounded-xl text-xs shadow-md transition duration-200 cursor-pointer text-center"
                  >
                    {selectedLanguage === 'ES' ? 'Registrar Gasto' : 'Record expense'}
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}

        {editingPortafolio && (
          <>
            <motion.div
              id="edit-portafolio-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingPortafolio(null)}
              className="absolute inset-0 bg-black/60 z-45 backdrop-blur-[2px]"
            />
            <motion.div
              id="edit-portafolio-popup-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 24, stiffness: 220 }}
              className="absolute bottom-0 inset-x-0 bg-white rounded-t-[30px] z-50 p-6 shadow-2xl flex flex-col border-t border-slate-100 max-h-[92%] overflow-hidden lg:inset-0 lg:m-auto lg:h-fit lg:w-[calc(100%-2rem)] lg:max-w-lg lg:rounded-[30px]"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">
                  {selectedLanguage === 'ES' ? 'Editar Activo' : 'Edit Asset'}
                </h3>
                <button
                  aria-label={selectedLanguage === 'ES' ? 'Cerrar edición del activo' : 'Close asset editing'}
                  type="button"
                  onClick={() => setEditingPortafolio(null)}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 bg-slate-100 rounded-full text-slate-500 hover:text-slate-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditedPortafolio} className="flex-1 flex flex-col overflow-hidden min-h-0 text-left space-y-4">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">{selectedLanguage === 'ES' ? 'Nombre del activo' : 'Asset Name'}</label>
                  <input type="text" value={editPortafolioNombre} onChange={e => setEditPortafolioNombre(e.target.value)} className="w-full mt-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]/20 transition" required />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">{selectedLanguage === 'ES' ? 'Valor' : 'Value'}</label>
                  <InputMiles valor={Math.round(parseFloat(editPortafolioValor) || 0)} onValor={n => setEditPortafolioValor(n > 0 ? String(n) : '')} aria-label={selectedLanguage === 'ES' ? 'Valor' : 'Value'} className="w-full mt-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]/20 transition" required />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">{selectedLanguage === 'ES' ? 'Plataforma / Banco' : 'Platform / Bank'}</label>
                  <input type="text" value={editPortafolioPlataforma} onChange={e => setEditPortafolioPlataforma(e.target.value)} className="w-full mt-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]/20 transition" required />
                </div>

                <div className="flex gap-2.5 pt-3 border-t border-slate-100 bg-white mt-auto">
                  <button
                    type="button"
                    onClick={() => setEditingPortafolio(null)}
                    className="flex-1 py-3 text-xs font-black text-slate-600 bg-slate-100 hover:bg-slate-300 rounded-xl cursor-pointer text-center border border-slate-200"
                  >
                    {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 text-xs font-black text-white bg-[#00897B] hover:bg-[#00796B] shadow-md shadow-teal-150 rounded-xl cursor-pointer text-center"
                  >
                    {selectedLanguage === 'ES' ? 'Guardar' : 'Save'}
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

  
  const handleBannerSignIn = async () => {
    const isIframe = window.self !== window.top;
    const isSandboxEnv = window.location.hostname.includes('run.app') || 
                         window.location.hostname.includes('localhost') || 
                         window.location.hostname.includes('webcontainer') ||
                         window.location.hostname.includes('aistudio') ||
                         isIframe;

    // In preview sandbox/iframes or run.app where Safari private mode blocks popups entirely,
    // intercept the click directly and show our beautiful guide or fake Google account chooser.
    if (isSandboxEnv) {
      setShowAuthGuide(true);
      return;
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, provider);
    } catch (popupError: any) {
      console.warn('Popup blocked, opening guide helper:', popupError);
      setShowAuthGuide(true);
    }
  };

  return (
    <div className="h-[100dvh] bg-[#0d0e14] flex flex-col justify-center items-center font-sans antialiased overflow-hidden">
      
      {/* Main Core Viewport Wrapper - Native feeling on mobile, clean preview on desktop screens */}
      <div className="w-full max-w-md h-[100dvh] md:min-h-0 md:h-[840px] md:max-h-[92vh] bg-[#f4f5f9] md:rounded-[40px] overflow-hidden shadow-2xl relative md:border md:border-slate-800/60 flex flex-col lg:max-w-none lg:h-[100dvh] lg:max-h-none lg:rounded-none lg:border-0 lg:shadow-none">
        
        {isLocalMode === true && (
          <div className="bg-yellow-50 border-b border-yellow-200 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 relative z-50 shadow-sm">
            <div className="flex items-start gap-2">
              <span className="text-yellow-600 mt-0.5">⚠️</span>
              <p className="text-[11px] text-yellow-800 font-medium leading-snug">
                {selectedLanguage === 'ES'
                  ? <>FinDream está guardando datos localmente en tu dispositivo. <strong className="font-bold font-sans">Inicia sesión</strong> para habilitar el guardado automático de la nube.</>
                  : <>FinDream is saving data locally on this device. <strong className="font-bold font-sans">Sign in</strong> to enable automatic cloud backup.</>}
                <button
                  type="button"
                  onClick={() => setShowAuthGuide(true)}
                  className="block text-[11px] text-yellow-700 underline mt-1 font-bold hover:text-yellow-900 cursor-pointer text-left"
                >
                  {selectedLanguage === 'ES' ? '¿No puedes iniciar sesión? Ver guía de ayuda' : "Can't sign in? Open the help guide"}
                </button>
              </p>
            </div>
            <button
              onClick={handleBannerSignIn}
              className="w-full sm:w-auto px-4 py-1.5 bg-yellow-600 hover:bg-yellow-700 active:scale-95 transition-all rounded-lg text-[11px] font-black tracking-wide text-white shadow-sm whitespace-nowrap uppercase cursor-pointer"
            >
              {selectedLanguage === 'ES' ? 'Iniciar sesión Google' : 'Sign in with Google'}
            </button>
          </div>
        )}
        <CapaAvisos
          aviso={notchAlert}
          onCerrarAviso={cerrarAvisoGlobal}
          etiquetaCerrar={selectedLanguage === 'ES' ? 'Cerrar' : 'Close'}
        >
          <ToastsPresupuesto
            alertas={toastsPresupuesto}
            idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
            hideBalances={hideBalances}
            traducirCategoria={translateCategory}
            onCerrar={(id) => setToastsPresupuesto(prev => prev.filter(x => x.id !== id))}
            embebido
          />
        </CapaAvisos>
        {/* Mientras el splash/login cubre la pantalla, la app de fondo no recibe foco ni la lee el lector de pantalla (QA M14) */}
        <div className="contents" aria-hidden={showSplash || undefined} inert={showSplash || undefined}>
          {/* Con la portada encima no se pinta el tablero: antes quedaba en el árbol de accesibilidad (y por un instante se veía el sueño al cerrar sesión) */}
          {mostrarTableroConPortada(showSplash) ? renderAppContent() : null}
        </div>
      </div>

      {/* --- PREMIUM CUSTOM iOS CONFIRMATION DIALOG (Guarantees iframe safety!) --- */}
      <AnimatePresence>
        {confirmDialog.isOpen && (
          <>
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
              className="fixed inset-0 bg-black/60 z-[999] backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              {/* Alert Card */}
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white/95 backdrop-blur-md rounded-2xl max-w-[270px] w-full text-center shadow-2xl border border-gray-200 overflow-hidden"
              >
                <div className="p-5">
                  <h4 className="text-[16px] font-extrabold text-slate-900 leading-tight">
                    {confirmDialog.title}
                  </h4>
                  <p className="text-xs text-gray-500 mt-2 leading-relaxed">
                    {confirmDialog.message}
                  </p>
                  {confirmDialog.vistaPrevia && confirmDialog.vistaPrevia.length > 0 && (
                    <ul
                      aria-label={selectedLanguage === 'ES' ? 'Movimientos a importar' : 'Transactions to import'}
                      className="mt-3 max-h-40 overflow-y-auto text-left divide-y divide-gray-100 border border-gray-100 rounded-lg"
                    >
                      {confirmDialog.vistaPrevia.map((v, i) => (
                        <li key={i} className="flex items-center justify-between gap-2 px-2 py-1.5">
                          <span className="min-w-0">
                            <span className="block text-[11px] font-semibold text-slate-800 truncate">{v.descripcion}</span>
                            <span className="block text-[11px] text-gray-500">{v.detalle}</span>
                          </span>
                          <span className={`text-[11px] font-bold shrink-0 ${v.esIngreso ? 'text-teal-700' : 'text-rose-700'}`}>{v.monto}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {confirmDialog.select && (
                    <label className="block mt-3 text-left">
                      <span className="text-[11px] font-semibold text-gray-500">{confirmDialog.select.label}</span>
                      <select
                        value={confirmDialog.select.value}
                        onChange={(e) => {
                          const value = e.target.value;
                          setConfirmDialog(prev => prev.select ? { ...prev, select: { ...prev.select, value } } : prev);
                        }}
                        className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      >
                        {confirmDialog.select.options.map(o => (
                          <option key={o} value={o}>{traducirFormaPago(o, selectedLanguage)}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {/* Segmented iOS actions */}
                <div className="border-t border-gray-100 grid grid-cols-2">
                  <button
                    type="button"
                    onClick={() => { handleTap(); setConfirmDialog(prev => ({ ...prev, isOpen: false })); }}
                    className="py-3 px-4 text-sm font-semibold text-indigo-600 hover:bg-gray-50 active:bg-gray-100 border-r border-gray-100 transition-colors cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { handleTap(); confirmDialog.onConfirm(confirmDialog.select?.value); }}
                    className="py-3 px-4 text-sm font-bold text-rose-600 hover:bg-rose-50 active:bg-rose-100 transition-colors cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Confirmar' : 'Confirm'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* --- PREMIUM CUSTOM iOS CONFIRMATION DIALOG FOR CUOTAS --- */}
      <AnimatePresence>
        {deleteCuotaDialog.isOpen && deleteCuotaDialog.tx && (
          <>
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteCuotaDialog({ isOpen: false, tx: null })}
              className="fixed inset-0 bg-black/60 z-[999] backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              {/* Alert Card */}
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white/95 backdrop-blur-md rounded-2xl max-w-[280px] w-full text-center shadow-2xl border border-gray-200 overflow-hidden"
              >
                <div className="p-5 pb-4">
                  <div className="text-3xl mb-2">💳</div>
                  <h4 className="text-[16px] font-extrabold text-slate-900 leading-tight">
                    {selectedLanguage === 'ES' ? 'Eliminar Gasto en Cuotas' : 'Delete Installment Expense'}
                  </h4>
                  <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
                    {selectedLanguage === 'ES' 
                      ? 'Este movimiento corresponde a un gasto en cuotas. ¿Deseas eliminar únicamente esta cuota del mes, o prefieres borrar la compra/gasto completo con todas sus cuotas?' 
                      : 'This transaction is part of an installment plan. Do you want to delete only this specific month\'s installment, or would you prefer to delete the entire purchase with all its installments?'}
                  </p>
                </div>

                {/* Vertical actions (better for three options) */}
                <div className="border-t border-gray-100 flex flex-col divide-y divide-gray-100">
                  {/* Option 1: Delete all installments (gasto completo) */}
                  <button
                    type="button"
                    onClick={() => {
                      handleTap();
                      const tx = deleteCuotaDialog.tx;
                      if (tx) {
                        let filtered: Transaccion[];
                        if (tx.idCuotaPrincipal) {
                          if (tx.idCuotaPrincipal.startsWith('legacy-')) {
                            const parentId = tx.idCuotaPrincipal.replace('legacy-', '');
                            filtered = transacciones.filter(t => t.id !== parentId);
                          } else {
                            filtered = transacciones.filter(t => t.idCuotaPrincipal !== tx.idCuotaPrincipal);
                          }
                        } else {
                          // Fallback
                          filtered = transacciones.filter(t => t.id !== tx.id);
                        }
                        saveTransacciones(filtered);
                        playTone('delete', isMuted);
                        triggerDynamicIsland(
                          selectedLanguage === 'ES' ? "Compra Eliminada" : "Purchase Deleted", 
                          selectedLanguage === 'ES' ? "Se borró la compra completa con sus cuotas." : "The entire purchase and its installments were deleted.", 
                          true
                        );
                      }
                      setDeleteCuotaDialog({ isOpen: false, tx: null });
                    }}
                    className="py-3 px-4 text-xs font-black text-rose-600 hover:bg-rose-50 active:bg-rose-100 transition-colors cursor-pointer text-center"
                  >
                    {selectedLanguage === 'ES' ? 'Eliminar Gasto Completo' : 'Delete Entire Purchase'}
                  </button>

                  {/* Option 2: Delete only this installment */}
                  <button
                    type="button"
                    onClick={() => {
                      handleTap();
                      const tx = deleteCuotaDialog.tx;
                      if (tx) {
                        let filtered: Transaccion[];
                        if (tx.idCuotaPrincipal && tx.idCuotaPrincipal.startsWith('legacy-')) {
                          const parentId = tx.idCuotaPrincipal.replace('legacy-', '');
                          const parentTx = transacciones.find(t => t.id === parentId);
                          if (parentTx) {
                            const nuevasCuotas: Transaccion[] = [];
                            const fechaBase = new Date(parentTx.fecha + 'T12:00:00');
                            const timestampId = Date.now();
                            for (let i = 1; i <= parentTx.cuotasTotal!; i++) {
                              if (i === tx.cuotaActual) continue;
                              const dateCopy = new Date(fechaBase);
                              dateCopy.setMonth(fechaBase.getMonth() + i - 1);
                              nuevasCuotas.push({
                                ...parentTx,
                                id: `cuota-${timestampId}-${i}`,
                                fecha: formatLocalYYYYMMDD(dateCopy),
                                cuotaActual: i,
                                cuotasTotal: parentTx.cuotasTotal,
                                monto: Math.round(parentTx.monto / parentTx.cuotasTotal!),
                                montoOriginal: Math.round(parentTx.monto / parentTx.cuotasTotal!),
                                montoTotalCompra: parentTx.monto,
                                idCuotaPrincipal: `cuota-${timestampId}`
                              });
                            }
                            filtered = [
                              ...nuevasCuotas,
                              ...transacciones.filter(t => t.id !== parentId)
                            ];
                          } else {
                            filtered = transacciones.filter(t => t.id !== tx.id);
                          }
                        } else {
                          filtered = transacciones.filter(t => t.id !== tx.id);
                        }
                        saveTransacciones(filtered);
                        playTone('delete', isMuted);
                        triggerDynamicIsland(
                          selectedLanguage === 'ES' ? "Cuota Eliminada" : "Installment Deleted", 
                          selectedLanguage === 'ES' ? "Se borró únicamente esta cuota mensual." : "Only this monthly installment was deleted.", 
                          true
                        );
                      }
                      setDeleteCuotaDialog({ isOpen: false, tx: null });
                    }}
                    className="py-3 px-4 text-xs font-bold text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100 transition-colors cursor-pointer text-center"
                  >
                    {selectedLanguage === 'ES' ? 'Eliminar Solo Esta Cuota' : 'Delete Only This Installment'}
                  </button>

                  {/* Option 3: Cancel */}
                  <button
                    type="button"
                    onClick={() => {
                      handleTap();
                      setDeleteCuotaDialog({ isOpen: false, tx: null });
                    }}
                    className="py-3 px-4 text-xs font-bold text-slate-500 hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer text-center"
                  >
                    {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* --- ERROR DIALOG (un solo botón, sin confirmación) --- */}
      <AnimatePresence>
        {errorDialog.isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setErrorDialog(prev => ({ ...prev, isOpen: false }))}
              className="fixed inset-0 bg-black/60 z-[999] backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white/95 backdrop-blur-md rounded-2xl max-w-[270px] w-full text-center shadow-2xl border border-gray-200 overflow-hidden"
              >
                <div className="p-5">
                  <div className="text-3xl mb-2">⚠️</div>
                  <h4 className="text-[16px] font-extrabold text-slate-900 leading-tight">
                    {errorDialog.title}
                  </h4>
                  <p className="text-xs text-gray-500 mt-2 leading-relaxed">
                    {errorDialog.message}
                  </p>
                </div>
                <div className="border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => { handleTap(); setErrorDialog(prev => ({ ...prev, isOpen: false })); }}
                    className="w-full py-3 px-4 text-sm font-bold text-indigo-600 hover:bg-gray-50 active:bg-gray-100 transition-colors cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Entendido' : 'Got it'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* --- GUIDE MODAL FOR AUTH ISSUES (Bypasses Safari/iframe blocks) --- */}
      <AnimatePresence>
        {showAuthGuide && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAuthGuide(false)}
              className="fixed inset-0 bg-black/75 z-[9999] backdrop-blur-[4px] flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ scale: 0.95, y: 15 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 15 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-[#12131a] border border-slate-800 rounded-3xl max-w-sm w-full p-6 text-slate-200 relative shadow-2xl overflow-hidden"
              >
                {/* Header */}
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800/60">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🔑</span>
                    <h3 className="text-[15px] font-bold text-white tracking-wide">
                      {selectedLanguage === 'ES' ? 'Guía del Inicio de Sesión' : 'Sign-in guide'}
                    </h3>
                  </div>
                  <button
                    onClick={() => setShowAuthGuide(false)}
                    className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-500 hover:text-white transition-colors cursor-pointer text-xs font-bold"
                  >
                    ✕
                  </button>
                </div>

                {/* Body Content */}
                <div className="space-y-4 text-xs leading-relaxed text-slate-300">
                  <p>
                    Para activar el almacenamiento en la nube, Google requiere validar tu cuenta. Por restricciones de seguridad del navegador, el login de Firebase se bloquea en marcos externos y navegación privada, mostrando una <strong>pantalla en blanco</strong>.
                  </p>

                  {/* Step 1 */}
                  <div className="flex gap-2.5 items-start bg-slate-900/40 p-2.5 rounded-xl border border-slate-800/65">
                    <span className="text-base mt-0.5">↗️</span>
                    <div>
                      <strong className="text-white block text-[11px] mb-0.5">{selectedLanguage === 'ES' ? '1. Abre la App en Pestaña Nueva' : '1. Open the app in a new tab'}</strong>
                      <p className="text-[11px] text-slate-500">
                        {selectedLanguage === 'ES' ? <>Los iframes de AI Studio bloquean pantallas de login. Utiliza el botón de <strong>"Abrir en pestaña nueva ↗️"</strong> del panel superior derecho en AI Studio.</> : <>AI Studio iframes block sign-in screens. Use the <strong>"Open in new tab ↗️"</strong> button at the top right of AI Studio.</>}
                      </p>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="flex gap-2.5 items-start bg-slate-900/40 p-2.5 rounded-xl border border-slate-800/65">
                    <span className="text-base mt-0.5">🕵️</span>
                    <div>
                      <strong className="text-white block text-[11px] mb-0.5">{selectedLanguage === 'ES' ? '2. Desactiva Navegación Privada' : '2. Turn off private browsing'}</strong>
                      <p className="text-[11px] text-slate-500">
                        {selectedLanguage === 'ES' ? 'El modo privado de Safari/Chrome bloquea las cookies de sesión temporal de Google. Usa una pestaña normal.' : 'Safari/Chrome private mode blocks Google\'s temporary session cookies. Use a normal tab.'}
                      </p>
                    </div>
                  </div>

                  {/* Step 3: Public Link */}
                  <div className="bg-gradient-to-br from-indigo-950/30 to-indigo-900/10 p-3 rounded-xl border border-indigo-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-indigo-400 font-bold tracking-wider uppercase">{selectedLanguage === 'ES' ? 'Link Público Oficial' : 'Official public link'}</span>
                      <span className="text-[9px] bg-indigo-500/10 text-indigo-300 px-1.5 py-0.5 rounded-full font-semibold">Listo</span>
                    </div>
                    <div className="bg-black/30 p-2 rounded-lg border border-slate-800/60 text-[11px] font-mono select-all overflow-hidden break-all text-slate-300">
                      https://ais-pre-c7jzxend6cu3dx4cxlrbta-285412608330.us-east1.run.app
                    </div>

                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText("https://ais-pre-c7jzxend6cu3dx4cxlrbta-285412608330.us-east1.run.app");
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        } catch (e) {
                          alert("Copia el link de arriba de manera manual de la casilla.");
                        }
                      }}
                      className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] transition-all text-white font-bold rounded-lg text-[11px] tracking-wide shadow-sm cursor-pointer"
                    >
                      {copiedLink ? '¡Enlace Copiado! ✓' : 'Copiar Enlace'}
                    </button>
                  </div>
                </div>

                {/* Try redirect fallback */}
                <div className="mt-4 pt-3 border-t border-slate-900 flex flex-col gap-2">
                  <p className="text-[11px] text-slate-500 text-center leading-normal">
                    ¿Problemas con el modo privado y la pantalla de carga?
                  </p>

                  <button
                    onClick={async () => {
                      const provider = new GoogleAuthProvider();
                      try {
                        await signInWithRedirect(auth, provider);
                      } catch (e) {
                        alert("Error al intentar redirección: " + String(e));
                      }
                    }}
                    className="w-full py-1.5 bg-slate-800 hover:bg-slate-800 text-slate-500 hover:text-white rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Intentar redirección de Google' : 'Try Google redirect'}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* --- MI CUENTA MODAL & COLOMBIAN BANK PRODUCTS --- */}
      <ProfileModal
        setSelectedCountry={cambiarPaisConAviso}
        setSelectedLanguage={setSelectedLanguage}
        multipaisHabilitado={MULTIPAIS_HABILITADO}
        isCuentaOpen={isCuentaOpen}
        setIsCuentaOpen={setIsCuentaOpen}
        userProfile={userProfile}
        saveUserProfileData={saveUserProfileData}
        isBiometricRegistered={isBiometricRegistered}
        setIsBiometricRegistered={setIsBiometricRegistered}
        isEnrollingBiometrics={isEnrollingBiometrics}
        setIsEnrollingBiometrics={setIsEnrollingBiometrics}
        biometricEnrollMsg={biometricEnrollMsg}
        setBiometricEnrollMsg={setBiometricEnrollMsg}
        selectedLanguage={selectedLanguage}
        handleTap={handleTap}
        showAddProductSettings={showAddProductSettings}
        setShowAddProductSettings={setShowAddProductSettings}
        isMuted={isMuted}
        playTone={playTone}
        triggerDynamicIsland={triggerDynamicIsland}
        getProductUtilizado={getProductUtilizado}
        setActiveTab={setActiveTab}
        onAbrirPrako={abrirPrako}
        setShowSplash={setShowSplash}
        selectedCountry={effectiveCountry}
        detenerSincronizacion={detenerSincronizacion}
        pestanaActual={pantallaReporte(activeTab)}
        conSesion={Boolean(planUid)}
        cargaCorreo={cargaCorreo}
        onAbrirPorConfirmar={() => setPorConfirmarAbierto(true)}
        seccionPlan={planUid ? (
          // Planes apagados (por defecto): solo el campo del código, sin estado de plan ni precios.
          plan.activos ? (
            <TarjetaPlan
              idioma={idiomaPlanes}
              estado={plan.estado}
              provisional={plan.provisional}
              codigoCanjeado={plan.codigoCanjeado}
              onCanjear={plan.canjear}
              onVerPlanes={() => setIsPlanesOpen(true)}
            />
          ) : (
            <TarjetaCodigo idioma={idiomaPlanes} onCanjear={plan.canjear} />
          )
        ) : undefined}
      />

      {/* Bandeja «Por confirmar» de la carga desde el correo (Beta): solo si la función está encendida. */}
      {cargaCorreo.activa && Boolean(planUid) && (
        <BandejaPorConfirmar
          abierta={porConfirmarAbierto}
          onCerrar={() => setPorConfirmarAbierto(false)}
          idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
          pais={effectiveCountry === 'CL' ? 'CL' : 'CO'}
          estado={cargaCorreo}
          transacciones={transacciones}
          categorias={categorias.map(c => c.nombre)}
          onGuardarTransacciones={nuevas => {
            if (!puedeEditarDatos()) return false;
            saveTransacciones(nuevas);
            return true;
          }}
          onGuardado={() => triggerDynamicIsland(selectedLanguage === 'EN' ? 'Transaction saved' : 'Movimiento guardado', '', true)}
        />
      )}

      <PlanesPantalla
        abierto={plan.activos && isPlanesOpen && Boolean(planUid)}
        onCerrar={() => setIsPlanesOpen(false)}
        pais={effectiveCountry === 'CL' ? 'CL' : 'CO'}
        idioma={idiomaPlanes}
        estado={plan.estado}
        provisional={plan.provisional}
        codigoCanjeado={plan.codigoCanjeado}
        onCanjear={plan.canjear}
      />

      <AnimatePresence>
        {showSplash && (
          <SplashIntro
            onComplete={() => setShowSplash(false)}
            isMuted={isMuted}
            onToggleMute={() => setIsMuted(!isMuted)}
            selectedLanguage={selectedLanguage}
            avisoInicial={avisoPostBorrado}
            onCambiarIdioma={setSelectedLanguage}
          />
        )}
      </AnimatePresence>

      <AvisoIA idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'} />
      {bloqueoLegalActivo({ pideAceptacion: pideAceptacionLegal, aceptado: false }) && !showSplash && conSesionReal && (
        <PantallaAceptacionLegal
          idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
          cuentaAbierta={isCuentaOpen}
          onAceptar={async () => {
            await guardarConsentimientoLegal({
              uid: user.uid,
              method: 'usuario_existente',
              language: selectedLanguage === 'EN' ? 'EN' : 'ES',
              country: paisLegalDe(effectiveCountry),
            });
            setPideAceptacionLegal(false);
          }}
          onEliminarCuenta={() => { setIsCuentaOpen(true); }}
          onCerrarSesion={() => {
            void cerrarSesionOrdenado({
              cerrarCuenta: () => setIsCuentaOpen(false),
              mostrarPortada: () => setShowSplash(true),
              cerrarSesionFirebase: async () => {
                const { auth } = await import('./firebase');
                await auth.signOut();
              },
              borrarPerfilLocal: () => {
                localStorage.removeItem('finanza_user_profile_v2');
                localStorage.removeItem('finanza_user_profile_v6_temp');
              },
              avisar: () => {},
            });
          }}
        />
      )}

      {/* Primer uso guiado (UX 1, A3): reemplaza el tutorial de extractos y cuotas */}
      {!showSplash && primerUsoActivo && (
        <PrimerUso
          idioma={selectedLanguage}
          pais={effectiveCountry}
          datosCargados={datosCargados}
          categorias={categorias}
          onElegirPais={(p) => { handleTap(); elegirPais(p); }}
          onCrearSueno={(nombre, meta, mensual) => handleAddSueno(nombre, meta, mensual, false)}
          onCrearMovimiento={(tx) => saveTransacciones([tx, ...transacciones])}
          onTerminar={terminarPrimerUso}
        />
      )}

      {pdfPasswordModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full border border-slate-100 shadow-xl flex flex-col gap-4 text-center">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">
              🔒 PDF Protegido
            </h3>
            <p className="text-xs font-semibold text-slate-500">
              {selectedLanguage === 'ES' ? 'Escribe la contraseña para desbloquear el archivo y poder leerlo.' : 'Enter the password to unlock the file so it can be read.'}
            </p>
            <input
              type="password"
              value={pdfPasswordInput}
              onChange={(e) => setPdfPasswordInput(e.target.value)}
              placeholder={selectedLanguage === 'ES' ? 'Contraseña del PDF' : 'PDF password'}
              className="w-full text-center py-2.5 px-3 border border-slate-200 rounded-2xl bg-slate-50 text-xs font-bold text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00897B]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPdfPasswordModalOpen(false);
                  if (pdfPasswordReject) pdfPasswordReject(new Error('User cancelled password prompt'));
                }}
                className="flex-1 py-3 bg-slate-100 text-slate-600 text-xs font-black rounded-2xl hover:bg-slate-200 transition-colors"
              >
                {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPdfPasswordModalOpen(false);
                  if (pdfPasswordResolve) pdfPasswordResolve(pdfPasswordInput);
                }}
                className="flex-1 py-3 bg-[#00897B] text-white text-xs font-black rounded-2xl hover:bg-[#00796B] transition-colors"
              >
                {selectedLanguage === 'ES' ? 'Aceptar' : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCountrySelector && (
        <div className='fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-6'>
          <div className='bg-white rounded-3xl p-6 w-full max-w-xs shadow-2xl text-center'>
            <p className='text-3xl mb-2'>🗺️</p>
            <h2 className='text-lg font-black text-slate-900 mb-1'>
              {selectedLanguage === 'ES' ? '¿A qué país quieres ir?' : 'Which country?'}
            </h2>
            <p className='text-xs text-slate-500 mb-5'>
              {selectedLanguage === 'ES'
                ? 'Tienes datos en más de un país'
                : 'You have data in more than one country'}
            </p>
            <div className='flex flex-col gap-3'>
              {(availableCountries || []).map(country => (
                <button key={country}
                  onClick={() => {
                    elegirPais(country);
                    setShowCountrySelector(false);
                  }}
                  className='w-full py-4 rounded-2xl font-bold text-sm flex items-center gap-4 px-5 bg-slate-50 hover:bg-teal-50 border-2 border-slate-200 hover:border-teal-400 transition-all active:scale-95 text-left'
                >
                  <span className='text-3xl leading-none'>
                    {country === 'CO' ? '🇨🇴' : '🇨🇱'}
                  </span>
                  <span className='text-slate-900 text-base font-black'>
                    {country === 'CO' ? 'Colombia (COP)' : 'Chile (CLP)'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showMixedImportModal && mixedImportState && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md p-5 shadow-2xl border border-slate-100 flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-base font-black text-slate-800 tracking-tight leading-snug">
                {selectedLanguage === 'ES' ? 'Importación mixta detectada' : 'Mixed import detected'}
              </h3>
              <button 
                onClick={() => { setShowMixedImportModal(false); setMixedImportState(null); }} 
                className="text-slate-500 hover:text-slate-600 transition p-1 rounded-lg hover:bg-slate-50"
              >
                <span className="text-lg font-bold">✕</span>
              </button>
            </div>
            
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              {selectedLanguage === 'ES'
                ? `Detectamos ${mixedImportState.totalNuevos} movimientos nuevos y ${mixedImportState.totalDuplicados} repetidos en tu historial.`
                : `We found ${mixedImportState.totalNuevos} new transactions and ${mixedImportState.totalDuplicados} duplicate transactions.`}
            </p>
            
            <div className="bg-blue-50/50 border border-blue-100/30 rounded-2xl p-3 mb-4 text-left">
              <p className="text-xs text-blue-700 font-semibold leading-relaxed">
                {selectedLanguage === 'ES'
                  ? `✓ Los ${mixedImportState.totalNuevos} nuevos se agregarán automáticamente.`
                  : `✓ The ${mixedImportState.totalNuevos} new ones will be added automatically.`}
              </p>
            </div>
            
            <div className="flex flex-col gap-2 font-sans">
              <button
                onClick={handleMixedImportAddAll}
                className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-2xl font-black text-xs shadow-md shadow-teal-100 transition active:scale-98 hover:shadow-lg cursor-pointer text-center"
              >
                {selectedLanguage === 'ES' ? 'Agregar todos' : 'Add all'}
              </button>
              
              <button
                onClick={handleMixedImportReviewDuplicates}
                className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black text-xs shadow-md shadow-indigo-100 transition active:scale-98 hover:shadow-lg cursor-pointer text-center"
              >
                {selectedLanguage === 'ES' ? 'Revisar duplicados' : 'Review duplicates'}
              </button>

              <button
                onClick={handleMixedImportOnlyNew}
                className="w-full py-3 px-4 bg-white border border-slate-100 text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-2xl font-bold text-xs transition active:scale-98 cursor-pointer text-center"
              >
                {selectedLanguage === 'ES' ? 'Solo nuevos' : 'Only new'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDuplicatesModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl w-full max-w-md p-5 shadow-2xl border border-slate-100 flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-2 mb-2">
              <h3 className="text-base font-black text-slate-800 tracking-tight leading-snug">
                {selectedLanguage === 'ES' 
                  ? `Tienes ${duplicatesPending.length} ${duplicatesPending.length === 1 ? 'gasto duplicado' : 'gastos duplicados'}`
                  : `You have ${duplicatesPending.length} duplicate ${duplicatesPending.length === 1 ? 'expense' : 'expenses'}`}
              </h3>
              <button 
                onClick={handleDiscardDuplicates}
                className="text-slate-500 hover:text-slate-600 transition p-1 rounded-lg hover:bg-slate-50"
              >
                <span className="text-lg font-bold">✕</span>
              </button>
            </div>
            
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              {selectedLanguage === 'ES'
                ? "Detectamos gastos que parecen ya registrados en tu historial. Elige qué acción tomar."
                : "We detected transactions that seem to already exist in your history. Choose an action."}
            </p>

            {isReviewingDetail ? (
              <div className="flex-1 flex flex-col min-h-0 space-y-3 font-sans">
                <div className="flex items-center justify-between py-1 px-1 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={handleToggleSelectAllDuplicates}
                    className="text-[11px] font-black text-indigo-600 hover:text-indigo-800 uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {selectedDuplicateIds.length === duplicatesPending.length
                        ? (selectedLanguage === 'ES' ? 'Desmarcar todos' : 'Unselect all')
                        : (selectedLanguage === 'ES' ? 'Seleccionar todos' : 'Select all')}
                    </span>
                  </button>
                  <span className="text-[11px] text-slate-500 font-bold">
                    {selectedLanguage === 'ES' 
                      ? `${selectedDuplicateIds.length} seleccionados`
                      : `${selectedDuplicateIds.length} selected`}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 max-h-[40vh] pr-1 scrollbar-thin">
                  {duplicatesPending.map((dup) => {
                    const isChecked = selectedDuplicateIds.includes(dup.id);
                    return (
                      <div 
                        key={dup.id} 
                        onClick={() => handleToggleSelectDuplicate(dup.id)}
                        className={`flex items-start gap-3 p-3 rounded-2xl border transition duration-150 cursor-pointer ${
                          isChecked 
                            ? 'border-indigo-200 bg-indigo-50/20 shadow-xs' 
                            : 'border-slate-100 hover:border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                          <input 
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleSelectDuplicate(dup.id)}
                            className="w-4 h-4 text-indigo-600 border-slate-300 rounded-sm focus:ring-indigo-500 cursor-pointer"
                          />
                        </div>
                        <div className="flex-1 min-w-0 text-left">
                          <p className="text-[11.5px] font-bold text-slate-800 truncate">
                            {dup.descripcion}
                          </p>
                          <div className="flex items-center gap-1.5 text-[9.5px] text-slate-500 font-semibold uppercase mt-0.5">
                            <span>{translateCategory(dup.categoria)}</span>
                            <span>•</span>
                            <span>{dup.fecha}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`text-xs font-black ${
                            dup.tipo === 'Ingreso' ? 'text-teal-600' : 'text-slate-800'
                          }`}>
                            {dup.tipo === 'Ingreso' ? '+' : '-'}${dup.monto.toLocaleString('es-CO')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => setIsReviewingDetail(false)}
                    className="flex-1 py-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition active:scale-98 cursor-pointer animate-none"
                  >
                    {selectedLanguage === 'ES' ? 'Regresar' : 'Go Back'}
                  </button>
                  <button
                    onClick={handleAddSelectedDuplicates}
                    disabled={selectedDuplicateIds.length === 0}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold text-xs shadow-md shadow-indigo-100 transition active:scale-98 cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Agregar seleccionados' : 'Add Selected'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 font-sans">
                <div className="flex flex-col gap-2">
                  <button
                    onClick={handleAddAllDuplicates}
                    className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-2xl font-black text-xs shadow-md shadow-teal-100 transition active:scale-98 hover:shadow-lg cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Agregar todos' : 'Add All'}
                  </button>
                  <button
                    onClick={() => setIsReviewingDetail(true)}
                    className="w-full py-3 px-4 bg-indigo-50/50 hover:bg-indigo-50 text-indigo-600 hover:text-indigo-700 rounded-2xl font-black text-xs border border-indigo-100/30 transition active:scale-98 cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'Revisar' : 'Review One by One'}
                  </button>
                  <button
                    onClick={handleDiscardDuplicates}
                    className="w-full py-3 px-4 bg-white border border-slate-100 text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-2xl font-bold text-xs transition active:scale-98 cursor-pointer"
                  >
                    {selectedLanguage === 'ES' ? 'No agregar' : 'Do Not Add Any'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
