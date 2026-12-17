import React, { useState } from 'react';
import { createPortal } from 'react-dom';

/** El formulario se pinta dentro del marco de la app (QA ronda 2: el overlay cubría toda la ventana en escritorio). */
const enMarcoApp = (nodo: React.ReactElement, marco: HTMLElement | null): React.ReactNode => (marco ? createPortal(nodo, marco) : nodo);
import { formatearDinero } from '../formatoMoneda';
import { InputMiles } from './InputMiles';
import { leerMontoEntero } from '../montoEntero';
import { ejemploMonto } from '../primerUso';
import { hoyLocal } from '../fechas';
import { traducirFormaPago, traducirCategoria, traducirFrecuencia } from '../etiquetas';
import { formasDePagoRecurrentes } from '../pais';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, Edit2, Trash2, Calendar, Bell, Clock, Check, Pause, Play, X, Info, Tag, CreditCard, ChevronRight, AlertCircle
} from 'lucide-react';
import { GastoRecurrente, Transaccion, FrecuenciaRecurrente, TipoMovimiento } from '../types';
import { EVENTO_NUEVO_RECURRENTE, tomarPedidoRecurrente } from '../pedidoRecurrente';
import { DIAS_INGRESO_DEFECTO, FRECUENCIA_INGRESO_DEFECTO, diasAlCambiarFrecuencia, alternarDiaPago, factorMensual, proximaFechaPago, tipoRecurrente } from '../recurrentes';

interface GastosRecurrentesProps {
  gastosRecurrentes: GastoRecurrente[]; // ya filtrados por pais
  onSave: (updated: GastoRecurrente[]) => void;
  todosLosGastos: GastoRecurrente[]; // array global sin filtrar
  transacciones: Transaccion[];
  selectedLanguage: 'ES' | 'EN';
  effectiveCountry: 'CO' | 'CL';
}

const CATEGORIES_PRESETS = [
  { value: 'Vivienda', labelES: '🏡 Vivienda', labelEN: '🏡 Housing' },
  { value: 'Alimentación', labelES: '🍎 Alimentación', labelEN: '🍎 Food' },
  { value: 'Transporte', labelES: '🚗 Transporte', labelEN: '🚗 Transport' },
  { value: 'Servicios', labelES: '⚡ Servicios', labelEN: '⚡ Utilities' },
  { value: 'Salud', labelES: '❤️ Salud', labelEN: '❤️ Health' },
  { value: 'Educación', labelES: '📚 Educación', labelEN: '📚 Education' },
  { value: 'Entretenimiento', labelES: '🎬 Entretenimiento', labelEN: '🎬 Entertainment' },
  { value: 'Suscripciones', labelES: '🔄 Suscripciones', labelEN: '🔄 Subscriptions' },
];


// Próximo pago/cobro (incluye hoy y respeta el fin de mes: día 30 en febrero => 28/29)
export const proximoPago = (g: GastoRecurrente): Date => proximaFechaPago(g.diasPago);

export const GastosRecurrentes: React.FC<GastosRecurrentesProps> = React.memo(({
  gastosRecurrentes,
  onSave,
  todosLosGastos,
  transacciones,
  selectedLanguage,
  effectiveCountry
}) => {
  const isES = selectedLanguage === 'ES';
  const currencySymbol = '$';
  
  // Estado para modal de creación/edición
  const [showForm, setShowForm] = useState(false);
  const marcoApp = typeof document !== 'undefined' ? document.getElementById('ios-app-container') : null;
  const [editando, setEditando] = useState<GastoRecurrente | null>(null);
  
  // Valores por defecto del formulario
  const [form, setForm] = useState<Partial<GastoRecurrente>>({
    tipo: 'Gasto',
    nombre: '',
    monto: 0,
    categoria: 'Servicios',
    metodoPago: 'Tarjeta de Crédito',
    frecuencia: 'Mensual',
    diasPago: [1],
    activo: true,
    autoRegistrar: true,
    notificacionActiva: false,
    avisoPrevio: false
  });

  const [formMontoText, setFormMontoText] = useState('');
  // Último día elegido en Mensual: al volver a Mensual desde Quincenal no se pierde (antes pasaba de 30 a 15)
  const diaMensualRef = React.useRef<number | undefined>(undefined);
  if (form.frecuencia === 'Mensual' && form.diasPago && form.diasPago.length === 1) diaMensualRef.current = form.diasPago[0];
  const [menuMas, setMenuMas] = useState(false);
  const [avisoDiaMinimo, setAvisoDiaMinimo] = useState(false);

  // Formateador de moneda
  const formatValue = (num: number) => formatearDinero(num);

  // Cálculos estadísticos
  const sumaMensual = (tipo: TipoMovimiento) => registradosEnPais().reduce((sum, g) => {
    if (!g.activo || tipoRecurrente(g) !== tipo) return sum;
    return sum + (g.monto * factorMensual(g.frecuencia, g.diasPago));
  }, 0);
  const totalComprometidoMensual = sumaMensual('Gasto');
  const totalIngresosMensual = sumaMensual('Ingreso');

  function registradosEnPais() {
    return todosLosGastos.filter(g => g.paisMoneda === (effectiveCountry === 'CL' ? 'CLP' : 'COP'));
  }

  // Lista de recordatorios ordenados cronológicamente
  const recordatorios = registradosEnPais()
    .filter(g => g.activo)
    .map(g => {
      const nextDate = proximoPago(g);
      const diffTime = nextDate.getTime() - new Date().setHours(0,0,0,0);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return { g, nextDate, diffDays };
    })
    .sort((a, b) => a.diffDays - b.diffDays)
    .slice(0, 3);

  // Manejadores de CRUD
  const handleOpenCreate = (tipo: TipoMovimiento = 'Gasto') => {
    setEditando(null);
    const esIngreso = tipo === 'Ingreso';
    setForm({
      tipo,
      nombre: '',
      monto: 0,
      categoria: esIngreso ? 'Ingresos' : 'Servicios',
      metodoPago: esIngreso ? 'Transferencia Bancaria' : 'Tarjeta de Crédito',
      // Ingreso: Mensual con un solo día, fin de mes (ronda QA #28); gasto: Mensual el día 5
      frecuencia: esIngreso ? FRECUENCIA_INGRESO_DEFECTO : 'Mensual',
      diasPago: esIngreso ? [...DIAS_INGRESO_DEFECTO] : [5],
      activo: true,
      autoRegistrar: true,
      notificacionActiva: false,
      avisoPrevio: false
    });
    setFormMontoText('');
    setAvisoDiaMinimo(false);
    setShowForm(true);
  };

  // Escritorio (JAR-29): la barra lateral pide abrir «Gasto fijo» / «Ingreso fijo» (reemplaza al «+» flotante desde lg)
  const abrirCrearRef = React.useRef(handleOpenCreate);
  abrirCrearRef.current = handleOpenCreate;
  React.useEffect(() => {
    const atender = () => {
      const tipo = tomarPedidoRecurrente();
      if (tipo) { setMenuMas(false); abrirCrearRef.current(tipo); }
    };
    atender();
    window.addEventListener(EVENTO_NUEVO_RECURRENTE, atender);
    return () => window.removeEventListener(EVENTO_NUEVO_RECURRENTE, atender);
  }, []);

  const handleOpenEdit = (g: GastoRecurrente) => {
    setEditando(g);
    diaMensualRef.current = undefined;
    setForm({ ...g, tipo: tipoRecurrente(g) });
    setFormMontoText(g.monto.toString());
    setAvisoDiaMinimo(false);
    setShowForm(true);
  };

  const handleToggleActivo = (g: GastoRecurrente) => {
    const updated = todosLosGastos.map(item => 
      item.id === g.id ? { ...item, activo: !item.activo } : item
    );
    onSave(updated);
  };

  const handleDelete = (g: GastoRecurrente) => {
    if (confirm(isES ? `¿Estás seguro de eliminar el recurrente: ${g.nombre}?` : `Are you sure you want to delete recurring expense: ${g.nombre}?`)) {
      const updated = todosLosGastos.filter(item => item.id !== g.id);
      onSave(updated);
    }
  };

  const handleToggleDay = (dayNum: number) => {
    const actual = form.diasPago || [];
    const siguiente = alternarDiaPago(actual, dayNum);
    if (actual.includes(dayNum) && siguiente.length === actual.length) {
      setAvisoDiaMinimo(true);
      return;
    }
    setAvisoDiaMinimo(false);
    setForm({ ...form, diasPago: siguiente });
  };

  const vecesAlMes = factorMensual(form.frecuencia as FrecuenciaRecurrente || 'Mensual', form.diasPago);
  const totalFormularioMensual = (parseFloat(formMontoText.replace(/[^0-9.]/g, '')) || 0) * vecesAlMes;

  const handleToggleNotification = (enabled: boolean) => {
    if (enabled && typeof Notification !== 'undefined') {
      if (Notification.permission === 'default') {
        Notification.requestPermission().then(perm => {
          if (perm === 'granted') {
            setForm({ ...form, notificacionActiva: true });
          } else {
            setForm({ ...form, notificacionActiva: false });
          }
        });
        return;
      }
    }
    setForm({ ...form, notificacionActiva: enabled });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMonto = parseFloat(formMontoText.replace(/[^0-9.]/g, '')) || 0;
    if (!form.nombre?.trim()) {
      alert(isES ? 'Por favor ingresa un nombre' : 'Please provide a name');
      return;
    }
    if (parsedMonto <= 0) {
      alert(isES ? 'El monto debe ser mayor a 0' : 'Amount must be greater than 0');
      return;
    }
    if (!form.diasPago || form.diasPago.length === 0) {
      alert(isES ? 'Selecciona al menos un día de pago' : 'Select at least one payment day');
      return;
    }

    const esIngresoForm = form.tipo === 'Ingreso';
    const payload: GastoRecurrente = {
      id: editando ? editando.id : `recurrente-${Date.now()}`,
      tipo: esIngresoForm ? 'Ingreso' : 'Gasto',
      nombre: form.nombre.trim(),
      monto: parsedMonto,
      categoria: esIngresoForm ? 'Ingresos' : (form.categoria || 'Servicios'),
      metodoPago: form.metodoPago || 'Efectivo',
      frecuencia: form.frecuencia as FrecuenciaRecurrente,
      diasPago: form.diasPago,
      paisMoneda: effectiveCountry === 'CL' ? 'CLP' : 'COP',
      activo: form.activo !== undefined ? form.activo : true,
      autoRegistrar: form.autoRegistrar !== undefined ? form.autoRegistrar : true,
      notificacionActiva: form.notificacionActiva || false,
      avisoPrevio: form.avisoPrevio || false,
      ultimoRegistro: editando ? editando.ultimoRegistro : undefined,
      fechaCreacion: editando ? editando.fechaCreacion : hoyLocal()
    };

    let updatedList: GastoRecurrente[];
    if (editando) {
      updatedList = todosLosGastos.map(item => item.id === editando.id ? payload : item);
    } else {
      updatedList = [...todosLosGastos, payload];
    }

    onSave(updatedList);
    setShowForm(false);
    setEditando(null);
  };

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-190px)] mb-6 overflow-y-auto bg-slate-50 p-4 pb-28 space-y-6 lg:h-auto lg:overflow-visible lg:pb-8">
      
      {/* Resumen de comprometido */}
      <div className="bg-gradient-to-br from-[#1E293B] to-[#0F172A] p-5 rounded-3xl shadow-lg border border-slate-800 text-white relative overflow-visible shrink-0">
        <div className="absolute -top-4 -right-4 p-4 opacity-5 pointer-events-none">
          <Calendar className="w-32 h-32" />
        </div>
        <div className="flex justify-between items-start">
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-1">
              {isES ? 'COMPROMISO MENSUAL ESTIMADO' : 'ESTIMATED MONTHLY COMMITMENT'}
            </h3>
            <p className="text-3xl font-black tracking-tight">
              {formatValue(totalComprometidoMensual)}
            </p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">
              {isES 
                ? `Normalizado en base a frecuencias fijas (${registradosEnPais().filter(g=>g.activo && tipoRecurrente(g) === 'Gasto').length} activos)` 
                : `Normalized from fixed schedules (${registradosEnPais().filter(g=>g.activo && tipoRecurrente(g) === 'Gasto').length} active)`}
            </p>
            {totalIngresosMensual > 0 && (
              <p className="text-[11px] text-emerald-300 font-black mt-2">
                {isES ? 'INGRESOS RECURRENTES / MES: ' : 'RECURRING INCOME / MONTH: '}
                +{formatValue(totalIngresosMensual)}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 relative z-10">
            <button
              onClick={() => handleOpenCreate('Gasto')}
              className="p-3 bg-teal-600 hover:bg-teal-500 text-white rounded-2xl flex items-center gap-1.5 transition active:scale-95 text-xs font-black uppercase cursor-pointer tracking-wider"
            >
              <Plus className="w-4 h-4 stroke-[3px]" />
              {isES ? 'Crear Gasto' : 'Create Expense'}
            </button>
            <button
              id="btn-crear-ingreso-recurrente"
              onClick={() => handleOpenCreate('Ingreso')}
              className="p-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl flex items-center gap-1.5 transition active:scale-95 text-xs font-black uppercase cursor-pointer tracking-wider"
            >
              <Plus className="w-4 h-4 stroke-[3px]" />
              {isES ? 'Crear Ingreso' : 'Create Income'}
            </button>
          </div>
        </div>
      </div>

      {/* Panel de Próximos Recordatorios */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-indigo-600 anim-pulse" />
            {isES ? 'Próximos Pagos y Cobros' : 'Upcoming Payments & Income'}
          </h3>
          <span className="text-[9px] bg-slate-100 font-extrabold text-slate-500 px-2 py-0.5 rounded-full uppercase">
            {isES ? 'Control Diario' : 'Daily Tracker'}
          </span>
        </div>

        {recordatorios.length === 0 ? (
          <div className="text-center py-6 text-slate-500 space-y-1">
            <p className="text-xs font-bold">{isES ? 'No hay pagos recurrentes activos.' : 'No active recurring payments.'}</p>
            <p className="text-[11px]">{isES ? 'Crea un gasto o ingreso recurrente para seguirlo diariamente.' : 'Create a recurring expense or income to track it daily.'}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recordatorios.map(({ g, nextDate, diffDays }) => (
              <div key={`rem-${g.id}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-200/50 hover:border-slate-300 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 leading-tight">{g.nombre}</h4>
                    <p className="text-[9.5px] text-slate-500 font-semibold mt-0.5 flex items-center gap-1">
                      <Tag className="w-2.5 h-2.5" />
                      {tipoRecurrente(g) === 'Ingreso' ? (isES ? 'Ingreso' : 'Income') : traducirCategoria(g.categoria, selectedLanguage)} • {traducirFrecuencia(g.frecuencia, selectedLanguage)}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-black block ${tipoRecurrente(g) === 'Ingreso' ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {tipoRecurrente(g) === 'Ingreso' ? '+' : ''}{formatValue(g.monto)}
                  </span>
                  <span className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-md mt-1 inline-block uppercase leading-none ${
                    diffDays === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : diffDays === 1
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-indigo-50 text-indigo-700'
                  }`}>
                    {diffDays === 0 
                      ? (isES ? 'HOY ⚡' : 'TODAY ⚡') 
                      : diffDays === 1 
                        ? (isES ? 'MAÑANA 🔔' : 'TOMORROW 🔔') 
                        : (isES ? `En ${diffDays} días` : `In ${diffDays} days`)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lista de Tarjetas de Gastos Recurrentes */}
      <div className="space-y-4">
        <h3 className="text-xs font-black uppercase tracking-wider text-[#00897B] pl-1">
          {isES ? `Gastos e Ingresos Recurrentes (${gastosRecurrentes.length})` : `Recurring Expenses & Income (${gastosRecurrentes.length})`}
        </h3>

        {gastosRecurrentes.length === 0 ? (
          <div className="bg-white p-8 rounded-3xl border border-dashed border-slate-300 text-center space-y-3">
            <span className="text-3xl block">📋</span>
            <p className="text-xs font-bold text-slate-500">
              {isES ? 'Aún no registras gastos ni ingresos recurrentes.' : 'No recurring expenses or income registered yet.'}
            </p>
            <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
              {isES 
                ? 'Agrega gastos fijos (arriendo, gimnasio) o ingresos (sueldo mensual o quincenal) para que se registren automáticamente.' 
                : 'Add fixed bills (rent, gym) or income (monthly or biweekly salary) to keep them recorded automatically.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleOpenCreate('Gasto')}
                className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 text-xs font-black rounded-xl bg-[#312E81] text-white cursor-pointer"
              >
                {isES ? '+ Gasto fijo' : '+ Fixed expense'}
              </button>
              <button
                type="button"
                onClick={() => handleOpenCreate('Ingreso')}
                className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 text-xs font-black rounded-xl bg-[#00897B] text-white cursor-pointer"
              >
                {isES ? '+ Ingreso fijo' : '+ Fixed income'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {gastosRecurrentes.map((g) => {
              const nextPayment = proximoPago(g);
              const isToday = nextPayment.getDate() === new Date().getDate() && nextPayment.getMonth() === new Date().getMonth();
              
              return (
                <div 
                  key={g.id} 
                  className={`bg-white rounded-3xl border transition-all p-5 flex flex-col justify-between ${
                    g.activo 
                      ? 'border-slate-200 hover:border-slate-300 shadow-sm' 
                      : 'border-slate-200 bg-slate-50/70 opacity-70'
                  }`}
                >
                  {/* Fila Principal */}
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-2xl ${g.activo ? (tipoRecurrente(g) === 'Ingreso' ? 'bg-emerald-50 text-emerald-600' : 'bg-teal-50 text-teal-600') : 'bg-slate-200 text-slate-500'}`}>
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-slate-900">{g.nombre}</h4>
                          {tipoRecurrente(g) === 'Ingreso' && (
                            <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-full uppercase bg-emerald-100 text-emerald-800">
                              {isES ? 'Ingreso' : 'Income'}
                            </span>
                          )}
                          <span className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded-full uppercase ${
                            g.activo 
                              ? 'bg-teal-100 text-teal-800' 
                              : 'bg-slate-100 text-slate-500'
                          }`}>
                            {g.activo ? (isES ? 'Activo' : 'Active') : (isES ? 'Pausado' : 'Paused')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider mt-1 flex items-center gap-1.5">
                          <span>{traducirFrecuencia(g.frecuencia, selectedLanguage)}</span>
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                          <span>{isES ? 'Días' : 'Days'}: {g.diasPago.join(', ')}</span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`text-base font-black block ${tipoRecurrente(g) === 'Ingreso' ? 'text-emerald-600' : 'text-slate-900'}`}>
                        {tipoRecurrente(g) === 'Ingreso' ? '+' : ''}{formatValue(g.monto)}
                      </span>
                      <span className={`text-[9px] font-bold mt-1 inline-block uppercase p-1 rounded ${
                        isToday && g.activo ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500'
                      }`}>
                        {tipoRecurrente(g) === 'Ingreso' ? (isES ? 'Cobro:' : 'Due:') : (isES ? 'Próximo:' : 'Next:')} {nextPayment.toLocaleDateString(isES ? 'es-ES' : 'en-US', { day: '2-digit', month: 'short' })}
                      </span>
                    </div>
                  </div>

                  {/* Fila de Toggles de Control */}
                  <div className="mt-4 pt-3 border-t border-slate-100/80 flex flex-wrap gap-2 items-center justify-between">
                    <div className="flex items-center gap-3">
                      {/* Auto-registro */}
                      <span className={`text-[9.5px] font-bold flex items-center gap-1 ${g.autoRegistrar ? 'text-teal-700' : 'text-slate-500'}`}>
                        <div className={`w-2 h-2 rounded-full ${g.autoRegistrar ? 'bg-teal-500' : 'bg-slate-300'}`} />
                        {isES ? 'Auto-registro' : 'Auto-register'}
                      </span>
                      {/* Notificar */}
                      <span className={`text-[9.2px] font-bold flex items-center gap-1 ${g.notificacionActiva ? 'text-indigo-700' : 'text-slate-500'}`}>
                        <Bell className={`w-3.5 h-3.5 ${g.notificacionActiva ? 'text-indigo-500' : 'text-slate-300'}`} />
                        {isES ? 'Recordatorio' : 'Reminder'}
                      </span>
                    </div>

                    {/* Acciones de Edición/Pausa/Eliminar */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleActivo(g)}
                        title={g.activo ? (isES ? 'Pausar' : 'Pause') : (isES ? 'Reactivar' : 'Reactivate')}
                        className={`p-2 rounded-xl transition ${
                          g.activo 
                            ? 'hover:bg-amber-50 text-amber-600 bg-amber-50/30' 
                            : 'hover:bg-teal-50 text-teal-600 bg-teal-50/30'
                        } cursor-pointer`}
                      >
                        {g.activo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(g)}
                        className="p-2 hover:bg-slate-100 text-slate-600 rounded-xl transition bg-slate-50 cursor-pointer"
                        title={isES ? 'Editar' : 'Edit'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(g)}
                        className="p-2 hover:bg-red-50 text-red-600 rounded-xl transition bg-red-50/30 cursor-pointer"
                        title={isES ? 'Eliminar' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* «+» flotante de la pestaña Recurrentes: abre un menú con Gasto fijo / Ingreso fijo (mismo lugar que el «+» de las otras pestañas) */}
      {enMarcoApp(
        <div
          id="recurrentes-fab"
          className={`${marcoApp ? 'absolute' : 'fixed'} left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2 lg:hidden`}
          style={{ bottom: 'calc(4rem - 11px + env(safe-area-inset-bottom, 0px))' }}
        >
          {menuMas && (
            <div role="menu" aria-label={isES ? 'Nuevo recurrente' : 'New recurring'} className="flex flex-row gap-2 mb-[5.75rem] p-1.5 rounded-full bg-white/95 shadow-xl ring-1 ring-slate-200">
              <button type="button" role="menuitem" id="btn-fab-gasto-fijo"
                onClick={() => { setMenuMas(false); handleOpenCreate('Gasto'); }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#312E81] text-white text-xs font-black shadow-lg cursor-pointer whitespace-nowrap">
                {isES ? '+ Gasto fijo' : '+ Fixed expense'}
              </button>
              <button type="button" role="menuitem" id="btn-fab-ingreso-fijo"
                onClick={() => { setMenuMas(false); handleOpenCreate('Ingreso'); }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#00897B] text-white text-xs font-black shadow-lg cursor-pointer whitespace-nowrap">
                {isES ? '+ Ingreso fijo' : '+ Fixed income'}
              </button>
            </div>
          )}
          <button
            type="button"
            id="btn-recurrentes-plus"
            aria-haspopup="menu"
            aria-expanded={menuMas}
            aria-label={isES ? 'Agregar gasto o ingreso fijo' : 'Add fixed expense or income'}
            onClick={() => setMenuMas(v => !v)}
            className={`w-14 h-14 bg-[#0d9488] rounded-full flex items-center justify-center text-white border-[3px] border-white shadow-lg active:scale-95 duration-200 cursor-pointer select-none transition-transform ${menuMas ? 'rotate-45' : ''}`}
          >
            <Plus className="w-7 h-7 stroke-[3px]" aria-hidden="true" />
          </button>
        </div>,
        marcoApp
      )}

      {/* Slide-Up modal form */}
      {/* El portal va por fuera de AnimatePresence: AnimatePresence descarta los hijos que no son elementos
          (un portal no lo es), así que «Crear Gasto» / «Crear Ingreso» no abrían nada (ronda UX 1, #28, alta) */}
      {enMarcoApp(
        <AnimatePresence>
        {showForm && (
          <div key="form-recurrente" className={`${marcoApp ? 'absolute' : 'fixed'} inset-0 bg-slate-900/60 backdrop-blur-xs flex items-end justify-center z-[60]`}>
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="bg-white rounded-t-[36px] w-full max-w-md p-6 shadow-2xl relative max-h-[92%] overflow-y-auto no-scrollbar"
            >
              <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto mb-4" />
              
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-base font-black text-slate-900 uppercase tracking-wide">
                  {form.tipo === 'Ingreso'
                    ? (editando
                        ? (isES ? 'Editar Ingreso Recurrente' : 'Edit Recurring Income')
                        : (isES ? 'Nuevo Ingreso Recurrente' : 'New Recurring Income'))
                    : (editando 
                        ? (isES ? 'Editar Gasto Recurrente' : 'Edit Recurring Bill') 
                        : (isES ? 'Nuevo Gasto Recurrente' : 'New Recurring Bill'))}
                </h3>
                <button 
                  onClick={() => setShowForm(false)}
                  className="p-1.5 hover:bg-slate-100 rounded-full transition cursor-pointer text-slate-500 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-5">
                {/* Tipo: Gasto o Ingreso */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl">
                  {(['Gasto', 'Ingreso'] as TipoMovimiento[]).map(t => {
                    const sel = (form.tipo || 'Gasto') === t;
                    return (
                      <button
                        type="button"
                        key={`tipo-${t}`}
                        onClick={() => {
                          if (editando || sel) return;
                          setForm(
                            t === 'Ingreso'
                              ? { ...form, tipo: t, categoria: 'Ingresos', metodoPago: 'Transferencia Bancaria', frecuencia: FRECUENCIA_INGRESO_DEFECTO, diasPago: [...DIAS_INGRESO_DEFECTO] }
                              : { ...form, tipo: t, categoria: 'Servicios', metodoPago: 'Tarjeta de Crédito', frecuencia: 'Mensual', diasPago: [5] }
                          );
                        }}
                        className={`py-2 text-[11px] font-black uppercase tracking-wide rounded-xl transition ${
                          sel
                            ? (t === 'Ingreso' ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-900 text-white shadow-sm')
                            : 'text-slate-500'
                        } ${editando && !sel ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        {t === 'Gasto' ? (isES ? 'Gasto' : 'Expense') : (isES ? 'Ingreso' : 'Income')}
                      </button>
                    );
                  })}
                </div>

                {/* Nombre */}
                <div>
                  <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                    {form.tipo === 'Ingreso' ? (isES ? 'Nombre del Ingreso' : 'Income Name') : (isES ? 'Nombre del Gasto' : 'Bill Name')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={form.tipo === 'Ingreso'
                      ? (isES ? 'Ej: Sueldo, Arriendo recibido, Pensión' : 'e.g. Salary, Rental income')
                      : (isES ? 'Ej: Arriendo, Plan Móvil, Netflix' : 'e.g. Rent, Mobile Plan, Netflix')}
                    value={form.nombre || ''}
                    onChange={e => setForm({ ...form, nombre: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-300 focus:border-indigo-500 rounded-xl outline-none font-bold text-slate-800 text-sm"
                  />
                </div>

                {/* Monto y Moneda País */}
                <div id="form-pricing" className="grid grid-cols-[1.2fr_1fr] gap-4">
                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                      {isES ? 'Monto' : 'Amount'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-black text-sm">
                        {currencySymbol}
                      </span>
                      <InputMiles
                        id="input-monto-recurrente"
                        required
                        placeholder={ejemploMonto(effectiveCountry === 'CL' ? 8500 : 25000, isES ? 'ES' : 'EN')}
                        valor={leerMontoEntero(formMontoText) || null}
                        onValor={n => setFormMontoText(n > 0 ? String(n) : '')}
                        className="w-full pl-8 pr-2 py-3 bg-slate-50 border border-slate-300 focus:border-indigo-500 rounded-xl outline-none font-extrabold text-slate-800 text-sm placeholder:text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                      {isES ? 'País de Registro' : 'Country Context'}
                    </label>
                    <div className="px-4 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-black text-slate-800 flex items-center justify-between cursor-not-allowed">
                      <span>{effectiveCountry === 'CL' ? '🇨🇱 Chile (CLP)' : '🇨🇴 Colombia (COP)'}</span>
                      <Info className="w-4 h-4 text-slate-500" />
                    </div>
                  </div>
                </div>

                {/* Categoría y Método de Pago */}
                <div className="grid gap-4 grid-cols-1">
                  {form.tipo !== 'Ingreso' && (
                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                      {isES ? 'Categoría' : 'Category'}
                    </label>
                    <select
                      value={form.categoria || 'Servicios'}
                      onChange={e => setForm({ ...form, categoria: e.target.value })}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800 text-xs outline-none cursor-pointer"
                    >
                      {CATEGORIES_PRESETS.map(cat => (
                        <option key={cat.value} value={cat.value}>
                          {isES ? cat.labelES : cat.labelEN}
                        </option>
                      ))}
                    </select>
                  </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                      {form.tipo === 'Ingreso' ? (isES ? 'Forma de Cobro' : 'Received Via') : (isES ? 'Método de Pago' : 'Payment Method')}
                    </label>
                    <select
                      value={form.metodoPago || 'Efectivo'}
                      onChange={e => setForm({ ...form, metodoPago: e.target.value })}
                      className="w-full pl-4 pr-9 py-3 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-800 text-xs outline-none cursor-pointer"
                    >
                      {formasDePagoRecurrentes(effectiveCountry).map(m => (
                        <option key={m} value={m}>{traducirFormaPago(m, selectedLanguage)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Chips de Frecuencia */}
                <div>
                  <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                    {isES ? 'Frecuencia de Pago' : 'Billing Frequency'}
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['Semanal', 'Quincenal', 'Mensual', 'Bimestral'] as FrecuenciaRecurrente[]).map(freq => {
                      const isSelected = form.frecuencia === freq;
                      return (
                        <button
                          type="button"
                          key={`freq-${freq}`}
                          onClick={() => setForm({
                            ...form,
                            frecuencia: freq,
                            // Mensual deja solo el primer día; Quincenal sugiere 15 y 30 (ver diasAlCambiarFrecuencia)
                            diasPago: diasAlCambiarFrecuencia(freq, form.diasPago, diaMensualRef.current)
                          })}
                          className={`py-2 px-1 text-[10.5px] font-black uppercase tracking-tight rounded-xl border transition cursor-pointer ${
                            isSelected 
                              ? 'bg-slate-900 border-slate-900 text-white shadow-sm' 
                              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                          }`}
                        >
                          {isES ? freq : (
                            freq === 'Semanal' ? 'Weekly' :
                            freq === 'Quincenal' ? 'Biweekly' :
                            freq === 'Mensual' ? 'Monthly' : 'Bimonthly'
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Grid de días de pago */}
                <div>
                  <label className="block text-[11px] font-black uppercase text-slate-500 mb-2">
                    {isES ? 'Días del Mes para Cobro / Pago' : 'Days of Month for Billing'}
                  </label>
                  <p className="text-[9px] text-indigo-700 font-extrabold mb-2 uppercase leading-snug">
                    📌 {isES 
                      ? 'Toca un día para quitarlo o agregarlo. Debe quedar al menos un día. En quincena, 15 y 30 vienen preseleccionados (puedes dejar solo uno). Los días 29, 30 y 31 se registran el último día del mes si el mes es más corto.' 
                      : 'Tap a day to add or remove it. At least one day is required. For a biweekly salary, 15 and 30 start selected (you can leave just one). Days 29-31 fall on the last day of shorter months.'}
                  </p>
                  <div className="grid grid-cols-7 gap-1.5 p-2 bg-slate-100 rounded-2xl">
                    {Array.from({ length: 31 }, (_, i) => i + 1).map(day => {
                      const isSelected = (form.diasPago || []).includes(day);
                      const esElUnico = isSelected && (form.diasPago || []).length === 1;
                      return (
                        <button
                          type="button"
                          key={`day-${day}`}
                          onClick={() => handleToggleDay(day)}
                          title={esElUnico ? (isES ? 'Debe quedar al menos un día' : 'At least one day is required') : undefined}
                          aria-pressed={isSelected}
                          className={`py-1.5 text-xs font-black rounded-lg transition cursor-pointer select-none ${
                            isSelected 
                              ? 'bg-teal-600 text-white shadow-xs scale-102 font-black' 
                              : 'bg-white hover:bg-slate-50 text-slate-700 font-semibold'
                          } ${esElUnico ? 'ring-2 ring-teal-300 ring-offset-1' : ''}`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] font-bold text-slate-600 mt-2">
                    {isES
                      ? `Se registrará ${vecesAlMes === 1 ? '1 vez' : `${vecesAlMes} veces`} al mes${totalFormularioMensual > 0 ? ` · total ${formatValue(totalFormularioMensual)}` : ''}`
                      : `Recorded ${vecesAlMes === 1 ? 'once' : `${vecesAlMes} times`} a month${totalFormularioMensual > 0 ? ` · total ${formatValue(totalFormularioMensual)}` : ''}`}
                  </p>
                  {avisoDiaMinimo && (
                    <p className="text-[11px] font-extrabold text-amber-700 mt-1">
                      {isES ? 'Deja al menos un día seleccionado.' : 'Leave at least one day selected.'}
                    </p>
                  )}
                </div>

                {/* Toggles */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
                  {/* Auto-registrar */}
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-extrabold text-slate-800 block">
                        ⚡ {isES ? 'Habilitar Auto-Registro' : 'Enable Auto-Registration'}
                      </span>
                      <span className="text-[9px] text-slate-500 leading-tight block mt-0.5">
                        {isES 
                          ? (form.tipo === 'Ingreso'
                              ? 'El ingreso se registra automáticamente en Balance el día indicado (la app debe abrirse ese día o después).'
                              : 'El gasto se registra automáticamente en Balance el día indicado sin abrir la app.')
                          : 'Adds transaction to your Balance sheet automatically on specified days.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, autoRegistrar: !form.autoRegistrar })}
                      className="cursor-pointer"
                    >
                      <div className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 ${form.autoRegistrar ? 'bg-teal-600' : 'bg-slate-400'}`}>
                        <div className={`bg-white w-5 h-5 rounded-full shadow-md transform duration-200 ${form.autoRegistrar ? 'translate-x-5' : 'translate-x-0'}`} />
                      </div>
                    </button>
                  </div>

                  {/* Notificacion */}
                  <div className="flex items-center justify-between border-t border-slate-200/60 pt-3">
                    <div>
                      <span className="text-[11px] font-extrabold text-slate-800 block">
                        🔔 {isES ? 'Recibir Recordatorio' : 'Get Reminders'}
                      </span>
                      <span className="text-[9px] text-slate-500 leading-tight block mt-0.5">
                        {isES 
                          ? 'Muestra una notificación en tu navegador el día de cobro.' 
                          : 'Pushes a custom push reminder on your web browser the billing day.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleNotification(!form.notificacionActiva)}
                      className="cursor-pointer"
                    >
                      <div className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 ${form.notificacionActiva ? 'bg-teal-600' : 'bg-slate-400'}`}>
                        <div className={`bg-white w-5 h-5 rounded-full shadow-md transform duration-200 ${form.notificacionActiva ? 'translate-x-5' : 'translate-x-0'}`} />
                      </div>
                    </button>
                  </div>

                  {/* Aviso previo */}
                  <div className="flex items-center justify-between border-t border-slate-200/60 pt-3">
                    <div>
                      <span className="text-[11px] font-extrabold text-slate-800 block">
                        ⏳ {isES ? 'Aviso previo (1 día antes)' : 'Pre-alert (1 day before)'}
                      </span>
                      <span className="text-[9px] text-slate-500 leading-tight block mt-0.5">
                        {isES 
                          ? 'Activa para anticipar el registro 1 día antes del vencimiento fijado.' 
                          : 'Activate to warn you 1 day in advance of billing date.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, avisoPrevio: !form.avisoPrevio })}
                      className="cursor-pointer"
                    >
                      <div className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 ${form.avisoPrevio ? 'bg-teal-600' : 'bg-slate-400'}`}>
                        <div className={`bg-white w-5 h-5 rounded-full shadow-md transform duration-200 ${form.avisoPrevio ? 'translate-x-5' : 'translate-x-0'}`} />
                      </div>
                    </button>
                  </div>
                </div>

                {/* Botón Guardar */}
                <button
                  type="button"
                  onClick={handleSave}
                  className="w-full py-3 bg-slate-900 border border-slate-800 hover:bg-slate-900 text-white font-black text-xs uppercase tracking-widest rounded-xl transition cursor-pointer active:scale-98 shadow-sm"
                >
                  {form.tipo === 'Ingreso'
                    ? (isES ? 'Guardar Ingreso Recurrente' : 'Save Recurring Income')
                    : (isES ? 'Guardar Gasto Recurrente' : 'Save Recurring Expense')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>,
        marcoApp
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.gastosRecurrentes === nextProps.gastosRecurrentes &&
    prevProps.todosLosGastos === nextProps.todosLosGastos &&
    prevProps.selectedLanguage === nextProps.selectedLanguage &&
    prevProps.effectiveCountry === nextProps.effectiveCountry &&
    prevProps.transacciones === nextProps.transacciones
  );
});
