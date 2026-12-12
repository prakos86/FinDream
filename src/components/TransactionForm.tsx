import React, { useState, useRef, useEffect } from 'react';
import { hoyLocal } from '../fechas';
import { formatearNumero } from '../formatoMoneda';
import { traducirCategoria } from '../etiquetas';
import { InputMiles } from './InputMiles';
import { InputFecha } from './InputFecha';
import { errorMontoMovimiento } from '../validaciones';
import { motion } from 'motion/react';
import { Mic, MicOff, DollarSign } from 'lucide-react';
import { TipoMovimiento, Categoria, Transaccion } from '../types';
import { apiFetch } from '../apiClient';
import { ejemploMonto } from '../primerUso';
import { CATEGORIAS_POR_DEFECTO } from '../categorias';
import { CATEGORIA_POR_DEFECTO, descripcionPorDefecto, etiquetaNombreMovimiento, debeIniciarDictado } from '../formularioMovimiento';

interface TransactionFormProps {
  onSave: (t: Omit<Transaccion, "id">) => void;
  onCancel: () => void;
  initialTransaction?: Transaccion;
  getMergedPaymentMethods: () => string[];
  CATEGORIAS_PREDEFINIDAS: any[];
  categorias: Omit<Categoria, 'monto'>[];
  COLOMBIAN_PRODUCTS: string[];
  translateProduct: (pm: string, lang: string) => string | undefined;
  selectedLanguage: string;
  renderCategoriaIcon: (iconName: string, color: string, className?: string) => React.ReactNode;
  triggerDynamicIsland: (title: string, subtext: string, isPositive: boolean) => void;
  playTone: (type: 'tap' | 'success' | 'delete' | 'voice', isMuted: boolean) => void;
  isMuted: boolean;
  formatLocalYYYYMMDD: (d: Date) => string;
  transaccionesExistentes?: Transaccion[];
  selectedCountry?: string;
  /** Pulsación larga en «+»: abre el formulario y arranca el dictado por voz. */
  startWithVoice?: boolean;
}

export const TransactionForm: React.FC<TransactionFormProps> = ({
  onSave, onCancel, initialTransaction, getMergedPaymentMethods, CATEGORIAS_PREDEFINIDAS,
  categorias, COLOMBIAN_PRODUCTS, translateProduct, selectedLanguage,
  renderCategoriaIcon, triggerDynamicIsland, playTone, isMuted, formatLocalYYYYMMDD,
  transaccionesExistentes = [],
  selectedCountry = 'CO',
  startWithVoice = false
}) => {
  const [popupTipo, setPopupTipo] = useState<TipoMovimiento>(initialTransaction?.tipo || 'Gasto');
  const [popupMonto, setPopupMonto] = useState(initialTransaction?.monto?.toString() || '');
  const [popupCategoria, setPopupCategoria] = useState(initialTransaction?.categoria || ''); // sin preselección (QA #21): vacío = IA / Otros al guardar
  const [popupDescripcion, setPopupDescripcion] = useState(initialTransaction?.descripcion || '');
  // Si el usuario elige la categoria a mano, no la sobrescribimos al escribir el nombre
  const categoriaManualRef = useRef<boolean>(false);

  // Auto-deteccion: al escribir el nombre del gasto, sugerir la categoria que coincida
  useEffect(() => {
    if (categoriaManualRef.current) return;
    const term = popupDescripcion.toLowerCase().trim();
    if (!term || popupTipo !== 'Gasto') return;
    const healthKeywords = ['farmacia', 'salud', 'medic', 'doctor', 'clinica', 'hospital', 'dentista', 'cita'];
    const match = categorias.find(c => c.nombre.length > 2 && term.includes(c.nombre.toLowerCase()))
      || (healthKeywords.some(kw => term.includes(kw))
        ? categorias.find(c => /salud|cuidado|medic|farmac/i.test(c.nombre))
        : undefined);
    if (match) setPopupCategoria(match.nombre);
  }, [popupDescripcion, popupTipo, categorias]);
  const [popupFormaPago, setPopupFormaPago] = useState(initialTransaction?.formaPago || 'Efectivo');
  const [popupFecha, setPopupFecha] = useState(() => {
    if (initialTransaction?.fecha) {
      return initialTransaction.fecha.includes('T') ? initialTransaction.fecha.split('T')[0] : initialTransaction.fecha;
    }
    return hoyLocal();
  });
  
  const [popupCuotasTotal, setPopupCuotasTotal] = useState<number | undefined>(initialTransaction?.cuotasTotal);
  // Abierto de entrada solo si se edita un movimiento con cuotas o con una forma de pago distinta de efectivo
  const [masOpciones, setMasOpciones] = useState<boolean>(() => Boolean(initialTransaction && ((initialTransaction.cuotasTotal ?? 0) > 1 || (initialTransaction.formaPago && !/^efectivo$/i.test(initialTransaction.formaPago)))));
  
  const [isListening, setIsListening] = useState(false);
  const [recognitionError, setRecognitionError] = useState<string | null>(null);
  const [errorMonto, setErrorMonto] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [revisionAlert, setRevisionAlert] = useState<{
    isOpen: boolean;
    mensaje: string;
    tipo: string;
    onConfirm: () => void;
    onCancel: () => void;
  }>({ isOpen: false, mensaje: '', tipo: '', onConfirm: () => {}, onCancel: () => {} });
  
  const recognitionRef = useRef<any>(null);

  const handleTap = () => {
    playTone('tap', isMuted);
  };

  const extractNumberFromString = (str: string): number => {
    const spanishNumbers: Record<string, number> = {
      'uno': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5,
      'seis': 6, 'siete': 7, 'ocho': 8, 'nueve': 9, 'diez': 10,
      'veinte': 20, 'treinta': 30, 'cuarenta': 40, 'cincuenta': 50,
      'sesenta': 60, 'setenta': 70, 'ochenta': 80, 'noventa': 90,
      'cien': 100, 'ciento': 100, 'doscientos': 200, 'quinientos': 500,
      'mil': 1000
    };
    const digitsOnly = str.match(/\d+(\.\d+)?/);
    if (digitsOnly) return parseFloat(digitsOnly[0]);
    const words = str.toLowerCase().split(/\s+/);
    let total = 0;
    for (const w of words) if (spanishNumbers[w]) total += spanishNumbers[w];
    return total;
  };

  const toggleSpeechRecognition = () => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        playTone('success', isMuted);
      }
      return;
    }

    playTone('voice', isMuted);
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setRecognitionError("Tu navegador no soporta reconocimiento de voz.");
      triggerDynamicIsland((selectedLanguage === 'ES' ? "Error de micrófono" : "Microphone error"), (selectedLanguage === 'ES' ? "Navegador incompatible" : "Browser not supported"), false);
      return;
    }

    const rec = new SpeechRecognition();
    recognitionRef.current = rec;
    rec.lang = selectedLanguage === 'ES' ? 'es-ES' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => { setIsListening(true); setRecognitionError(null); };
    rec.onerror = (e: any) => { console.error(e); setIsListening(false); setRecognitionError("No se pudo detectar el audio"); };
    rec.onend = () => { setIsListening(false); recognitionRef.current = null; };
    rec.onresult = (event: any) => {
      const text = event.results[0][0].transcript;
      setPopupDescripcion(text);
      const parsedAmount = extractNumberFromString(text);
      if (parsedAmount > 0) {
        setPopupMonto(parsedAmount.toString());
        triggerDynamicIsland((selectedLanguage === 'ES' ? "¡Voz detectada!" : "Voice detected!"), `+$${parsedAmount} • "${text}"`, true);
      } else {
        triggerDynamicIsland((selectedLanguage === 'ES' ? "Voz transcrita" : "Voice transcribed"), `"${text}"`, true);
      }

      const lower = text.toLowerCase();
      if (lower.includes('comida') || lower.includes('super') || lower.includes('piza') || lower.includes('hamburguesa') || lower.includes('restaurante') || lower.includes('cena')) {
        setPopupCategoria('Alimentación');
      } else if (lower.includes('casa') || lower.includes('alquiler') || lower.includes('mueble') || lower.includes('recibo') || lower.includes('luz')) {
        setPopupCategoria(categorias.length > 0 ? categorias[0].nombre : 'Otros');
      } else if (lower.includes('taxi') || lower.includes('uber') || lower.includes('gasolina') || lower.includes('coche') || lower.includes('metro') || lower.includes('autobus')) {
        setPopupCategoria('Transporte');
      } else if (lower.includes('compra') || lower.includes('ropa') || lower.includes('regalo') || lower.includes('tienda')) {
        setPopupCategoria('Compras');
      } else if (lower.includes('viaje') || lower.includes('avion') || lower.includes('hotel') || lower.includes('vacaciones')) {
        setPopupCategoria('Viajes');
      }
    };

    rec.start();
  };

  // Pulsación larga en «+» (o «Dictar por voz»): arranca el dictado una sola vez al recibir la señal.
  const vozIniciadaRef = useRef(false);
  useEffect(() => {
    if (!startWithVoice) { vozIniciadaRef.current = false; return; }
    if (!debeIniciarDictado(startWithVoice, vozIniciadaRef.current, isListening)) return;
    vozIniciadaRef.current = true;
    toggleSpeechRecognition();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startWithVoice]);

  const handleGuardarMovimiento = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const error = errorMontoMovimiento(popupMonto, selectedLanguage === 'EN' ? 'EN' : 'ES');
    if (error) {
      setErrorMonto(error);
      document.getElementById('input-monto')?.focus();
      return;
    }
    setErrorMonto(null);
    const num = parseFloat(popupMonto);

    setIsSyncing(true);
    // Usar categoria seleccionada o 'Otros' como placeholder inmediato
    const finalCategoryInicial = (popupCategoria && popupCategoria !== '') ? popupCategoria : 'Otros';
    setIsSyncing(false);

    const procederConGuardado = (cat: string) => {
      const nueva: Omit<Transaccion, "id"> & { cuotasTotal?: number; esAutomatica?: boolean } = {
        tipo: popupTipo,
        monto: num,
        categoria: popupTipo === 'Gasto' ? cat : undefined,
        fecha: popupFecha || formatLocalYYYYMMDD(new Date()),
        descripcion: popupDescripcion.trim() || descripcionPorDefecto(popupTipo, cat),
        formaPago: popupFormaPago || (popupTipo === 'Ingreso' ? 'Efectivo' : getMergedPaymentMethods()[0]) || 'Efectivo',
        cuotasTotal: popupTipo === 'Gasto' ? popupCuotasTotal : undefined,
        esAutomatica: popupTipo === 'Gasto' && popupCuotasTotal !== undefined && popupCuotasTotal > 1 ? true : undefined,
      };

      playTone('success', isMuted);
      triggerDynamicIsland(
        popupTipo === 'Ingreso' ? (selectedLanguage === 'ES' ? "¡Ingreso añadido!" : "Income added!") : (selectedLanguage === 'ES' ? "¡Gasto registrado!" : "Expense recorded!"), 
        `${popupTipo === 'Ingreso' ? '+' : '-'}$${formatearNumero(num)}`, 
        true // éxito: icono de check también para gastos (QA ronda 2)
      );
      
      onSave(nueva);
      
      // reset form inside
      setPopupMonto('');
      setPopupDescripcion('');
      setPopupCategoria(CATEGORIA_POR_DEFECTO);
      setPopupFecha(hoyLocal());
      setPopupCuotasTotal(undefined);
    };

    procederConGuardado(finalCategoryInicial);

    // Categorizar en background si no tenia categoria asignada
    if (popupTipo === 'Gasto' && (!popupCategoria || popupCategoria === 'Otros' || popupCategoria === '')) {
      const desc = popupDescripcion.trim();
      if (desc) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        apiFetch('/api/gemini/categorize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            description: desc,
            categories: categorias.map(c => c.nombre)
          }),
          signal: controller.signal
        }).then(r => r.ok ? r.json() : null)
        .then(data => {
          clearTimeout(timeoutId);
          if (data?.category && data.category !== 'Otros') {
            triggerDynamicIsland(
              selectedLanguage === 'ES' ? 'Categoría asignada' : 'Category assigned',
              data.category, true
            );
          }
        }).catch(() => {});
      }
    }

    // review-expense en background — no bloquea ni muestra modal (simplificado)
    if (popupTipo === 'Gasto') {
      apiFetch('/api/gemini/review-expense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nuevoGasto: {
            monto: num,
            descripcion: popupDescripcion.trim(),
            categoria: finalCategoryInicial,
            fecha: popupFecha || formatLocalYYYYMMDD(new Date()),
            formaPago: popupFormaPago
          },
          transaccionesRecientes: (transaccionesExistentes || []).slice(0, 30).map((t: any) => ({
            id: t.id,
            monto: t.monto,
            descripcion: t.descripcion,
            categoria: t.categoria,
            fecha: t.fecha
          })),
          categoriasUsuario: categorias.map(c => c.nombre),
          language: selectedLanguage,
          country: selectedCountry
        })
      }).catch(() => {});
    }
  };

  return (
    <>
      <form onSubmit={handleGuardarMovimiento} noValidate className="flex-1 flex flex-col overflow-hidden min-h-0 text-left">
      <div className="flex-1 overflow-y-auto pr-1 space-y-4 no-scrollbar pb-3">
        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Tipo de movimiento' : 'Transaction type'}</label>
          <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl" role="group" aria-label={selectedLanguage === 'ES' ? 'Tipo de movimiento' : 'Transaction type'}>
            <button
              id="btn-popup-gasto"
              aria-pressed={popupTipo === 'Gasto'}
              type="button"
              onClick={() => { 
                handleTap(); 
                setPopupTipo('Gasto'); 
                setPopupFormaPago(getMergedPaymentMethods()[0]); 
              }}
              className={`min-h-[40px] py-2 text-sm font-black rounded-lg cursor-pointer transition-all ${popupTipo === 'Gasto' ? 'bg-[#312E81] text-white shadow-sm' : 'text-gray-500 hover:bg-gray-50'}`}
            >
              {selectedLanguage === 'ES' ? 'Gasto' : 'Expense'}
            </button>
            <button
              id="btn-popup-ingreso"
              aria-pressed={popupTipo === 'Ingreso'}
              type="button"
              onClick={() => { 
                handleTap(); 
                setPopupTipo('Ingreso'); 
                setPopupFormaPago('Efectivo');
              }}
              className={`min-h-[40px] py-2 text-sm font-black rounded-lg cursor-pointer transition-all ${popupTipo === 'Ingreso' ? 'bg-[#10B981] text-white shadow-sm' : 'text-gray-500 hover:bg-gray-50'}`}
            >
              {selectedLanguage === 'ES' ? 'Ingreso' : 'Income'}
            </button>
          </div>
        </div>

        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Monto total ($)' : 'Total amount ($)'}</label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none z-10">
              <DollarSign className="w-5 h-5 text-indigo-600/70 stroke-[2.5]" />
            </div>
            <InputMiles
              id="input-monto"
              autoFocus
              placeholder={ejemploMonto(selectedCountry === 'CL' ? 8500 : 25000, selectedLanguage === 'EN' ? 'EN' : 'ES')}
              valor={Number(popupMonto) || null}
              aria-label={selectedLanguage === 'ES' ? 'Monto' : 'Amount'}
              aria-invalid={errorMonto ? true : undefined}
              aria-describedby={errorMonto ? 'error-monto' : undefined}
              onValor={(n) => { setPopupMonto(n > 0 ? String(n) : ''); if (errorMonto) setErrorMonto(null); }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl py-3 pl-10 pr-12 text-lg font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />

            <button
              id="btn-mic-recognition"
              type="button"
              onClick={toggleSpeechRecognition}
              className={`absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg cursor-pointer transition-all ${isListening ? 'bg-indigo-500 text-white animate-pulse' : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600'}`}
              title={selectedLanguage === 'ES' ? 'Hablar para capturar monto' : 'Speak to capture the amount'}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>

          {isListening && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[11px] text-indigo-600 mt-2 font-semibold flex flex-col gap-1.5 p-3 rounded-lg bg-indigo-50/50 border border-indigo-100"
            >
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-indigo-600 rounded-full animate-ping" />
                {selectedLanguage === 'ES' ? 'Escuchando voz...' : 'Listening...'}
              </span>
              <span className="text-[9px] text-indigo-500 font-normal">
                {selectedLanguage === 'ES' ? 'Di un monto y detalle. Ejemplo: "Cincuenta en almuerzo hoy" o simplemente "Cien".' : 'Say an amount and a detail. Example: "Fifty for lunch today" or just "One hundred".'}
              </span>
              <div className="flex gap-1 items-end h-3 mt-1 justify-center">
                <span className="w-1 h-2 bg-indigo-500 animate-bounce" style={{ animationDelay: '0s' }} />
                <span className="w-1 h-3 bg-indigo-600 animate-bounce" style={{ animationDelay: '0.15s' }} />
                <span className="w-1 h-1 bg-indigo-500 animate-bounce" style={{ animationDelay: '0.3s' }} />
                <span className="w-1 h-2.5 bg-indigo-600 animate-bounce" style={{ animationDelay: '0.45s' }} />
              </div>
              
              <button
                type="button"
                onClick={() => {
                  handleTap();
                  toggleSpeechRecognition();
                }}
                className="mt-2 w-full py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 transition-all rounded-lg text-white font-black uppercase tracking-wider shadow-sm flex items-center justify-center gap-1"
              >
                <span className="w-2 h-2 bg-white rounded-sm mr-1"></span>
                {selectedLanguage === 'ES' ? 'Finalizar Audio' : 'Stop Audio'}
              </button>
            </motion.div>
          )}
          {errorMonto && (
            <p id="error-monto" role="alert" className="text-[11px] text-rose-600 mt-1 font-bold">{errorMonto}</p>
          )}
          {recognitionError && (
            <p className="text-[11px] text-rose-500 mt-1 font-semibold">{recognitionError}</p>
          )}
        </div>

        {popupTipo === 'Gasto' && (
          <div>
            <div className="flex justify-between items-baseline mb-1">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-black block">
                {initialTransaction
                  ? (selectedLanguage === 'ES' ? 'Modificar categoría' : 'Change category')
                  : (selectedLanguage === 'ES' ? 'Categoría' : 'Category')}
              </label>
              <span className="text-[9px] text-teal-700 font-bold bg-teal-50 px-1 rounded animate-pulse">{selectedLanguage === 'ES' ? '✨ Deja vacío/Otros para usar IA' : '✨ Leave empty/Other to use AI'}</span>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={selectedLanguage === 'ES' ? 'Categoría' : 'Category'}>
              {(categorias.length > 0 ? categorias : CATEGORIAS_POR_DEFECTO).map((c) => {
                const isSel = popupCategoria === c.nombre;
                return (
                  <button
                    id={`btn-popup-cat-${c.nombre}`}
                    key={c.nombre}
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => { handleTap(); categoriaManualRef.current = true; setPopupCategoria(isSel ? '' : c.nombre); }}
                    className={`min-h-[36px] pl-2 pr-3 rounded-full border flex items-center gap-1.5 text-xs font-bold cursor-pointer transition ${isSel ? 'bg-[#312E81] text-white border-[#312E81]' : 'bg-white text-slate-800 border-slate-300 hover:border-indigo-400'}`}
                  >
                    {renderCategoriaIcon(c.icon, isSel ? '#ffffff' : c.color, "w-4 h-4")}
                    <span>{traducirCategoria(c.nombre, selectedLanguage)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">
            {etiquetaNombreMovimiento(popupTipo, selectedLanguage)}
          </label>
          <input
            id="input-descripcion"
            type="text"
            maxLength={40}
            placeholder={popupTipo === 'Gasto'
              ? (selectedLanguage === 'ES' ? 'Ej: Netflix, Arriendo, Mercado...' : 'e.g. Netflix, Rent, Groceries...')
              : (selectedLanguage === 'ES' ? 'Ej: Pago de servicios, Nómina...' : 'e.g. Services payment, Payroll...')
            }
            value={popupDescripcion}
            onChange={(e) => setPopupDescripcion(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-4 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">{selectedLanguage === 'ES' ? 'Fecha del Movimiento' : 'Transaction date'}</label>
          <InputFecha
            id="input-fecha-movimiento"
            idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
            aria-label={selectedLanguage === 'ES' ? 'Fecha del movimiento' : 'Transaction date'}
            value={popupFecha}
            onValor={(v) => { handleTap(); setPopupFecha(v); }}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-4 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
          />
        </div>

        {/* Más opciones (revisión UX de PRs, M1): forma de pago y cuotas plegadas, como en el primer uso */}
        <div className="border-t border-dashed border-slate-300 pt-2">
          <button
            id="btn-mas-opciones"
            type="button"
            aria-expanded={masOpciones}
            aria-controls="panel-mas-opciones"
            onClick={() => { handleTap(); setMasOpciones(v => !v); }}
            className="w-full min-h-[44px] flex items-center justify-between text-xs font-black text-slate-700"
          >
            <span>{selectedLanguage === 'ES' ? 'Más opciones' : 'More options'}<span className="ml-1 font-semibold text-slate-500">· {popupTipo === 'Ingreso' ? (selectedLanguage === 'ES' ? 'destino' : 'destination') : (selectedLanguage === 'ES' ? 'forma de pago y cuotas' : 'payment method and installments')}</span></span>
            <span aria-hidden="true">{masOpciones ? '▲' : '▼'}</span>
          </button>
          {masOpciones && (
            <div id="panel-mas-opciones" className="space-y-4 pt-2">
        <div>
          <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">
            {popupTipo === 'Ingreso' ? (selectedLanguage === 'ES' ? 'Tipo de Producto (Destino)' : 'Product type (destination)') : (selectedLanguage === 'ES' ? 'Forma de Pago Vinculada' : 'Linked payment method')}
          </label>
          <select
            id="select-forma-pago"
            value={popupFormaPago}
            onChange={(e) => { handleTap(); setPopupFormaPago(e.target.value); }}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
          >
            {popupTipo === 'Ingreso' ? (
              ['Efectivo', ...COLOMBIAN_PRODUCTS].map((pm, idx) => (
                <option key={`prod-${idx}`} value={pm}>
                  {/^efectivo$/i.test(pm) ? '💵 ' : ''}{translateProduct(pm, selectedLanguage) || pm}
                </option>
              ))
            ) : (
              getMergedPaymentMethods().map((pm, idx) => (
                <option key={`pm-${idx}`} value={pm}>
                  {/^efectivo$/i.test(pm) ? '💵 ' : ''}{translateProduct(pm, selectedLanguage) || pm}
                </option>
              ))
            )}
          </select>
        </div>

        {popupTipo === 'Gasto' && (
          <div className="space-y-3.5">
            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 mb-1 block">
                {selectedLanguage === 'ES' ? 'Cuotas totales (Opcional)' : 'Total Installments (Optional)'}
              </label>
              <select
                value={popupCuotasTotal ?? ''}
                onChange={(e) => {
                  handleTap();
                  const val = e.target.value;
                  if (val === '') {
                    setPopupCuotasTotal(undefined);
                  } else {
                    setPopupCuotasTotal(parseInt(val));
                  }
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              >
                <option value="">
                  {selectedLanguage === 'ES' ? 'Sin cuotas' : 'No installments'}
                </option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                  <option key={n} value={n}>
                    {selectedLanguage === 'ES' ? `${n} cuota${n > 1 ? 's' : ''}` : `${n} installment${n > 1 ? 's' : ''}`}
                  </option>
                ))}
                <option value="18">
                  {selectedLanguage === 'ES' ? '18 cuotas' : '18 installments'}
                </option>
                <option value="24">
                  {selectedLanguage === 'ES' ? '24 cuotas' : '24 installments'}
                </option>
                <option value="36">
                  {selectedLanguage === 'ES' ? '36 cuotas' : '36 installments'}
                </option>
              </select>
            </div>
          </div>
        )}
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-2.5 pt-3 border-t border-slate-100 bg-white shadow-[0_-4px_10px_rgba(0,0,0,0.02)] mt-auto flex-shrink-0">
        <button
          id="btn-popup-cancel"
          type="button"
          onClick={onCancel}
          className="flex-1 py-3 text-xs font-black text-slate-600 bg-slate-100 hover:bg-slate-300 rounded-xl cursor-pointer text-center border border-slate-200"
        >
          {selectedLanguage === 'ES' ? 'Cancelar' : 'Cancel'}
        </button>
        <button
          id="btn-popup-save"
          type="submit"
          disabled={isSyncing}
          className={`flex-1 py-3 text-xs font-black text-white ${isSyncing ? 'bg-indigo-300 cursor-not-allowed' : 'bg-[#312E81] hover:bg-[#252361] shadow-md shadow-indigo-150 cursor-pointer'} rounded-xl text-center`}
        >
          {isSyncing ? (selectedLanguage === 'ES' ? 'Guardando...' : 'Saving...') : (selectedLanguage === 'ES' ? 'Guardar Movimiento' : 'Save Transaction')}
        </button>
      </div>
    </form>

    {revisionAlert.isOpen && (
      <div
        className="fixed inset-0 bg-black/60 z-[999] backdrop-blur-[2px] flex items-center justify-center p-4"
        onClick={revisionAlert.onCancel}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white/95 backdrop-blur-md rounded-2xl max-w-[300px] w-full text-center shadow-2xl border border-gray-100/50"
        >
          <div className="p-5">
            <div className="text-3xl mb-2">🤔</div>
            <h4 className="text-[15px] font-extrabold text-slate-900 leading-tight">
              {selectedLanguage === 'ES' ? 'Prako revisó este gasto' : 'Prako reviewed this expense'}
            </h4>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed font-semibold">
              {revisionAlert.mensaje}
            </p>
          </div>
          <div className="border-t border-gray-100 flex">
            <button
              type="button"
              onClick={revisionAlert.onCancel}
              className="flex-1 py-3 px-4 text-sm font-bold text-slate-500 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {selectedLanguage === 'ES' ? 'Revisar' : 'Review'}
            </button>
            <button
              type="button"
              onClick={revisionAlert.onConfirm}
              className="flex-1 py-3 px-4 text-sm font-bold text-indigo-600 hover:bg-slate-50 transition-colors cursor-pointer border-l border-gray-100"
            >
              {selectedLanguage === 'ES' ? 'Guardar igual' : 'Save anyway'}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
};
