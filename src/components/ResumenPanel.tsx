import React from 'react';
import { hoyLocal, fechaCorta } from '../fechas';
import { TrendingUp, TrendingDown, Plus, X, MoreHorizontal, Trash, PieChart, Eye, EyeOff, Search, Repeat, Sparkles, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { FiltroTiempo } from '../types';
import { Gmf4x1000 } from './Gmf4x1000';
import { TendenciaMensual } from './TendenciaMensual';
import { Presupuestos, BannerPresupuestos } from './Presupuestos';
import { formatearSaldo, progresoGasto, etiquetaFiltro } from '../pais';
import { GastosRecurrentes } from './GastosRecurrentes';
import { traducirFormaPago, traducirCategoria } from '../etiquetas';
import { PieChart as RechartsPieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import type { Categoria, GastoRecurrente, Transaccion } from '../types';
import type { MonedaPais } from '../movimientos';

interface ResumenPanelProps {
  activeBalanceSubTab: 'movimientos' | 'recurrentes' | 'cuotas';
  busquedaGasto: string;
  categorias: Omit<Categoria, 'monto'>[];
  cuotaDetailTx: any;
  effectiveCountry: 'CO' | 'CL';
  expandedMovCuota: any;
  filterTransactions: any;
  filtroSeleccionado: FiltroTiempo;
  formatLocalYYYYMMDD: any;
  formatSafeDateString: any;
  gastosRecurrentes: GastoRecurrente[];
  getCategoriaMonto: any;
  handleBorrarTransaccion: any;
  handleClearAll: any;
  handleEliminarPresupuesto: any;
  handleGuardarPresupuesto: any;
  handleTap: () => void;
  hideBalances: boolean;
  hoveredSlice: any;
  isMuted: boolean;
  maxCategoriaMonto: number;
  monedaPresupuesto: MonedaPais;
  notifPresupuesto: any;
  ordenSeleccionado: string;
  presupuestos: any;
  rangoFin: string;
  rangoInicio: string;
  saveGastosRecurrentes: any;
  selectedLanguage: 'ES' | 'EN';
  setActiveBalanceSubTab: (v: 'movimientos' | 'recurrentes' | 'cuotas') => void;
  setBusquedaGasto: (v: string) => void;
  setCuotaDetailTx: any;
  setEditingTransaction: any;
  setExpandedMovCuota: (v: any) => void;
  setFiltroSeleccionado: (v: FiltroTiempo) => void;
  setHideBalances: (v: boolean) => void;
  setHoveredSlice: (v: any) => void;
  setInitialTransactionForModal: (v: any) => void;
  setIsAddingOpen: (v: boolean) => void;
  setOrdenSeleccionado: (v: string) => void;
  setPopupInitialChoice: (v: any) => void;
  setQuickAddCategory: any;
  setQuickAddDescripcion: any;
  setQuickAddFecha: any;
  setQuickAddFormaPago: any;
  setQuickAddMonto: any;
  setQuickAddOpen: (v: boolean) => void;
  setRangoFin: (v: string) => void;
  setRangoInicio: (v: string) => void;
  setShowManageCategories: (v: boolean) => void;
  t: (key: any, replaces?: Record<string, string>) => string;
  totalActivos: number;
  totalPasivos: number;
  totalRecurrentesPeriodo: number;
  transacciones: Transaccion[];
  transaccionesFiltradas: Transaccion[];
  transaccionesFiltradasLista: Transaccion[];
  transaccionesPais: Transaccion[];
  translateCategory: (catName: string) => string;
  triggerDynamicIsland: (title: string, msg: string, isPositive: boolean) => void;
  CATEGORIAS_PREDEFINIDAS: Omit<Categoria, 'monto'>[];
  playTone: (type: 'tap' | 'success' | 'delete' | 'voice', isMuted: boolean) => void;
  renderCategoriaIcon: (iconName: string, color: string, className?: string) => React.ReactNode;
  /** Atajo «Pregúntale a Finn» sobre el Balance (UX 1, M4) */
  preguntarPrako?: { etiqueta: string; onClick: () => void };
}

export default function ResumenPanel({
  activeBalanceSubTab,
  busquedaGasto,
  categorias,
  cuotaDetailTx,
  effectiveCountry,
  expandedMovCuota,
  filterTransactions,
  filtroSeleccionado,
  formatLocalYYYYMMDD,
  formatSafeDateString,
  gastosRecurrentes,
  getCategoriaMonto,
  handleBorrarTransaccion,
  handleClearAll,
  handleEliminarPresupuesto,
  handleGuardarPresupuesto,
  handleTap,
  hideBalances,
  hoveredSlice,
  isMuted,
  maxCategoriaMonto,
  monedaPresupuesto,
  notifPresupuesto,
  ordenSeleccionado,
  presupuestos,
  rangoFin,
  rangoInicio,
  saveGastosRecurrentes,
  selectedLanguage,
  setActiveBalanceSubTab,
  setBusquedaGasto,
  setCuotaDetailTx,
  setEditingTransaction,
  setExpandedMovCuota,
  setFiltroSeleccionado,
  setHideBalances,
  setHoveredSlice,
  setInitialTransactionForModal,
  setIsAddingOpen,
  setOrdenSeleccionado,
  setPopupInitialChoice,
  setQuickAddCategory,
  setQuickAddDescripcion,
  setQuickAddFecha,
  setQuickAddFormaPago,
  setQuickAddMonto,
  setQuickAddOpen,
  setRangoFin,
  setRangoInicio,
  setShowManageCategories,
  t,
  totalActivos,
  totalPasivos,
  totalRecurrentesPeriodo,
  transacciones,
  transaccionesFiltradas,
  transaccionesFiltradasLista,
  transaccionesPais,
  translateCategory,
  triggerDynamicIsland,
  CATEGORIAS_PREDEFINIDAS,
  playTone,
  renderCategoriaIcon,
  preguntarPrako,
}: ResumenPanelProps) {
  return (
      <div className="p-5 space-y-5">
        {preguntarPrako && (
          <button
            type="button"
            onClick={preguntarPrako.onClick}
            className="w-full min-h-[44px] flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-teal-50 border border-teal-200 text-[#00695C] text-xs font-black text-left hover:bg-teal-100 transition"
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{preguntarPrako.etiqueta}</span>
            <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        )}
        {/* Sin movimientos: la guía para registrar el primero, arriba y sin desplazarse (UX PR #49) */}
        {activeBalanceSubTab === 'movimientos' && transaccionesPais.length === 0 && (
          <div id="primer-movimiento-vacio" className="bg-white border border-dashed border-teal-300 rounded-2xl p-4 text-center">
            <p className="text-sm font-black text-slate-800 mb-1">
              {selectedLanguage === 'ES' ? '📸 Importa tus gastos' : '📸 Import your expenses'}
            </p>
            <p className="text-[10.5px] text-slate-500 leading-relaxed mb-3">
              {selectedLanguage === 'ES'
                ? 'Todavía no hay movimientos. Importa tu extracto o agrega un gasto a mano.'
                : 'No transactions yet. Import your statement or add an expense manually.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { handleTap(); setInitialTransactionForModal(null); setPopupInitialChoice('choice'); setIsAddingOpen(true); }}
                className="bg-[#008B81] text-white py-2.5 rounded-xl font-black text-xs cursor-pointer"
              >
                {selectedLanguage === 'ES' ? '📸 Importar extracto' : '📸 Import statement'}
              </button>
              <button
                type="button"
                onClick={() => { handleTap(); setInitialTransactionForModal(null); setPopupInitialChoice('form'); setIsAddingOpen(true); }}
                className="border border-[#008B81] text-[#008B81] py-2.5 rounded-xl font-black text-xs cursor-pointer"
              >
                {selectedLanguage === 'ES' ? '+ Agregar manual' : '+ Add manually'}
              </button>
            </div>
          </div>
        )}
        {/* --- FILTRO DE TIEMPO (Pill Slide iOS - NOW AT THE TOP CONSTRAINING EVERYTHING BELOW) --- */}
        <div id="filtro-tiempo" className="overflow-x-auto no-scrollbar pt-1">
          <div className="flex bg-gray-100 p-1 rounded-xl relative">
            {(['Día', 'Semana', 'Mes', 'Año', 'Personalizado'] as FiltroTiempo[]).map((f) => {
              const sel = filtroSeleccionado === f;
              return (
                <button
                  id={`btn-filtro-${f}`}
                  key={f}
                  onClick={() => { handleTap(); setFiltroSeleccionado(f); }}
                  className="relative flex-1 text-center py-2 text-xs font-semibold rounded-lg focus:outline-none transition-colors z-10 whitespace-nowrap px-3 cursor-pointer"
                  style={{ color: sel ? '#ffffff' : '#4B5563' }}
                >
                  {sel && (
                    <motion.div
                      layoutId="activeFilterBg"
                      className="absolute inset-0 bg-[#312E81] rounded-lg -z-10 shadow-sm"
                      transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                    />
                  )}
                  {etiquetaFiltro(f, selectedLanguage)}
                </button>
              );
            })}
          </div>
        </div>

        {filtroSeleccionado === 'Personalizado' && (
          <div className="flex items-end gap-2 mt-2 px-1">
            <div className="flex-1 text-left">
              <label className="block text-[9px] font-black uppercase text-slate-500 mb-1">
                {selectedLanguage === 'ES' ? 'Desde' : 'From'}
              </label>
              <input
                type="date"
                lang={selectedLanguage === 'ES' ? 'es-CO' : 'en'}
                aria-label={selectedLanguage === 'ES' ? 'Desde' : 'From'}
                value={rangoInicio}
                max={rangoFin || undefined}
                onChange={(e) => setRangoInicio(e.target.value)}
                className="w-full text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700"
              />
            </div>
            <div className="flex-1 text-left">
              <label className="block text-[9px] font-black uppercase text-slate-500 mb-1">
                {selectedLanguage === 'ES' ? 'Hasta' : 'To'}
              </label>
              <input
                type="date"
                lang={selectedLanguage === 'ES' ? 'es-CO' : 'en'}
                aria-label={selectedLanguage === 'ES' ? 'Hasta' : 'To'}
                value={rangoFin}
                min={rangoInicio || undefined}
                onChange={(e) => setRangoFin(e.target.value)}
                className="w-full text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700"
              />
            </div>
          </div>
        )}

        {/* --- RESUMEN DE PRESUPUESTOS EN RIESGO / EXCEDIDOS --- */}
        <BannerPresupuestos
          presupuestos={presupuestos}
          transacciones={transacciones}
          moneda={monedaPresupuesto}
          idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
          onVer={() => { handleTap(); document.getElementById('presupuestos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
        />

        {/* --- HEADER DE TOTALES (Solo una fila / iOS layout premium) --- */}
    <div id="totales-container" className="grid grid-cols-2 gap-3.5">
      {/* Activos */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-emerald-600 glass-card p-4 rounded-2xl shadow-sm text-white flex flex-col justify-between"
        style={{ backgroundImage: 'linear-gradient(135deg, #10B981, #059669)' }}
      >
        <div className="flex justify-between items-center w-full">
          <span className="text-[11px] font-black tracking-widest text-[#D1FAE5] uppercase">
            {selectedLanguage === 'ES' ? 'INGRESOS TOTALES' : 'TOTAL INCOME'}
          </span>
          <button 
            onClick={(e) => { e.stopPropagation(); handleTap(); setHideBalances(!hideBalances); }}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 -mr-1 text-emerald-100 hover:text-white hover:bg-white/15 rounded-lg transition cursor-pointer"
            title={hideBalances ? (selectedLanguage === 'EN' ? "Show balance" : "Mostrar balance") : (selectedLanguage === 'EN' ? "Hide balance" : "Ocultar balance")}
            aria-label={hideBalances ? (selectedLanguage === 'EN' ? "Show balance" : "Mostrar balance") : (selectedLanguage === 'EN' ? "Hide balance" : "Ocultar balance")}
          >
            {hideBalances ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="mt-2.5">
          <span className="text-2xl font-extrabold block">
            {hideBalances ? "******" : formatearSaldo(totalActivos, effectiveCountry)}
          </span>
          <span className="text-[11px] text-emerald-100 flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" /> {selectedLanguage === 'ES' ? 'ingresos vigentes' : 'current income'}
          </span>
        </div>
      </motion.div>
 
      {/* Pasivos */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-red-600 glass-card p-4 rounded-2xl shadow-sm text-white flex flex-col justify-between"
        style={{ backgroundImage: 'linear-gradient(135deg, #EF4444, #DC2626)' }}
      >
        <div className="flex justify-between items-center w-full">
          <span className="text-[11px] font-black tracking-widest text-[#FEE2E2] uppercase">
            {selectedLanguage === 'ES' ? 'GASTOS TOTALES' : 'TOTAL EXPENSES'}
          </span>
          <button 
            onClick={(e) => { e.stopPropagation(); handleTap(); setHideBalances(!hideBalances); }}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 -mr-1 text-red-100 hover:text-white hover:bg-white/15 rounded-lg transition cursor-pointer"
            title={hideBalances ? (selectedLanguage === 'EN' ? "Show balance" : "Mostrar balance") : (selectedLanguage === 'EN' ? "Hide balance" : "Ocultar balance")}
            aria-label={hideBalances ? (selectedLanguage === 'EN' ? "Show balance" : "Mostrar balance") : (selectedLanguage === 'EN' ? "Hide balance" : "Ocultar balance")}
          >
            {hideBalances ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="mt-2.5">
          <span className="text-2xl font-extrabold block">
            {hideBalances ? "******" : formatearSaldo(totalPasivos, effectiveCountry)}
          </span>
          <span className="text-[11px] text-red-100 flex items-center gap-1 mt-1">
            <TrendingDown className="w-3 h-3" /> {selectedLanguage === 'ES' ? 'egresos calculados' : 'calculated expenses'}
          </span>
          {totalRecurrentesPeriodo > 0 && (
            <div className="mt-1.5 pt-1.5 border-t border-red-400/40">
              <span className="text-[9px] text-red-200 flex items-center gap-1">
                <Repeat className="w-2.5 h-2.5" />
                {selectedLanguage === 'ES' ? 'Recurrentes: ' : 'Recurring: '}
                <span className="font-black text-white">
                  {hideBalances ? "***" : `$${totalRecurrentesPeriodo.toLocaleString('es-CO', { maximumFractionDigits: 0 })}`}
                </span>
              </span>
            </div>
          )}
        </div>
      </motion.div>
    </div>

    {/* --- BALANCE GENERAL RESUMEN --- */}
    <div id="balance-resumen" className="bg-white p-4 rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-gray-100">
      <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
        <div className="flex items-center gap-1.5">
          <span>{selectedLanguage === 'ES' ? 'Balance de Operaciones' : 'Operating balance'} ({etiquetaFiltro(filtroSeleccionado, selectedLanguage)})</span>
          <button 
            onClick={(e) => { e.stopPropagation(); handleTap(); setHideBalances(!hideBalances); }}
            className="p-0.5 text-slate-500 hover:text-slate-600 rounded-md transition cursor-pointer"
            title={hideBalances ? (selectedLanguage === 'EN' ? "Show balance" : "Mostrar balance") : (selectedLanguage === 'EN' ? "Hide balance" : "Ocultar balance")}
            aria-label={hideBalances ? (selectedLanguage === 'EN' ? "Show balance" : "Mostrar balance") : (selectedLanguage === 'EN' ? "Hide balance" : "Ocultar balance")}
          >
            {hideBalances ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        </div>
        <span className="font-semibold text-gray-700">{selectedLanguage === 'ES' ? 'Progreso Gasto' : 'Spending progress'}</span>
      </div>
      <div className="flex justify-between items-baseline mb-2">
        <span className={`text-2xl font-black ${totalActivos - totalPasivos >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
          {hideBalances ? "******" : formatearSaldo(totalActivos - totalPasivos, effectiveCountry)}
        </span>
        <span className="text-xs font-semibold text-rose-600">
          {progresoGasto(totalActivos, totalPasivos, selectedLanguage).texto}
        </span>
      </div>
      <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
        <div 
          className={`h-full rounded-full transition-all duration-500 ${totalActivos - totalPasivos >= 0 ? 'bg-indigo-600' : 'bg-rose-500'}`}
          style={{ width: `${progresoGasto(totalActivos, totalPasivos, selectedLanguage).porcentaje}%` }}
        />
      </div>
    </div>

    {/* --- PRESUPUESTOS DEL MES --- */}
    <Presupuestos
      presupuestos={presupuestos}
      transacciones={transacciones}
      moneda={monedaPresupuesto}
      categorias={categorias.map(c => c.nombre)}
      idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
      hideBalances={hideBalances}
      traducirCategoria={translateCategory}
      onGuardar={handleGuardarPresupuesto}
      onEliminar={handleEliminarPresupuesto}
      notificaciones={{
        soporte: notifPresupuesto.soporte,
        activa: notifPresupuesto.activa,
        mensaje: notifPresupuesto.mensaje,
        onActivar: () => { void notifPresupuesto.activar(); },
        onDesactivar: notifPresupuesto.desactivar,
        onProbar: () => { void notifPresupuesto.probar(selectedLanguage === 'EN' ? 'EN' : 'ES'); },
        push: notifPresupuesto.push,
      }}
    />

    {/* --- 4x1000 (GMF): solo Colombia --- */}
    {effectiveCountry === 'CO' && (
      <Gmf4x1000
        idioma={selectedLanguage === 'EN' ? 'EN' : 'ES'}
        transaccionesPeriodo={transaccionesFiltradas}
        periodoLabel={filtroSeleccionado === 'Personalizado' ? (selectedLanguage === 'ES' ? 'rango elegido' : 'selected range') : etiquetaFiltro(filtroSeleccionado, selectedLanguage)}
        hideBalances={hideBalances}
      />
    )}

    {/* --- TENDENCIA MENSUAL + EXPORTAR AÑO A EXCEL --- */}
    <TendenciaMensual
      transacciones={transacciones}
      moneda={effectiveCountry === 'CL' ? 'CLP' : 'COP'}
      hideBalances={hideBalances}
      idioma={selectedLanguage}
      onExportResultado={(ok, mensaje) => {
        triggerDynamicIsland(ok ? (selectedLanguage === 'ES' ? "Exportación lista" : "Export ready") : (selectedLanguage === 'ES' ? "Error al exportar" : "Export failed"), mensaje, ok);
        playTone(ok ? 'success' : 'delete', isMuted);
      }}
    />

    {/* --- DYNAMIC PIE/DONUT CHART CARD --- */}
    {(() => {
      const totalGastosFiltrados = categorias.reduce((sum, c) => sum + getCategoriaMonto(c.nombre), 0);
      
      let cumulativePercentage = 0;
      const slicesData = categorias.map((c) => {
        const val = getCategoriaMonto(c.nombre);
        const percentage = totalGastosFiltrados > 0 ? (val / totalGastosFiltrados) * 100 : 0;
        const currentOffset = -cumulativePercentage;
        cumulativePercentage += percentage;
        return {
          ...c,
          monto: val,
          percentage,
          offset: currentOffset,
        };
      }).filter(s => s.monto > 0);

      return (
        <div className="bg-white rounded-2xl p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] border border-gray-100 space-y-4 text-left">
          <div className="flex flex-col text-left">
            <h3 className="text-xs font-black text-slate-800 tracking-wider block uppercase">{selectedLanguage === 'ES' ? 'Análisis de Gastos' : 'Spending analysis'}</h3>
            <span className="text-[11px] text-slate-500 font-semibold mt-0.5">{selectedLanguage === 'ES' ? 'Distribución porcentual por categoría' : 'Percentage breakdown by category'} ({etiquetaFiltro(filtroSeleccionado, selectedLanguage)})</span>
          </div>

          {totalGastosFiltrados === 0 ? (
            <div className="py-8 px-4 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
              <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-500">
                <PieChart className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-500">{selectedLanguage === 'ES' ? <>No hay gastos en {filtroSeleccionado} para graficar</> : <>No expenses in {etiquetaFiltro(filtroSeleccionado, selectedLanguage)} to chart</>}</p>
              <p className="text-[9.5px] text-slate-500 font-semibold leading-tight">{selectedLanguage === 'ES' ? 'Registra egresos para ver la gráfica interactiva' : 'Record expenses to see the interactive chart'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              {/* Interactive Recharts Donut */}
              <div className="md:col-span-12 lg:col-span-5 flex justify-center relative h-[220px]">
                <div className="w-full h-full absolute inset-0">
                  <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 220 }}>
                    <RechartsPieChart>
                      <Pie
                        data={slicesData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={2}
                        dataKey="monto"
                        nameKey="nombre"
                        onMouseEnter={(_, index) => setHoveredSlice(slicesData[index].nombre)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        labelLine={true}
                        label={({ cx, cy, midAngle, innerRadius, outerRadius, value, name, percent, payload }) => {
                          const RADIAN = Math.PI / 180;
                          // Place label outside the pie chart
                          const radius = outerRadius + 22; 
                          const x = cx + radius * Math.cos(-midAngle * RADIAN);
                          const y = cy + radius * Math.sin(-midAngle * RADIAN);
                          if (percent < 0.03) return null; // Don't show labels for tiny slices
                          return (
                            <text 
                              x={x} 
                              y={y} 
                              fill="#475569" 
                              textAnchor={x > cx ? 'start' : 'end'} 
                              dominantBaseline="central" 
                              className="text-[9.5px] md:text-[11px] font-extrabold" 
                              style={{ pointerEvents: 'none' }}
                            >
                              {`${translateCategory(payload.nombre)} ${(percent * 100).toFixed(0)}%`}
                            </text>
                          );
                        }}
                      >
                        {slicesData.map((entry, index) => (
                          <Cell 
                            key={`cell-${index}`} 
                            fill={entry.color} 
                            stroke={hoveredSlice === entry.nombre ? '#fff' : 'transparent'}
                            strokeWidth={hoveredSlice === entry.nombre ? 2 : 0}
                            style={{
                              outline: 'none',
                              transition: 'all 300ms ease',
                              transformOrigin: 'center',
                              transform: hoveredSlice === entry.nombre ? 'scale(1.05)' : 'scale(1)',
                            }}
                          />
                        ))}
                      </Pie>
                    </RechartsPieChart>
                  </ResponsiveContainer>
                </div>
                
                {/* Hole text in the middle */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
                  <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block truncate max-w-[80px]">
                    {hoveredSlice ? hoveredSlice : (selectedLanguage === 'ES' ? 'Total Gasto' : 'Total Expense')}
                  </span>
                  <span className="text-xs font-black text-slate-800 mt-0.5 block truncate max-w-full">
                    ${(hoveredSlice 
                      ? getCategoriaMonto(hoveredSlice) 
                      : totalGastosFiltrados
                    ).toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                  </span>
                </div>
              </div>

              {/* Legend on the Right */}
              <div className="md:col-span-12 lg:col-span-7 space-y-1.5 w-full">
                {slicesData.map((slice) => {
                  const isHovered = hoveredSlice === slice.nombre;
                  return (
                    <div 
                      key={slice.nombre}
                      onMouseEnter={() => setHoveredSlice(slice.nombre)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      className={`flex items-center justify-between p-1.5 px-2 rounded-xl transition-all border duration-200 cursor-pointer ${
                        isHovered ? 'bg-slate-50 border-slate-200/60 shadow-3xs scale-[1.01]' : 'border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {/* Custom Dot indicating category color */}
                        <div 
                          className="w-2 rounded-full flex-shrink-0 aspect-square" 
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="text-[10.5px] font-bold text-slate-700">
                          {translateCategory(slice.nombre)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-right flex-shrink-0">
                        <span className="text-[10.5px] font-black text-slate-800">
                          ${slice.monto.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                        </span>
                        <span className="text-[9px] font-black text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded-full min-w-8 text-center block">
                          {Math.round(slice.percentage)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    })()}

    {/* --- GRID DE CATEGORÍAS (Visual Metrics) --- */}
    <div className="space-y-3.5">
      <div className="flex justify-between items-center">
        <h3 className="text-xs font-extrabold text-black tracking-wider block uppercase">
          {selectedLanguage === 'ES' ? 'Categorías de Gasto' : 'Expense Categories'}
        </h3>
        <button
          onClick={() => { handleTap(); setShowManageCategories(true); }}
          className="text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 rounded-lg py-1.5 transition-all shadow-sm cursor-pointer border border-indigo-700"
        >
          {selectedLanguage === 'ES' ? '⚙️ Personalizar' : '⚙️ Customize'}
        </button>
      </div>

      <div id="grid-categorias" className="grid grid-cols-2 gap-3.5">
        {categorias.map((c) => {
          const val = getCategoriaMonto(c.nombre);
          const progressPercentage = Math.min((val / maxCategoriaMonto) * 100, 100);

          return (
            <motion.div
              key={c.nombre}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                handleTap();
                setQuickAddCategory(c.nombre);
                setQuickAddMonto('');
                setQuickAddDescripcion('');
                setQuickAddFormaPago('Efectivo');
                setQuickAddFecha(hoyLocal());
                setQuickAddOpen(true);
              }}
              className="bg-white rounded-2xl p-4 shadow-[0_2px_8px_rgba(0,0,0,0.02)] border border-gray-100 hover:border-[#00897B]/30 hover:shadow-xs flex flex-col justify-between min-h-[110px] cursor-pointer transition-all"
            >
              <div className="flex justify-between items-start">
                <div className="p-2 rounded-xl bg-gray-50">
                  {renderCategoriaIcon(c.icon, c.color, "w-5.5 h-5.5")}
                </div>
                <div className="flex items-center gap-1 shrink-1 justify-end">
                  <span className="text-[11px] font-black text-slate-800 uppercase tracking-tight text-right">
                    {translateCategory(c.nombre)}
                  </span>
                  <div className="flex-shrink-0 flex items-center justify-center w-4 h-4 rounded-full bg-teal-50 text-teal-600 border border-teal-100/30 shadow-3xs">
                    <Plus className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                </div>
              </div>

              <div className="mt-4 text-left">
                <div className="flex justify-between items-baseline mb-1">
                  <span className="text-xs text-slate-700 font-bold">
                    {selectedLanguage === 'ES' ? 'Monto' : 'Amount'}
                  </span>
                  <span className="text-[15px] font-black text-slate-800">
                    ${val.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                  </span>
                </div>

                {/* Proportional custom bar indicator from Flutter */}
                <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${val > 0 ? progressPercentage : 0}%` }}
                    transition={{ duration: 0.6 }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>

    {/* Subtabs Balance: Movimientos / Recurrentes */}
    <div className="bg-slate-100 p-1 rounded-2xl flex items-center justify-between border border-slate-200 shrink-0 mx-4 mb-3">
      <button
        onClick={() => {
          handleTap();
          setActiveBalanceSubTab('movimientos');
        }}
        className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1 cursor-pointer ${
          activeBalanceSubTab === 'movimientos'
            ? 'bg-white text-[#00897B] shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        💸 {selectedLanguage === 'ES' ? 'Movimientos' : 'Transactions'}
      </button>
      <button
        onClick={() => {
          handleTap();
          setActiveBalanceSubTab('recurrentes');
        }}
        className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1 cursor-pointer ${
          activeBalanceSubTab === 'recurrentes'
            ? 'bg-white text-[#00897B] shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        🔄 {selectedLanguage === 'ES' ? 'Recurrentes' : 'Recurring'}
      </button>
      <button
        onClick={() => {
          handleTap();
          setActiveBalanceSubTab('cuotas');
        }}
        className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1 cursor-pointer ${
          activeBalanceSubTab === 'cuotas'
            ? 'bg-white text-[#00897B] shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        💳 {selectedLanguage === 'ES' ? 'Cuotas' : 'Installments'}
      </button>
    </div>

    {/* Contenido segun subtab activo */}
    {activeBalanceSubTab === 'recurrentes' ? (
      <GastosRecurrentes
        gastosRecurrentes={gastosRecurrentes.filter(
          g => g.paisMoneda === (effectiveCountry === 'CL' ? 'CLP' : 'COP')
        )}
        onSave={saveGastosRecurrentes}
        todosLosGastos={gastosRecurrentes}
        transacciones={transacciones}
        selectedLanguage={selectedLanguage}
        effectiveCountry={effectiveCountry}
      />
    ) : activeBalanceSubTab === 'cuotas' ? (() => {
      // Calcular limites del periodo activo (mismo patron que filterTransactions)
      const nowCuotas = new Date();
      const startOfMonthCuotas = new Date(nowCuotas.getFullYear(), nowCuotas.getMonth(), 1).getTime();
      const endOfMonthCuotas = new Date(nowCuotas.getFullYear(), nowCuotas.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
      const startOfYearCuotas = new Date(nowCuotas.getFullYear(), 0, 1).getTime();
      const endOfYearCuotas = new Date(nowCuotas.getFullYear(), 11, 31, 23, 59, 59, 999).getTime();
      const startOfWeekCuotas = new Date(nowCuotas.getFullYear(), nowCuotas.getMonth(), nowCuotas.getDate()).getTime() - (nowCuotas.getDay() || 7 - 1) * 24 * 3600 * 1000;
      const endOfWeekCuotas = startOfWeekCuotas + 7 * 24 * 3600 * 1000 - 1;

      const caeDentroDePeriodo = (fecha: string): boolean => {
        const t2 = new Date(fecha + 'T12:00:00').getTime();
        switch (filtroSeleccionado) {
          case 'Día': {
            const startOfDayCuotas = new Date(nowCuotas.getFullYear(), nowCuotas.getMonth(), nowCuotas.getDate()).getTime();
            const endOfDayCuotas = startOfDayCuotas + 24 * 3600 * 1000 - 1;
            return t2 >= startOfDayCuotas && t2 <= endOfDayCuotas;
          }
          case 'Semana': return t2 >= startOfWeekCuotas && t2 <= endOfWeekCuotas;
          case 'Mes': return t2 >= startOfMonthCuotas && t2 <= endOfMonthCuotas;
          case 'Año': return t2 >= startOfYearCuotas && t2 <= endOfYearCuotas;
          case 'Personalizado': {
            if (!rangoInicio || !rangoFin) return true;
            const ini = formatSafeDateString(rangoInicio).getTime();
            const fin = formatSafeDateString(rangoFin).getTime() + (24 * 3600 * 1000 - 1);
            return t2 >= ini && t2 <= fin;
          }
          case 'Histórico':
          default: return true;
        }
      };

      const monedaActiva = effectiveCountry === 'CL' ? 'CLP' : 'COP';
      const txConCuotas = transacciones.filter(t => {
        if (!(t.cuotasTotal && t.cuotasTotal > 1)) return false;
        if (!(!t.paisMoneda || t.paisMoneda === monedaActiva)) return false;
        if (!(t.idCuotaPrincipal || (t.cuotaActual !== undefined && t.cuotaActual !== null))) return false;

        if (!t.idCuotaPrincipal && t.cuotasTotal && t.cuotasTotal > 1) {
          // Calcular si alguna cuota de esta compra cae dentro del periodo activo
          // Generar todas las fechas de cuotas y verificar si alguna cae en el rango
          const fechaBase = new Date(t.fecha + 'T12:00:00');
          for (let i = 0; i < t.cuotasTotal; i++) {
            const fechaCuota = new Date(fechaBase);
            fechaCuota.setMonth(fechaBase.getMonth() + i);
            const fechaStr = formatLocalYYYYMMDD(fechaCuota);
            if (caeDentroDePeriodo(fechaStr)) return true;
          }
          return false;
        }

        // Para nuevas (idCuotaPrincipal): incluir siempre; el grupo se filtra despues
        return true;
      });

      // Agrupar por idCuotaPrincipal si existe, o por clave sintetica (legacy)
      const grupos: Record<string, typeof txConCuotas> = {};
      txConCuotas.forEach(t => {
        let key: string;
        if (t.idCuotaPrincipal) {
          key = t.idCuotaPrincipal;
        } else {
          // Clave robusta para legacy: usa monto base + cuotasTotal + mes de la compra
          // El monto base es el mismo para todas las cuotas del mismo producto
          const montoBase = t.montoTotalCompra || (t.monto * (t.cuotasTotal || 1));
          const mesCompra = t.fecha.substring(0, 7); // YYYY-MM
          key = `legacy-${Math.round(montoBase)}-${t.cuotasTotal}-${mesCompra}`;
        }
        if (!grupos[key]) grupos[key] = [];
        grupos[key].push(t);
      });

      // Ordenar cada grupo por cuotaActual
      Object.values(grupos).forEach(g =>
        g.sort((a, b) => (a.cuotaActual ?? 0) - (b.cuotaActual ?? 0))
      );

      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);

      const gruposList = Object.entries(grupos).sort(([, a], [, b]) => {
        // Activas primero, luego completadas
        const aCompleta = a.every(t => new Date(t.fecha) <= hoy);
        const bCompleta = b.every(t => new Date(t.fecha) <= hoy);
        return Number(aCompleta) - Number(bCompleta);
      });

      if (gruposList.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <div className="text-4xl mb-3 text-slate-300">■</div>
            <p className="text-sm font-bold text-slate-500">
              {selectedLanguage === 'ES' ? 'No tienes compras en cuotas' : 'No installment purchases'}
            </p>
          </div>
        );
      }

      // Calcular totales sobre todos los grupos visibles
      let sumaTotal = 0;
      let sumaPagado = 0;
      let sumaPendiente = 0;
      let sumaMes = 0; // <- agregar esta linea
      gruposList.forEach(([, cuotas]) => {
        const primera = cuotas[0];
        const totalCuotas = cuotas.length;
        const valorCuota = (primera as any).montoTotalCompra
          ? primera.monto
          : Math.round(primera.monto / (primera.cuotasTotal || 1));
        const montoTotalCompra = (primera as any).montoTotalCompra || primera.monto;
        const pagadasGrupo = cuotas.filter(t => {
          if (!t.idCuotaPrincipal && t.cuotaActual && t.cuotaActual > 1) {
            const fb = new Date(t.fecha + 'T12:00:00');
            fb.setMonth(fb.getMonth() + (t.cuotaActual - 1));
            return fb <= hoy;
          }
          return new Date(t.fecha + 'T12:00:00') <= hoy;
        }).length;
        sumaTotal += montoTotalCompra;
        sumaPagado += valorCuota * pagadasGrupo;
        sumaPendiente += valorCuota * (totalCuotas - pagadasGrupo);

        // Calcular la cuota que corresponde al mes actual para este grupo
        const mesActual = nowCuotas.getMonth();
        const anioActual = nowCuotas.getFullYear();
        // Para nuevas: buscar la tx cuya fecha cae en el mes actual
        // Para legacy: calcular que cuota cae en el mes actual
        const primeraDelGrupo = cuotas[0];
        const esNuevoGrupo = !!primeraDelGrupo.idCuotaPrincipal;
        if (esNuevoGrupo) {
          const txEsteMes = cuotas.find(t => {
            const f = new Date(t.fecha + 'T12:00:00');
            return f.getMonth() === mesActual && f.getFullYear() === anioActual;
          });
          if (txEsteMes) sumaMes += txEsteMes.monto;
        } else {
          // Legacy: calcular fecha de la cuota del mes actual
          const fechaBase = new Date(primeraDelGrupo.fecha + 'T12:00:00');
          const diffMeses = (anioActual - fechaBase.getFullYear()) * 12 +
            (mesActual - fechaBase.getMonth());
          const cuotaEsteMes = diffMeses + 1;
          if (cuotaEsteMes >= 1 && cuotaEsteMes <= totalCuotas) {
            sumaMes += valorCuota;
          }
        }
      });

      return (
        <div className="flex flex-col gap-3 px-4 pb-6">
          {/* Resumen superior */}
          <div className="grid grid-cols-2 gap-2 mb-1">
            <div className="bg-slate-50 rounded-2xl p-3 text-center shadow-sm border border-slate-200">
              <p className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
                {selectedLanguage === 'ES' ? 'Total compras' : 'Total purchases'}
              </p>
              <p className="text-[12px] font-black text-slate-800 leading-tight">
                {sumaTotal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="bg-violet-50 rounded-2xl p-3 text-center shadow-sm border border-violet-200">
              <p className="text-[11px] font-black text-violet-700 uppercase tracking-wider mb-1">
                {selectedLanguage === 'ES' ? 'Cuota este mes' : 'This month'}
              </p>
              <p className="text-[12px] font-black text-violet-700 leading-tight">
                {sumaMes.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="bg-emerald-50 rounded-2xl p-3 text-center shadow-sm border border-emerald-200">
              <p className="text-[11px] font-black text-emerald-700 uppercase tracking-wider mb-1">
                {selectedLanguage === 'ES' ? 'Pagado' : 'Paid'}
              </p>
              <p className="text-[12px] font-black text-emerald-700 leading-tight">
                {sumaPagado.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
              </p>
            </div>
            <div className="bg-rose-50 rounded-2xl p-3 text-center shadow-sm border border-rose-200">
              <p className="text-[11px] font-black text-rose-600 uppercase tracking-wider mb-1">
                {selectedLanguage === 'ES' ? 'Pendiente' : 'Pending'}
              </p>
              <p className="text-[12px] font-black text-rose-600 leading-tight">
                {sumaPendiente.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
              </p>
            </div>
          </div>
          {gruposList.map(([idPrincipal, cuotas]) => {
            const primera = cuotas[0];
            // Para nuevas (idCuotaPrincipal): usar cuotasTotal del campo, no cuotas.length
            // porque solo existe en Firestore la cuota del mes actual, no las futuras
            const esNueva = !!primera.idCuotaPrincipal;
            const total = esNueva
              ? (primera.cuotasTotal || cuotas.length)
              : cuotas.length;
            const valorCuota = primera.monto; // para nuevas, monto ya es el valor por cuota

            // Cuotas pagadas: para nuevas, contar cuantas existen en Firestore con fecha <= hoy
            const pagadas = esNueva
              ? cuotas.filter(t => new Date(t.fecha + 'T12:00:00') <= hoy).length
              : cuotas.filter(t => {
                  if (!t.idCuotaPrincipal && t.cuotaActual && t.cuotaActual > 1) {
                    const fb = new Date(t.fecha + 'T12:00:00');
                    fb.setMonth(fb.getMonth() + (t.cuotaActual - 1));
                    return fb <= hoy;
                  }
                  return new Date(t.fecha + 'T12:00:00') <= hoy;
                }).length;

            // Cuota actual para mostrar en el badge
            const cuotaActualNum = esNueva
              ? (pagadas + 1 <= total ? pagadas + 1 : total)
              : (pagadas + 1);

            const montoTotal = esNueva
              ? (primera.montoTotalCompra || valorCuota * total)
              : (primera.montoTotalCompra || (primera.montoOriginal ? primera.montoOriginal * total : primera.monto * total));
            const montoPagado = valorCuota * pagadas;
            const montoPendiente = montoTotal - montoPagado;
            const completada = pagadas >= total;

            return (
              <div key={idPrincipal}>
                {/* TARJETA COMPACTA */}
                <motion.div
                  onClick={() => { handleTap(); setCuotaDetailTx(cuotaDetailTx === idPrincipal ? null : idPrincipal); }}
                  className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100 cursor-pointer hover:bg-slate-50 transition"
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1 min-w-0 pr-3 text-left">
                      <p className="text-sm font-extrabold text-slate-900 truncate">
                        {primera.descripcion || primera.categoria}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {primera.formaPago} · {primera.fecha}
                      </p>
                      <span className={`inline-block mt-1.5 px-2 py-0.5 rounded-full text-[11px] font-black ${
                        completada ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'
                      }`}>
                        {completada
                          ? (selectedLanguage === 'ES' ? `Pagada ${total}/${total}` : `Paid ${total}/${total}`)
                          : `■ ${selectedLanguage === 'ES' ? `Cuota ${cuotaActualNum}/${total}` : `Installment ${cuotaActualNum}/${total}`}`
                        }
                      </span>
                    </div>
                    <div className="flex items-start gap-1.5 shrink-0">
                      <div className="text-right">
                        <p className="text-sm font-black text-rose-500">
                          -${primera.monto.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Total {montoTotal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                        </p>
                      </div>
                      <button
                        aria-label={selectedLanguage === 'ES' ? 'Editar movimiento' : 'Edit transaction'}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTap();
                          setEditingTransaction(primera);
                        }}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer mt-0.5 shrink-0"
                        title={selectedLanguage === 'ES' ? 'Editar movimiento' : 'Edit transaction'}
                      >
                        <MoreHorizontal className="w-5 h-5 text-slate-500" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTap();
                          const mesActual = nowCuotas.getMonth();
                          const anioActual = nowCuotas.getFullYear();
                          const txEsteMes = cuotas.find(t => {
                            const f = new Date(t.fecha + 'T12:00:00');
                            return f.getMonth() === mesActual && f.getFullYear() === anioActual;
                          });
                          const targetTx = txEsteMes || primera;
                          handleBorrarTransaccion(targetTx.id, targetTx.monto, targetTx.tipo);
                        }}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 rounded-lg hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer mt-0.5 shrink-0 text-slate-500"
                        title={selectedLanguage === 'ES' ? 'Eliminar movimiento' : 'Delete transaction'}
                      >
                        <Trash className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                  {/* Barra de progreso compacta */}
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${completada ? 'bg-emerald-400' : 'bg-indigo-500'}`}
                      style={{ width: `${(pagadas / total) * 100}%` }}
                    />
                  </div>
                  <div className="flex justify-between mt-1">
                    <p className="text-[9px] font-bold text-slate-500">
                      {pagadas} {selectedLanguage === 'ES' ? 'pagadas' : 'paid'}
                    </p>
                    <p className="text-[9px] font-bold text-slate-500">
                      {total - pagadas} {selectedLanguage === 'ES' ? 'pendientes' : 'pending'}
                    </p>
                  </div>
                </motion.div>
                {/* MODAL DETALLE — se abre debajo de la tarjeta */}
                <AnimatePresence>
                  {cuotaDetailTx === idPrincipal && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="bg-white rounded-2xl mt-1 p-4 shadow-md border border-indigo-100"
                    >
                      {/* Resumen financiero */}
                      <div className="grid grid-cols-3 gap-2 mb-4">
                        <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                          <p className="text-[11px] font-black text-slate-500 uppercase tracking-wide mb-1">
                            {selectedLanguage === 'ES' ? 'Cuota' : 'Installment'}
                          </p>
                          <p className="text-xs font-black text-rose-500">
                            -{primera.monto.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                          </p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                          <p className="text-[11px] font-black text-slate-500 uppercase tracking-wide mb-1">
                            {selectedLanguage === 'ES' ? 'Total' : 'Total'}
                          </p>
                          <p className="text-xs font-black text-slate-600">
                            {montoTotal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                          </p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 text-center">
                          <p className="text-[11px] font-black text-slate-500 uppercase tracking-wide mb-1">
                            {selectedLanguage === 'ES' ? 'Por pagar' : 'Remaining'}
                          </p>
                          <p className="text-xs font-black text-indigo-600">
                            {montoPendiente.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                          </p>
                        </div>
                      </div>
                      {/* Lista de cuotas */}
                      <div className="flex flex-col gap-1.5">
                        {Array.from({ length: total }, (_, idx) => {
                          // Para nuevas: generar fecha virtual a partir de la primera cuota
                          // Para legacy: usar la tx real del array
                          let fechaTx: Date;
                          if (esNueva) {
                            const txReal = cuotas.find(t => (t.cuotaActual ?? 1) === idx + 1);
                            if (txReal) {
                              fechaTx = new Date(txReal.fecha + 'T12:00:00');
                            } else {
                              // Generar fecha virtual
                              const base = new Date(primera.fecha + 'T12:00:00');
                              base.setMonth(base.getMonth() + idx);
                              fechaTx = base;
                            }
                          } else {
                            fechaTx = new Date((cuotas[idx]?.fecha || primera.fecha) + 'T12:00:00');
                          }
                          const esPagada = fechaTx <= hoy && idx < pagadas;
                          const esEsteMes = fechaTx.getFullYear() === hoy.getFullYear() &&
                            fechaTx.getMonth() === hoy.getMonth();
                          const fechaStr = formatLocalYYYYMMDD(fechaTx);
                          const montoVal = esNueva ? valorCuota : (cuotas[idx]?.monto || primera.monto);
                          return (
                            <div
                              key={`cuota-${idPrincipal}-${idx}`}
                              className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                                esEsteMes ? 'bg-violet-50' : esPagada ? 'bg-indigo-50/70' : 'bg-slate-50'
                              }`}
                            >
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black ${
                                esEsteMes ? 'bg-violet-600 text-white ring-2 ring-violet-300'
                                  : esPagada ? 'bg-indigo-500 text-white'
                                  : 'bg-slate-200 text-slate-500'
                              }`}>
                                {idx + 1}
                              </div>
                              <div className="flex-1 min-w-0 text-left">
                                <p className="text-[11px] font-bold text-slate-600">{fechaStr}</p>
                                <p className={`text-[9px] font-black ${
                                  esEsteMes ? 'text-violet-600'
                                    : esPagada ? 'text-indigo-500'
                                    : 'text-slate-500'
                                }`}>
                                  {esEsteMes
                                    ? (selectedLanguage === 'ES' ? 'Este mes' : 'This month')
                                    : esPagada
                                    ? (selectedLanguage === 'ES' ? 'Pagada' : 'Paid')
                                    : (selectedLanguage === 'ES' ? 'Pendiente' : 'Pending')
                                  }
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <p className={`text-xs font-black ${
                                  esEsteMes ? 'text-violet-600'
                                    : esPagada ? 'text-indigo-500'
                                    : 'text-slate-300'
                                }`}>
                                  -{montoVal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                                </p>
                                {(() => {
                                  const txReal = esNueva ? cuotas.find(t => (t.cuotaActual ?? 1) === idx + 1) : primera;
                                  if (txReal) {
                                    return (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleTap();
                                          handleBorrarTransaccion(txReal.id, txReal.monto, txReal.tipo);
                                        }}
                                        className="p-1 rounded-md text-slate-500 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                                        title={selectedLanguage === 'ES' ? 'Eliminar esta cuota' : 'Delete this installment'}
                                      >
                                        <Trash className="w-3.5 h-3.5" />
                                      </button>
                                    );
                                  }
                                  return null;
                                })()}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      );
    })() : (
      <>
        {/* --- RECENT TRANSACTIONS LOG (Highly polished list, swipeable deletion) --- */}
        <div className="space-y-3 pt-2">
      <div className="flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <h3 className="text-xs font-black text-slate-800 tracking-wider block uppercase">{selectedLanguage === 'ES' ? 'Historial de Movimientos' : 'Transaction history'}</h3>
          {/* Solo si el país activo tiene movimientos (QA M9: se veía con el país vacío) */}
          {transaccionesPais.length > 0 && (
            <button 
              id="btn-clear-all"
              onClick={handleClearAll}
              className="text-[11px] font-extrabold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-rose-100"
            >
              {selectedLanguage === 'ES' ? 'Limpiar datos' : 'Clear data'}
            </button>
          )}
        </div>

        {/* --- ORDENAR POR (Sorting iOS Control) --- */}
        <div className="flex bg-gray-100 p-1 rounded-xl relative w-full mb-2">
          <button
            type="button"
            onClick={() => { handleTap(); setOrdenSeleccionado('MasReciente'); }}
            className="relative flex-1 text-center py-1.5 text-[11px] font-bold rounded-lg focus:outline-none transition-colors z-10 px-2 cursor-pointer"
            style={{ color: ordenSeleccionado === 'MasReciente' ? '#ffffff' : '#4B5563' }}
          >
            {ordenSeleccionado === 'MasReciente' && (
              <motion.div
                layoutId="activeSortBg"
                className="absolute inset-0 bg-[#312E81] rounded-lg -z-10 shadow-sm"
                transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              />
            )}
            {selectedLanguage === 'ES' ? 'Más recientes' : 'Newest First'}
          </button>
          <button
            type="button"
            onClick={() => { handleTap(); setOrdenSeleccionado('MayorGasto'); }}
            className="relative flex-1 text-center py-1.5 text-[11px] font-bold rounded-lg focus:outline-none transition-colors z-10 px-2 cursor-pointer"
            style={{ color: ordenSeleccionado === 'MayorGasto' ? '#ffffff' : '#4B5563' }}
          >
            {ordenSeleccionado === 'MayorGasto' && (
              <motion.div
                layoutId="activeSortBg"
                className="absolute inset-0 bg-[#312E81] rounded-lg -z-10 shadow-sm"
                transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              />
            )}
            {selectedLanguage === 'ES' ? 'Mayor a menor' : 'Highest Amount'}
          </button>

        </div>
      </div>

      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="text"
          value={busquedaGasto}
          onChange={(e) => setBusquedaGasto(e.target.value)}
          placeholder={selectedLanguage === 'ES' ? 'Buscar por nombre o monto...' : 'Search by name or amount...'}
          className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        {busquedaGasto && (
          <button
            aria-label={selectedLanguage === 'ES' ? 'Borrar búsqueda' : 'Clear search'}
            onClick={() => setBusquedaGasto('')}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div id="lista-transacciones" className="space-y-2.5">
        {transaccionesFiltradasLista.length === 0 && transaccionesPais.length === 0 ? (
          /* Sin movimientos: los botones para importar o agregar ya están arriba (UX PR #49, ronda 3) */
          <p id="historial-vacio-sin-movimientos" className="text-center text-[11px] text-slate-500 py-4">
            {selectedLanguage === 'ES' ? 'Cuando registres o importes movimientos, aparecerán aquí.' : 'When you log or import transactions, they will appear here.'}
          </p>
        ) : transaccionesFiltradasLista.length === 0 ? (
          <div className="bg-white border rounded-2xl p-6 text-center border-dashed border-slate-200">
            <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-3 text-3xl">
              📸
            </div>
            <p className="text-sm font-black text-slate-800 mb-1">
              {selectedLanguage === 'ES' ? 'Importa tus gastos' : 'Import your expenses'}
            </p>
            <p className="text-[10.5px] text-slate-500 leading-relaxed mb-4">
              {selectedLanguage === 'ES'
                ? 'Toma una foto del extracto de tu banco y la IA registra todo en segundos. También puedes agregar un gasto manual.'
                : 'Take a photo of your bank statement and AI registers everything in seconds. You can also add manually.'}
            </p>
            <button
              onClick={() => { handleTap(); setInitialTransactionForModal(null); setPopupInitialChoice('choice'); setIsAddingOpen(true); }}
              className="w-full bg-[#008B81] text-white py-2.5 rounded-xl font-black text-xs mb-2 cursor-pointer"
            >
              {selectedLanguage === 'ES' ? '📸 Importar extracto' : '📸 Import statement'}
            </button>
            <button
              onClick={() => { handleTap(); setInitialTransactionForModal(null); setPopupInitialChoice('form'); setIsAddingOpen(true); }}
              className="w-full border border-[#008B81] text-[#008B81] py-2.5 rounded-xl font-black text-xs cursor-pointer"
            >
              {selectedLanguage === 'ES' ? '+ Agregar manual' : '+ Add manually'}
            </button>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {(() => {
              // Crear mapa de categorias una sola vez O(n) en vez de O(n2) (FIX 6)
              const catMap = new Map<string, any>([
                ...CATEGORIAS_PREDEFINIDAS.map(c => [c.nombre, c] as [string, any]),
                ...categorias.map(c => [c.nombre, c] as [string, any])
              ]);
              return transaccionesFiltradasLista.map((t) => {
                const isExpense = t.tipo === 'Gasto';
                const cat = isExpense ? catMap.get(t.categoria || '') : null;
                const itemColor = isExpense ? (cat?.color || '#312E81') : '#10B981';

                return (
                  <div
                    key={t.id}
                    className="bg-white rounded-xl p-3.5 shadow-sm border border-gray-50 flex flex-col group hover:bg-slate-50 transition-colors"
                  >
                  <div className="flex justify-between items-start w-full">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {/* Transaction Icon Indicator */}
                      <div 
                        className="w-10 h-10 rounded-xl flex items-center justify-center animate-pulse"
                        style={{ backgroundColor: `${itemColor}12` }}
                      >
                        {isExpense ? (
                          renderCategoriaIcon(cat?.icon || 'MoreHorizontal', itemColor, "w-5.5 h-5.5")
                        ) : (
                          <TrendingUp className="w-5 h-5 text-emerald-600" />
                        )}
                      </div>

                      {/* Title & category / date */}
                      <div>
                        <div className="text-xs font-black text-slate-800 flex items-center flex-wrap gap-1">
                          <span>{t.descripcion}</span>
                          {t.esRecurrente && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-teal-50 text-teal-600 border border-teal-200 ml-1">
                              🔄 Recurrente
                            </span>
                          )}
                        </div>
                        <span className="text-[9.5px] text-slate-800 flex flex-wrap items-center gap-1.5 mt-1 font-extrabold">
                          {isExpense ? (
                            <>
                              <span 
                                className="px-1.5 py-0.5 rounded-md text-[11px] font-black text-white uppercase tracking-wider" 
                                style={{ backgroundColor: itemColor }}
                              >
                                {translateCategory(t.categoria || 'Otros')}
                              </span>
                              {t.formaPago && (
                                <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black bg-slate-100 text-slate-800 border border-slate-200 uppercase tracking-tight">
                                  {/^efectivo/i.test(t.formaPago) ? '💵' : '💳'} {traducirFormaPago(t.formaPago, selectedLanguage)}
                                </span>
                              )}
                              {t.cuotasTotal && t.cuotaActual && (
                                <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-tight">
                                  ■ {selectedLanguage === 'ES' 
                                    ? `Cuota ${t.cuotaActual}/${t.cuotasTotal}`
                                    : `Installment ${t.cuotaActual}/${t.cuotasTotal}`}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black text-white uppercase tracking-wider bg-emerald-600">
                                {selectedLanguage === 'ES' ? 'INGRESO' : 'INCOME'}
                              </span>
                              {t.formaPago && (
                                <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black bg-emerald-50 text-emerald-950 border border-emerald-200 uppercase tracking-tight">
                                  💰 {traducirFormaPago(t.formaPago, selectedLanguage)}
                                </span>
                              )}
                            </>
                          )}
                          <span className="text-slate-600 font-bold">
                            • {fechaCorta(t.fecha, selectedLanguage)}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Right amount and delete operations */}
                    <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
                      <span className={`text-sm font-black max-w-[100px] truncate ${isExpense ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {isExpense ? '-' : '+'}${t.monto.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                      </span>

                      {/* Edit Transaction Trigger */}
                      <button
                        aria-label={selectedLanguage === 'ES' ? 'Editar movimiento' : 'Edit transaction'}
                        id={`btn-editar-${t.id}`}
                        onClick={() => { handleTap(); setEditingTransaction(t); }}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 px-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all cursor-pointer border border-transparent hover:border-indigo-100"
                        title={selectedLanguage === 'ES' ? 'Editar movimiento' : 'Edit transaction'}
                      >
                        <MoreHorizontal className="w-5 h-5 text-slate-700 font-extrabold" />
                      </button>

                      {/* Delete Trigger */}
                      <button
                        id={`btn-borrar-${t.id}`}
                        onClick={() => handleBorrarTransaccion(t.id, t.monto, t.tipo)}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1 px-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                        title={selectedLanguage === 'ES' ? 'Eliminar movimiento' : 'Delete transaction'}
                      >
                        <Trash className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Cuotas: vista compacta + expandida al tocar */}
                  {t.cuotasTotal && t.cuotasTotal > 1 && (() => {
                    const cuotaActual = t.cuotaActual ?? 1;
                    const montoTotal = (t as any).montoTotalCompra || t.monto;
                    const valorCuota = (t as any).montoTotalCompra
                      ? t.monto
                      : Math.round(t.monto / t.cuotasTotal!);
                    const montoPendiente = Math.round(valorCuota * (t.cuotasTotal! - cuotaActual));
                    const estaExpandida = expandedMovCuota === t.id;
                    const hoy = new Date(); hoy.setHours(0,0,0,0);
                    // Generar fechas de cada cuota a partir de la fecha de la tx
                    const fechaBase = new Date(t.fecha + 'T12:00:00');
                    const cuotas = Array.from({ length: t.cuotasTotal! }, (_, i) => {
                      const f = new Date(fechaBase);
                      f.setMonth(f.getMonth() + i);
                      return f;
                    });

                    return (
                      <div className="mt-2 pt-2 border-t border-slate-100 w-full animate-fade-in">
                        {/* VISTA COMPACTA — badge + monto cuota + barra */}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleTap(); setExpandedMovCuota(estaExpandida ? null : t.id); }}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-50 text-indigo-600">
                              ■ {selectedLanguage === 'ES' ? `Cuota ${cuotaActual}/${t.cuotasTotal}` : `Installment ${cuotaActual}/${t.cuotasTotal}`}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-black text-rose-500">
                                -{valorCuota.toLocaleString('es-CO')}
                              </span>
                              <span className="text-[9px] text-slate-500 font-bold">
                                {estaExpandida ? '▲' : '▼'}
                              </span>
                            </div>
                          </div>
                          <div className="text-[9px] text-slate-500 font-bold mb-1.5 text-right">
                            {selectedLanguage === 'ES' ? 'Total' : 'Total'} {montoTotal.toLocaleString('es-CO')}
                          </div>
                          <div className="relative h-1.5 bg-slate-100 rounded-full">
                            <div
                              className="absolute left-0 top-0 h-1.5 bg-indigo-500 rounded-full transition-all"
                              style={{ width: `${(cuotaActual / t.cuotasTotal!) * 100}%` }}
                            />
                          </div>
                        </button>

                        {/* VISTA EXPANDIDA — al tocar */}
                        {estaExpandida && (
                          <div className="mt-3">
                            {/* 3 cajas resumen */}
                            <div className="grid grid-cols-3 gap-1.5 mb-3">
                              <div className="bg-slate-50 rounded-xl p-2 text-center">
                                <p className="text-[7px] font-black text-slate-500 uppercase tracking-wide mb-0.5">
                                  {selectedLanguage === 'ES' ? 'Cuota' : 'Installment'}
                                </p>
                                <p className="text-[11px] font-black text-rose-500">
                                  -{valorCuota.toLocaleString('es-CO')}
                                </p>
                              </div>
                              <div className="bg-slate-50 rounded-xl p-2 text-center">
                                <p className="text-[7px] font-black text-slate-500 uppercase tracking-wide mb-0.5">
                                  {selectedLanguage === 'ES' ? 'Total' : 'Total'}
                                </p>
                                <p className="text-[11px] font-black text-slate-600">
                                  {montoTotal.toLocaleString('es-CO')}
                                </p>
                              </div>
                              <div className="bg-slate-50 rounded-xl p-2 text-center">
                                <p className="text-[7px] font-black text-slate-500 uppercase tracking-wide mb-0.5">
                                  {selectedLanguage === 'ES' ? 'Por pagar' : 'Remaining'}
                                </p>
                                <p className="text-[11px] font-black text-indigo-600">
                                  {montoPendiente.toLocaleString('es-CO')}
                                </p>
                              </div>
                            </div>

                            {/* Barra progreso con pagadas/pendientes */}
                            <div className="relative h-1.5 bg-slate-100 rounded-full mb-1">
                              <div
                                className="absolute left-0 top-0 h-1.5 bg-indigo-500 rounded-full transition-all"
                                style={{ width: `${(cuotaActual / t.cuotasTotal!) * 100}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[11px] font-bold text-slate-500 mb-3">
                              <span>{cuotaActual} {selectedLanguage === 'ES' ? 'pagadas' : 'paid'}</span>
                              <span>{t.cuotasTotal! - cuotaActual} {selectedLanguage === 'ES' ? 'pendientes' : 'pending'}</span>
                            </div>

                            {/* Lista de cuotas */}
                            <div className="flex flex-col gap-1.5">
                              {cuotas.map((fecha, idx) => {
                                const numCuota = idx + 1;
                                const esPagada = numCuota < cuotaActual;
                                const esEsteMes = numCuota === cuotaActual;
                                const esPendiente = numCuota > cuotaActual;
                                const fechaStr = fecha.toLocaleDateString(
                                  selectedLanguage === 'ES' ? 'es-CO' : 'en-US',
                                  { day: 'numeric', month: 'short', year: 'numeric' }
                                );
                                return (
                                  <div
                                    key={idx}
                                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 ${
                                      esEsteMes ? 'bg-violet-50' : esPagada ? 'bg-indigo-50' : 'bg-slate-50'
                                    }`}
                                  >
                                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black ${
                                      esEsteMes ? 'bg-violet-600 text-white ring-2 ring-violet-200'
                                        : esPagada ? 'bg-indigo-500 text-white'
                                        : 'bg-slate-200 text-slate-500'
                                    }`}>
                                      {numCuota}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-[9px] font-bold text-slate-600">{fechaStr}</p>
                                      <p className={`text-[11px] font-black ${
                                        esEsteMes ? 'text-violet-600'
                                          : esPagada ? 'text-indigo-500'
                                          : 'text-slate-500'
                                      }`}>
                                        {esEsteMes
                                          ? (selectedLanguage === 'ES' ? '★ Este mes' : '★ This month')
                                          : esPagada
                                            ? (selectedLanguage === 'ES' ? 'Pagada' : 'Paid')
                                            : (selectedLanguage === 'ES' ? 'Pendiente' : 'Pending')
                                        }
                                      </p>
                                    </div>
                                    <p className={`text-[11px] font-black shrink-0 ${
                                      esEsteMes ? 'text-violet-600'
                                        : esPagada ? 'text-indigo-500'
                                        : 'text-slate-300'
                                    }`}>
                                      -{valorCuota.toLocaleString('es-CO')}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            });
          })()}
        </AnimatePresence>
        )}
      </div>
    </div>

        {/* Minimal info brand footer */}
        <div className="text-center pt-2 text-[11px] text-gray-500 space-y-1">
          <p>© FinDream</p>
          <p className="flex items-center justify-center gap-1">
            {selectedLanguage === 'ES' ? 'Análisis con IA de' : 'AI analysis by'} <span className="font-semibold text-[#00897B]">Google Gemini</span>
          </p>
        </div>
      </>
    )}
  </div>
  );
}
