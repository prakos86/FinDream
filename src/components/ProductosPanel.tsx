import { mensajeCupoDiario } from '../cupoDiarioIA';
import React from 'react';
import { Check, CreditCard, Loader2, Mic, MoreHorizontal, Plus, Sparkles, Trash2, X, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { formatearNumero } from '../formatoMoneda';
import type { Transaccion, UserProfile, ProductoFinanciero } from '../types';

interface ProductosPanelProps {
  activeBanks: string[];
  activeFranchises: string[];
  activeProductSubTab: 'actuales' | 'recomendaciones';
  activeProducts: string[];
  customProductError: string | null;
  customProductQuery: string;
  customProductRecommendations: any[];
  editingProducto: any | null;
  effectiveCountry: 'CO' | 'CL';
  getProductUtilizado: (prod: ProductoFinanciero) => number;
  getRecommendedProducts: (...args: any[]) => any[];
  handleCustomProductSearch: (queryText: string) => void | Promise<void>;
  handleLinkRecommendedProduct: (rec: any) => void;
  handleTap: () => void;
  isMuted: boolean;
  isListeningCustomProduct: boolean;
  startCustomProductSpeechRecognition: (...args: any[]) => void;
  isSearchingCustomProducts: boolean;
  matchesFilter: any;
  playTone: (type: 'tap' | 'success' | 'delete' | 'voice', isMuted: boolean) => void;
  portfolioFilter: 'all' | 'debit' | 'credit' | 'credits';
  rates: any;
  recommendationMode: string;
  saveUserProfileData: (updated: UserProfile) => void;
  selectedLanguage: 'ES' | 'EN';
  setActiveProductSubTab: (tab: 'actuales' | 'recomendaciones') => void;
  setCustomProductQuery: (value: string) => void;
  setCustomProductRecommendations: (value: any) => void;
  setEditingProducto: (value: any | null) => void;
  setRecommendationMode: (mode: any) => void;
  setShowAddProductTab: (show: boolean) => void;
  showAddProductTab: boolean;
  startEditingProducto: (p: any) => void;
  t: (key: any, replaces?: Record<string, string>) => string;
  transacciones: Transaccion[];
  translateFranchise: any;
  translateProduct: any;
  triggerDynamicIsland: (title: string, msg: string, isPositive: boolean) => void;
  userProfile: UserProfile;
}

export default function ProductosPanel({
  activeBanks,
  activeFranchises,
  activeProductSubTab,
  activeProducts,
  customProductError,
  customProductQuery,
  customProductRecommendations,
  editingProducto,
  effectiveCountry,
  getProductUtilizado,
  getRecommendedProducts,
  handleCustomProductSearch,
  handleLinkRecommendedProduct,
  handleTap,
  isMuted,
  isListeningCustomProduct,
  startCustomProductSpeechRecognition,
  isSearchingCustomProducts,
  matchesFilter,
  playTone,
  portfolioFilter,
  rates,
  recommendationMode,
  saveUserProfileData,
  selectedLanguage,
  setActiveProductSubTab,
  setCustomProductQuery,
  setCustomProductRecommendations,
  setEditingProducto,
  setRecommendationMode,
  setShowAddProductTab,
  showAddProductTab,
  startEditingProducto,
  t,
  transacciones,
  translateFranchise,
  translateProduct,
  triggerDynamicIsland,
  userProfile,
}: ProductosPanelProps) {
  const [menuProductoId, setMenuProductoId] = React.useState<string | null>(null);
  return (
      /* --- PRODUCTOS INTEGRATION TAB VIEW --- */
      <div id="productos-tab-content" className="p-5 space-y-5 text-left flex-1 flex flex-col justify-between">
        <div className="space-y-5">
          {/* iOS Segmented Control */}
          <div className="bg-slate-100 p-1 rounded-2xl flex items-center justify-between border border-slate-200">
            <button
              onClick={() => { handleTap(); setActiveProductSubTab('actuales'); }}
              className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition cursor-pointer ${
                activeProductSubTab === 'actuales'
                  ? 'bg-white text-[#00897B] shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              💳 {t('productos_actuales')}
            </button>
            <button
              onClick={() => { handleTap(); setActiveProductSubTab('recomendaciones'); }}
              className={`flex-1 text-center py-2 text-xs font-black rounded-xl transition flex items-center justify-center gap-1 cursor-pointer ${
                activeProductSubTab === 'recomendaciones'
                  ? 'bg-white text-[#00897B] shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> {t('recomendaciones_ai')}
            </button>
          </div>

          {activeProductSubTab === 'actuales' ? (
            /* --- A) PRODUCTOS ACTUALES --- */
            (() => {
              const filteredList = (userProfile.productos || []).filter(p => matchesFilter(p, portfolioFilter));
              const totalCupo = filteredList.reduce((sum, p) => sum + (p.montoTotal || 0), 0);
              const totalConsumido = filteredList.reduce((sum, p) => sum + getProductUtilizado(p), 0);
              const consumidoPct = totalCupo > 0 ? Math.min(100, Math.round((totalConsumido / totalCupo) * 105), 100) : 0; // Wait, let's use standard 100 limit:
              const pctSafe = totalCupo > 0 ? Math.min(100, Math.round((totalConsumido / totalCupo) * 100)) : 0;
              return (
                <div className="space-y-4">
                  {/* --- PROGRESS BAR GAUGE: TOTAL VS CONSUMIDO WITH FILTER SELECTOR --- */}
                  <div className="bg-gradient-to-tr from-[#0F172A] to-[#1E293B] text-white rounded-3xl p-5 shadow-lg space-y-4 border border-slate-800">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                      <div className="space-y-0.5 text-left">
                        <span className="text-[9px] font-black uppercase text-teal-400 tracking-widest block">{selectedLanguage === 'ES' ? 'Resumen de Cupos' : 'Credit limits summary'}</span>
                        <h4 className="text-xs font-black text-slate-100">{selectedLanguage === 'ES' ? 'Consumo General de Portafolio' : 'Overall portfolio usage'}</h4>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] font-black text-teal-400 bg-teal-950/55 border border-teal-800/40 px-2.5 py-0.5 rounded-full select-none">
                          {pctSafe}% {selectedLanguage === 'ES' ? 'Usado' : 'Used'}
                        </span>
                      </div>
                    </div>

                    {/* Progress Gauge */}
                    <div className="space-y-2">
                      <div className="w-full bg-slate-950 h-3 rounded-full overflow-hidden p-[2px] border border-slate-800 shadow-inner">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pctSafe}%` }}
                          className="h-full bg-gradient-to-r from-teal-400 via-emerald-400 to-amber-500 rounded-full"
                          transition={{ duration: 0.8 }}
                        />
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex flex-col text-left">
                          <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">{selectedLanguage === 'ES' ? 'Consumido / Deuda' : 'Used / Debt'}</span>
                          <span className="font-extrabold text-[#F1F5F9]">${totalConsumido.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>
                        </div>
                        <div className="flex flex-col text-right">
                          <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">{selectedLanguage === 'ES' ? 'Cupo / Límite Total' : 'Total limit'}</span>
                          <span className="font-extrabold text-[#F1F5F9]">${totalCupo.toLocaleString('es-CO', { maximumFractionDigits: 0 })}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Explanatory introduction card */}
                  <div className="bg-white rounded-3xl p-4 shadow-[0_4px_16px_rgba(0,0,0,0.01)] border border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-teal-50 text-[#00897B] rounded-xl flex-shrink-0 animate-pulse">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div className="text-left">
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">{t('productos_vigentes')}</h4>
                        <p className="text-[11px] text-slate-500 font-semibold leading-tight">{t('vincular_pagos')}</p>
                      </div>
                    </div>
                    <button
                      aria-label={showAddProductTab ? (selectedLanguage === 'ES' ? 'Cerrar formulario de producto' : 'Close product form') : (selectedLanguage === 'ES' ? 'Agregar producto' : 'Add product')}
                      type="button"
                      onClick={() => { handleTap(); setShowAddProductTab(!showAddProductTab); }}
                      className={`p-2 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-center ${
                        showAddProductTab
                          ? 'bg-rose-50 border-rose-200 text-rose-600'
                          : 'bg-teal-50 border-teal-200 text-teal-700'
                      }`}
                    >
                      {showAddProductTab ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Add Product Form - Darkened colors and high contrast to avoid pale styling */}
                  {showAddProductTab && (
                    <form
                      key={editingProducto ? `edit-${editingProducto.id}` : 'new-prod'}
                      className="bg-white rounded-2xl border border-slate-400 p-4 space-y-4 shadow-sm"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const bankSel = (document.getElementById('prod-tab-bank-select') as HTMLSelectElement)?.value || activeBanks[0];
                        const typeSel = (document.getElementById('prod-tab-type-select') as HTMLSelectElement)?.value || activeProducts[0];
                        const franchiseSel = (document.getElementById('prod-tab-franchise-select') as HTMLSelectElement)?.value || activeFranchises[0];
                        const aliasVal = (document.getElementById('prod-tab-alias-input') as HTMLInputElement)?.value?.trim();
                        const totalVal = parseFloat((document.getElementById('prod-tab-total-input') as HTMLInputElement)?.value) || 0;
                        const usedVal = parseFloat((document.getElementById('prod-tab-used-input') as HTMLInputElement)?.value) || 0;

                        if (editingProducto) {
                          const updatedProd = {
                            ...editingProducto,
                            banco: bankSel,
                            tipo: typeSel,
                            alias: aliasVal || undefined,
                            montoTotal: totalVal > 0 ? totalVal : undefined,
                            montoUtilizado: totalVal > 0 && usedVal >= 0 ? usedVal : undefined,
                            franquicia: (franchiseSel && franchiseSel !== 'Ninguna / No Aplica' && franchiseSel !== 'None / Not Applicable') ? franchiseSel : undefined
                          };
                          const updatedProds = (userProfile.productos || []).map(p => p.id === editingProducto.id ? updatedProd : p);
                          saveUserProfileData({ ...userProfile, productos: updatedProds });
                          setEditingProducto(null);
                          setShowAddProductTab(false);
                          playTone('success', isMuted);
                          triggerDynamicIsland(
                            selectedLanguage === 'ES' ? "Producto Actualizado" : "Product Updated", 
                            `${bankSel}`, 
                            true
                          );
                        } else {
                          const newProd: ProductoFinanciero = {
                            id: `prod-tab-${Date.now()}`,
                            banco: bankSel,
                            tipo: typeSel,
                            alias: aliasVal || undefined,
                            montoTotal: totalVal > 0 ? totalVal : undefined,
                            montoUtilizado: totalVal > 0 && usedVal >= 0 ? usedVal : undefined,
                            franquicia: (franchiseSel && franchiseSel !== 'Ninguna / No Aplica' && franchiseSel !== 'None / Not Applicable') ? franchiseSel : undefined
                          };

                          const updatedProds = [...(userProfile.productos || []), newProd];
                          saveUserProfileData({ ...userProfile, productos: updatedProds });
                          playTone('success', isMuted);
                          triggerDynamicIsland(
                            selectedLanguage === 'ES' ? "Portafolio Agregado" : "Portfolio Added", 
                            `${bankSel} • ${typeSel}`, 
                            true
                          );
                        }

                        // Reset controls
                        const aliasEl = document.getElementById('prod-tab-alias-input') as HTMLInputElement;
                        if (aliasEl) aliasEl.value = '';
                        const totalEl = document.getElementById('prod-tab-total-input') as HTMLInputElement;
                        if (totalEl) totalEl.value = '';
                        const usedEl = document.getElementById('prod-tab-used-input') as HTMLInputElement;
                        if (usedEl) usedEl.value = '';
                        const franchiseEl = document.getElementById('prod-tab-franchise-select') as HTMLSelectElement;
                        if (franchiseEl) franchiseEl.value = activeFranchises[0];
                      }}>
                    <div className="bg-slate-100/90 p-4 rounded-xl border border-slate-400 space-y-3 text-left">
                      <span className="text-[11px] font-black uppercase text-[#004D40] tracking-wider block">
                        {editingProducto 
                          ? (selectedLanguage === 'ES' ? 'Editar Producto' : 'Edit Product')
                          : t('registrar_producto')
                        }
                      </span>
                      
                      <div className="grid grid-cols-2 gap-2">
                        {/* Selector de Bancos */}
                        <div className="col-span-2 sm:col-span-1">
                          <label className="text-[9.5px] font-black text-slate-800 uppercase block mb-0.5">{t('banco_co')}</label>
                          <select
                            id="prod-tab-bank-select"
                            defaultValue={editingProducto?.banco || activeBanks[0]}
                            className="w-full bg-white border border-slate-400 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
                          >
                            {activeBanks.map((b) => (
                              <option key={b} value={b} className="text-slate-950 font-bold">{b}</option>
                            ))}
                          </select>
                        </div>

                        {/* Selector de Tipo de Producto */}
                        <div className="col-span-2 sm:col-span-1">
                          <label className="text-[9.5px] font-black text-slate-800 uppercase block mb-0.5">{t('tipo_producto')}</label>
                          <select
                            id="prod-tab-type-select"
                            defaultValue={editingProducto?.tipo || activeProducts[0]}
                            className="w-full bg-white border border-slate-400 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
                          >
                            {activeProducts.map((p) => (
                              <option key={p} value={p} className="text-slate-950 font-bold">
                                {translateProduct(p, selectedLanguage)}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Selector de Franquicia (Opcional) */}
                        <div className="col-span-2">
                          <label className="text-[9.5px] font-black text-slate-800 uppercase block mb-0.5">
                            {selectedLanguage === 'ES' ? 'Franquicia (Tarjeta) - Opcional' : 'Franchise (Card) - Optional'}
                          </label>
                          <select
                            id="prod-tab-franchise-select"
                            defaultValue={editingProducto?.franquicia || activeFranchises[0]}
                            className="w-full bg-white border border-slate-400 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
                          >
                            {activeFranchises.map((f) => (
                              <option key={f} value={f} className="text-slate-950 font-bold">
                                {translateFranchise(f, selectedLanguage)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Cupo / Monto Total & Consumido input grid */}
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[9.5px] font-black text-slate-800 uppercase block mb-0.5">
                            {selectedLanguage === 'ES' ? `Cupo / Monto Total (${effectiveCountry === 'CL' ? 'CLP' : 'COP'})` : `Total Limit / Amount (${effectiveCountry === 'CL' ? 'CLP' : 'COP'})`}
                          </label>
                          <input
                            type="number"
                            id="prod-tab-total-input"
                            defaultValue={editingProducto?.montoTotal || ''}
                            placeholder={selectedLanguage === 'ES' ? `Ej: ${formatearNumero(10000000)}` : `E.g. ${formatearNumero(10000000)}`}
                            className="w-full bg-white border border-slate-400 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 placeholder:text-slate-500 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
                          />
                        </div>
                        <div>
                          <label className="text-[9.5px] font-black text-slate-800 uppercase block mb-0.5">
                            {selectedLanguage === 'ES' ? `Utilizado / Pagado (${effectiveCountry === 'CL' ? 'CLP' : 'COP'})` : `Used / Paid (${effectiveCountry === 'CL' ? 'CLP' : 'COP'})`}
                          </label>
                          <input
                            type="number"
                            id="prod-tab-used-input"
                            defaultValue={editingProducto?.montoUtilizado !== undefined ? editingProducto.montoUtilizado : ''}
                            placeholder={selectedLanguage === 'ES' ? `Ej: ${formatearNumero(1000000)}` : `E.g. ${formatearNumero(1000000)}`}
                            className="w-full bg-white border border-slate-400 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 placeholder:text-slate-500 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
                          />
                        </div>
                      </div>

                      {/* Alias input */}
                      <div>
                        <label className="text-[9.5px] font-black text-slate-800 uppercase block mb-0.5">{t('alias_opcional')}</label>
                        <input
                          type="text"
                          id="prod-tab-alias-input"
                          defaultValue={editingProducto?.alias || ''}
                          placeholder={selectedLanguage === 'ES' ? 'Ej: Cuenta de Nómina, Tarjeta Principal' : 'i.e. Salary Account, Main Card'}
                          className="w-full bg-white border border-slate-400 rounded-lg py-1.5 px-2 text-[11px] font-black text-slate-950 placeholder:text-slate-500 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 transition"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full py-2 bg-[#00897B] hover:bg-[#00796B] text-white font-black text-xs uppercase tracking-wider rounded-lg shadow-md transition active:scale-98 cursor-pointer text-center mt-1"
                      >
                        {editingProducto 
                          ? (selectedLanguage === 'ES' ? 'Guardar Cambios' : 'Save Changes')
                          : `+ ${t('guardar_producto')}`
                        }
                      </button>
                    </div>
                    </form>
                  )}

                    {/* List of active products - with high contrast darken styles */}
                    <div className="space-y-3 text-left">
                      <span className="text-[11px] font-black uppercase text-slate-800 tracking-wider block">
                        {t('productos_vigentes')} ({filteredList.length})
                      </span>
                      
                      {(!userProfile.productos || userProfile.productos.length === 0) ? (
                        <div className="p-4 text-center bg-slate-50 rounded-2xl text-[11px] text-slate-500 font-medium border border-slate-200">
                          {t('sin_productos')}
                        </div>
                      ) : filteredList.length === 0 ? (
                        <div className="p-4 text-center bg-slate-50 rounded-2xl text-[11.5px] text-slate-600 font-black border border-dashed border-slate-300">
                          {selectedLanguage === 'ES' ? 'No hay productos que coincidan con esta categoría.' : 'No products match this category.'}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filteredList.map((prod) => (
                            <div key={prod.id} className="p-4 bg-white hover:bg-slate-50 rounded-2xl border border-slate-400 shadow-xs transition-all flex flex-col space-y-3">
                              <div className="flex justify-between items-center w-full">
                                <div className="flex items-center gap-2.5">
                                  <div className="p-1.5 bg-teal-50 rounded-lg text-[#00897B] flex-shrink-0 border border-teal-100/50">
                                    <CreditCard className="w-4 h-4" />
                                  </div>
                                  <div className="text-left">
                                    <span className="text-xs font-black text-slate-900 block leading-tight text-left">
                                      {prod.banco}{" "}
                                      <span className="font-extrabold text-[#00796B] text-[11px] bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200/50">
                                        {translateProduct(prod.tipo, selectedLanguage)}
                                      </span>
                                      {prod.franquicia && (
                                        <span className="font-extrabold text-blue-800 text-[11px] bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200/50 ml-1">
                                          {translateFranchise(prod.franquicia, selectedLanguage)}
                                        </span>
                                      )}
                                    </span>
                                    {prod.alias && (
                                      <span className="text-[9.5px] text-[#005B4F] font-black mt-0.5 block italic text-left">
                                        "{prod.alias}"
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="relative">
                                  {menuProductoId === prod.id && (
                                    <div className="fixed inset-0 z-10" onClick={() => setMenuProductoId(null)} aria-hidden="true" />
                                  )}
                                  <button
                                    type="button"
                                    aria-label={selectedLanguage === 'ES' ? 'Opciones del producto' : 'Product options'}
                                    aria-haspopup="menu"
                                    aria-expanded={menuProductoId === prod.id}
                                    onClick={() => { handleTap(); setMenuProductoId(menuProductoId === prod.id ? null : prod.id); }}
                                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 transition cursor-pointer border border-slate-200 bg-slate-50"
                                  >
                                    <MoreHorizontal className="w-5 h-5" />
                                  </button>
                                  {menuProductoId === prod.id && (
                                    <div role="menu" className="absolute right-0 top-full mt-1 z-20 min-w-[160px] bg-white border border-slate-200 rounded-xl shadow-lg py-1">
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => { handleTap(); setMenuProductoId(null); startEditingProducto(prod); }}
                                        className="w-full text-left px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                                      >
                                        {selectedLanguage === 'ES' ? 'Editar' : 'Edit'}
                                      </button>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setMenuProductoId(null);
                                          const filtered = (userProfile.productos || []).filter(p => p.id !== prod.id);
                                          saveUserProfileData({ ...userProfile, productos: filtered });
                                          playTone("delete", isMuted);
                                          triggerDynamicIsland(
                                            selectedLanguage === "ES" ? "Producto Eliminado" : "Product Removed",
                                            `${prod.banco} Eliminado`,
                                            true
                                          );
                                        }}
                                        className="w-full text-left px-3 py-2 text-sm font-bold text-rose-600 hover:bg-rose-50"
                                      >
                                        {selectedLanguage === 'ES' ? 'Eliminar' : 'Delete'}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Progress bar visual for Total vs Used */}
                              {prod.montoTotal && prod.montoTotal > 0 ? (
                                <div className="pt-2 border-t border-slate-300 w-full space-y-1.5">
                                  <div className="flex justify-between items-baseline text-[10.5px]">
                                    <span className="font-bold text-slate-700">
                                      {selectedLanguage === 'ES' ? 'Utilizado/Pagado: ' : 'Used/Paid: '}
                                      <strong className="text-slate-900 font-extrabold">
                                        ${getProductUtilizado(prod).toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                                      </strong>
                                      <span className="mx-1 text-slate-500">/</span>
                                      <strong className="text-[#00897B] font-extrabold">
                                        ${prod.montoTotal.toLocaleString('es-CO', { maximumFractionDigits: 0 })}
                                      </strong>
                                    </span>
                                    <span className="font-black text-[#00897B] bg-teal-50 px-1.5 py-0.2 rounded-md border border-teal-100/65">
                                      {Math.min(Math.round((getProductUtilizado(prod) / prod.montoTotal) * 100), 100)}%
                                    </span>
                                  </div>
                                  <div className="w-full bg-slate-200/80 h-2 rounded-full overflow-hidden relative border border-slate-300">
                                    <motion.div
                                      initial={{ width: 0 }}
                                      animate={{ width: `${Math.min((getProductUtilizado(prod) / prod.montoTotal) * 100, 100)}%` }}
                                      className="h-full bg-gradient-to-r from-[#00897B] via-teal-500 to-emerald-500 rounded-full"
                                      transition={{ duration: 0.6 }}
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
                );
              })()
          ) : (
            /* --- B) RECOMENDACIONES AI --- */
            <div className="space-y-4">
              {/* Sub-tab selection inside Recommendations section */}
              <div className="flex bg-slate-100 p-1 rounded-xl gap-1 border border-slate-300">
                <button
                  type="button"
                  onClick={() => { handleTap(); setRecommendationMode('consulting'); }}
                  className={`flex-1 text-center py-2 text-[11px] font-black rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    recommendationMode === 'consulting'
                      ? 'bg-white text-[#00897B] shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {selectedLanguage === 'ES' ? 'Preguntar a IA ✨' : 'Ask AI ✨'}
                </button>
                <button
                  type="button"
                  onClick={() => { handleTap(); setRecommendationMode('automatic'); }}
                  className={`flex-1 text-center py-2 text-[11px] font-black rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    recommendationMode === 'automatic'
                      ? 'bg-white text-[#00897B] shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 animate-pulse" />
                  {selectedLanguage === 'ES' ? 'Auto Recomendaciones 🤖' : 'Auto Suggestions 🤖'}
                </button>
              </div>

              {recommendationMode === 'consulting' ? (
                /* =======================================================
                   PART 1: INTERACTIVE CUSTOM PRODUCT SEARCH WITH GEMINI
                   ======================================================= */
                <div className="space-y-4">
                  {/* Interactive prompt block */}
                  <div className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-[#00897B]/10 text-left space-y-4">
                    <div className="border-b border-slate-100 pb-2.5">
                      <span className="text-[9.5px] font-black uppercase tracking-widest text-[#008B81] flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 animate-pulse" /> {selectedLanguage === 'ES' ? 'CONSULTORÍA INTERACTIVA' : 'INTERACTIVE CONSULTATION'}
                      </span>
                      <h3 className="text-sm font-black text-slate-900 mt-1">
                        {selectedLanguage === 'ES' ? '¿Qué producto financiero buscas?' : 'What financial product are you seeking?'}
                      </h3>
                      <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                        {selectedLanguage === 'ES' 
                          ? 'Dile a la IA tus necesidades específicas (bajas tasas, sin costo, cashback) en tu país y te sugerirá las mejores opciones.' 
                          : 'Specify your needs (low rates, no fees, cashback) in your country and the AI will recommend prime choices.'}
                      </p>
                    </div>

                    {/* Search tags for 1-click execution */}
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block">
                        {selectedLanguage === 'ES' ? 'Sugerencias de búsqueda rápidas:' : 'Quick search ideas:'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: selectedLanguage === 'ES' ? 'Sin Cuota de Manejo 💳' : 'No Annual Fee Card 💳', query: selectedLanguage === 'ES' ? 'Busco una tarjeta de crédito sin cuota de manejo' : 'Looking for a credit card with absolutely no annual handling fees' },
                          effectiveCountry === 'CL'
                            ? { label: selectedLanguage === 'ES' ? 'Depósito a Plazo 📈' : 'Time Deposit 📈', query: selectedLanguage === 'ES' ? 'Quiero ver opciones de depósito a plazo a 90 o 180 días con las mejores tasas en Chile' : 'What are the best 90 or 180 day time deposit rates in Chile?' }
                            : { label: selectedLanguage === 'ES' ? 'CDT Alta Rentabilidad 📈' : 'High Yield CDT 📈', query: selectedLanguage === 'ES' ? 'Quiero ver opciones de CDT a 90 o 180 días con las mejores tasas de interés' : 'What are the best high yield CDTs or savings certificates around 90-180 days?' },
                          { label: selectedLanguage === 'ES' ? 'Cuenta con Cashback 💰' : 'Cashback Checking Account 💰', query: selectedLanguage === 'ES' ? 'Busco una cuenta de ahorros que devuelva dinero por comprar' : 'Seeking a digital savings account that offers cashback on daily purchases' },
                          { label: selectedLanguage === 'ES' ? 'Fintech de Bajo Interés 📱' : 'Low Interest Fintech 📱', query: selectedLanguage === 'ES' ? 'Busco un crédito rápido de bajo costo o cooperativa transparente' : 'Recommend digital loans or fintech services with transparent fast approval' }
                        ].map((tag, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              handleTap();
                              setCustomProductQuery(tag.query);
                              handleCustomProductSearch(tag.query);
                            }}
                            className="px-2.5 py-1 text-[11px] font-extrabold text-slate-900 bg-slate-200 hover:bg-slate-300 hover:text-teal-950 rounded-lg transition-all cursor-pointer border border-slate-500 hover:border-teal-400 shadow-xs"
                          >
                            {tag.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Textarea lookup field with Speech-To-Text / Voice input support */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!customProductQuery.trim()) return;
                        handleCustomProductSearch(customProductQuery);
                      }}
                      className="space-y-3"
                    >
                      <div className="relative">
                        <textarea
                          rows={3}
                          value={customProductQuery}
                          onChange={(e) => setCustomProductQuery(e.target.value)}
                          placeholder={selectedLanguage === 'ES' ? "Ej. Busco una tarjeta de crédito sin cuota de manejo que acumule puntos para viajes ..." : "e.g. Looking for a credit card with zero monthly handling fees that accumulates travel miles..."}
                          className="w-full bg-slate-50 border border-slate-400 rounded-xl p-3 pr-10 text-xs font-bold text-slate-950 focus:outline-[#008B81] focus:ring-1 focus:ring-[#008B81] placeholder:text-slate-500 transition-all leading-normal"
                        />
                        <button
                          type="button"
                          onClick={startCustomProductSpeechRecognition}
                          className={`absolute right-2.5 bottom-2.5 p-2 rounded-xl transition-all cursor-pointer ${
                            isListeningCustomProduct
                              ? 'bg-rose-500 text-white animate-pulse shadow-md ring-2 ring-rose-300'
                              : 'bg-slate-200 hover:bg-slate-300 text-slate-700 hover:text-slate-950 hover:scale-105 border border-slate-300'
                          }`}
                          title={selectedLanguage === 'ES' ? "Activar dictado por voz 🎙️" : "Toggle voice dictation 🎙️"}
                        >
                          <Mic className={`w-4 h-4 ${isListeningCustomProduct ? 'animate-bounce' : ''}`} />
                        </button>
                      </div>

                      {customProductError && (customProductError.startsWith('cupo:') ? (
                        <div role="status" className="p-3 bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold">
                          {mensajeCupoDiario(selectedLanguage, customProductError.slice(5) as 'chat' | 'extraccion' | 'auxiliares')}
                        </div>
                      ) : (
                        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-[10.5px] font-bold">
                          ⚠️ {customProductError}
                        </div>
                      ))}

                      <button
                        type="submit"
                        disabled={isSearchingCustomProducts || !customProductQuery.trim()}
                        className="w-full py-3 bg-[#00897B] hover:bg-[#00796B] disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition active:scale-98 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {isSearchingCustomProducts ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                            <span>{selectedLanguage === 'ES' ? 'Preguntando a la IA...' : 'Analyse Options with AI...'}</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4 text-white animate-pulse" />
                            <span>{selectedLanguage === 'ES' ? 'Sugerir con Inteligencia Artificial ✨' : 'Generate suggestions with AI ✨'}</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>

                  {/* Search Results loop */}
                  {isSearchingCustomProducts && (
                    <div className="p-10 text-center space-y-3 bg-white/75 rounded-3xl border border-slate-200">
                      <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#00897B]" />
                      <p className="text-xs font-black text-slate-800 uppercase tracking-widest">{selectedLanguage === 'ES' ? 'Analizando mercado local' : 'Scanning local financial market'}</p>
                      <p className="text-[11px] text-slate-500 font-semibold">{selectedLanguage === 'ES' ? 'Buscando las mejores ofertas bancarias en internet...' : 'Mapping bank policies, interest rates, and fee waivers...'}</p>
                    </div>
                  )}

                  {!isSearchingCustomProducts && customProductRecommendations && (
                    <div className="space-y-4">
                      <div className="flex justify-between items-center px-1">
                        <span className="text-[11px] font-black uppercase text-slate-500 tracking-wider">
                          {selectedLanguage === 'ES' ? 'Opciones sugeridas por la IA' : 'AI generated matches'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCustomProductRecommendations(null)}
                          className="text-[11px] text-slate-500 hover:text-rose-600 font-bold transition"
                        >
                          {selectedLanguage === 'ES' ? 'Limpiar resultados ✕' : 'Clear matches ✕'}
                        </button>
                      </div>

                      <div className="space-y-3.5">
                        {customProductRecommendations.length === 0 ? (
                          <div className="p-8 text-center bg-white rounded-3xl border border-dashed border-slate-400 text-xs font-semibold text-slate-500">
                            {selectedLanguage === 'ES' ? 'No se encontraron ofertas viables para esta consulta. Intenta cambiar de palabras clave.' : 'No matches found. Try broadening your criteria.'}
                          </div>
                        ) : (
                          customProductRecommendations.map((rec) => {
                            const alreadyLinked = userProfile.productos?.some(p => p.alias === rec.producto && p.banco === rec.banco);
                            return (
                              <motion.div
                                key={rec.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-[#00897B]/10 hover:border-[#00897B]/25 transition relative overflow-hidden text-left"
                              >
                                <span className="absolute top-0 right-0 bg-gradient-to-l from-indigo-600 to-[#00897B] text-white font-black text-[7.5px] uppercase tracking-widest px-2.5 py-1 rounded-bl-xl shadow-xs">
                                  {selectedLanguage === 'ES' ? 'COINCIDE CON IA ⭐' : 'AI MATCHED ⭐'}
                                </span>

                                <div className="space-y-3">
                                  {/* Bank and Product */}
                                  <div>
                                    <span className="text-[9px] font-extrabold uppercase text-[#00796B] tracking-wider block bg-[#E0F2F1]/40 px-2 py-0.5 rounded-md inline-block">
                                      🏛️ {rec.banco}
                                    </span>
                                    <h2 className="text-sm font-black text-slate-900 mt-1.5 leading-snug">
                                      {rec.producto}
                                    </h2>
                                  </div>

                                  {/* Cost card */}
                                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                                    <span className="text-slate-500 font-bold">{selectedLanguage === 'ES' ? 'Costo de Manejo:' : 'Handling Fee:'}</span>
                                    <strong className="text-indigo-900 font-black">{rec.costoMensual}</strong>
                                  </div>

                                  {/* AI explanation */}
                                  <p className="text-[10.5px] text-slate-600 bg-indigo-50/25 p-3 rounded-xl border border-indigo-200/10 italic leading-normal">
                                    💡 <strong>{selectedLanguage === 'ES' ? 'Motivo IA:' : 'AI Reason:'}</strong> {rec.razon}
                                  </p>

                                  {/* Benefits list */}
                                  <div className="space-y-1.5">
                                    <span className="text-[9.5px] font-black uppercase text-slate-500 tracking-widest block">{t('beneficios')}</span>
                                    <ul className="space-y-1 text-[11px] text-slate-800">
                                      {rec.beneficios.map((ben, bIdx) => (
                                        <li key={bIdx} className="flex items-start gap-1.5">
                                          <span className="text-[#00897B] mt-0.5 flex-shrink-0">✓</span>
                                          <span className="leading-tight font-medium text-slate-700">{ben}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>

                                  {/* Portfolio quick link action button */}
                                  <div className="pt-2 border-t border-slate-100">
                                    {alreadyLinked ? (
                                      <button
                                        type="button"
                                        disabled
                                        className="w-full py-2 bg-emerald-50 text-emerald-700 border border-emerald-300 font-black text-[10.5px] uppercase tracking-wider rounded-xl cursor-not-allowed flex items-center justify-center gap-1"
                                      >
                                        <Check className="w-3.5 h-3.5 stroke-[3px]" />
                                        <span>{selectedLanguage === 'ES' ? 'Vinculado al Portafolio ✅' : 'Linked to active portfolio ✅'}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleLinkRecommendedProduct(rec)}
                                        className="w-full py-2 bg-[#00897B] hover:bg-[#00796B] text-white font-black text-[10.5px] uppercase tracking-wider rounded-xl cursor-pointer transition active:scale-97 flex items-center justify-center gap-1 shadow-xs"
                                      >
                                        + {selectedLanguage === 'ES' ? 'Vincular a mis Productos' : 'Link to active portfolio'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* =======================================================
                   PART 2: AUTOMATIC PRODUCTS SUGGESTED BY TRANSACTION RULES
                   ======================================================= */
                <div className="space-y-4">
                  {/* Explanatory introduction card */}
                  <div className="bg-white rounded-3xl p-4 shadow-[0_4px_16px_rgba(0,0,0,0.01)] border border-slate-100 flex items-center gap-3">
                    <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl flex-shrink-0">
                      <Sparkles className="w-5 h-5 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest text-left">{t('recomendaciones_ai')}</h4>
                      <p className="text-[11px] text-slate-500 font-semibold leading-tight text-left">{t('sincronizado_ai')}</p>
                    </div>
                  </div>

                  {/* Recommendations Generator call & loop */}
                  <div className="space-y-3.5">
                    {getRecommendedProducts(transacciones, userProfile.productos || [], effectiveCountry, selectedLanguage).map((rec, index) => {
                      const alreadyLinked = userProfile.productos?.some(p => p.alias === rec.producto && p.banco === rec.banco);
                      return (
                        <motion.div
                          key={rec.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.1 }}
                          className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(0,0,0,0.02)] border border-[#00897B]/10 hover:border-[#00897B]/25 transition relative overflow-hidden text-left"
                        >
                          {/* Dynamic Top Badge for VIP sense */}
                          <span className="absolute top-0 right-0 bg-gradient-to-l from-[#00897B] to-[#00BFA5] text-white font-black text-[7.5px] uppercase tracking-widest px-2.5 py-1 rounded-bl-xl shadow-xs">
                            {selectedLanguage === 'ES' ? 'AUTOMÁTICO' : 'AUTO MATCH'}
                          </span>

                          <div className="space-y-3">
                            {/* Header section with Bank and Product */}
                            <div>
                              <span className="text-[9px] font-extrabold uppercase text-[#00796B] tracking-wider block bg-[#E0F2F1]/40 px-2 py-0.5 rounded-md inline-block">
                                🏛️ {rec.banco}
                              </span>
                              <h2 className="text-sm font-black text-slate-900 mt-1.5 leading-snug">
                                {rec.producto}
                              </h2>
                            </div>

                            {/* Dynamic Cost info */}
                            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                              <span className="text-slate-500 font-bold">{t('costo_mensual')}:</span>
                              <strong className="text-indigo-900 font-black">{rec.costoMensual}</strong>
                            </div>

                            {/* Reason based on expenses */}
                            <p className="text-[10.5px] text-slate-600 bg-teal-50/20 p-3 rounded-xl border border-teal-200/10 italic leading-normal">
                              💡 <strong>{selectedLanguage === 'ES' ? 'Ideas de IA:' : 'AI Insights:'}</strong> {rec.razon}
                            </p>

                            {/* Bullet Benefits list */}
                            <div className="space-y-1.5">
                              <span className="text-[9.5px] font-black uppercase text-slate-500 tracking-widest block">{t('beneficios')}</span>
                              <ul className="space-y-1 text-[11px] text-slate-800">
                                {rec.beneficios.map((ben, bIdx) => (
                                  <li key={bIdx} className="flex items-start gap-1.5">
                                    <span className="text-[#00897B] mt-0.5 flex-shrink-0">✓</span>
                                    <span className="leading-tight font-medium text-slate-700">{ben}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* Portfolio quick link action button */}
                            <div className="pt-2 border-t border-slate-100">
                              {alreadyLinked ? (
                                <button
                                  type="button"
                                  disabled
                                  className="w-full py-2 bg-emerald-50 text-emerald-700 border border-emerald-300 font-black text-[10.5px] uppercase tracking-wider rounded-xl cursor-not-allowed flex items-center justify-center gap-1"
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[3px]" />
                                  <span>{selectedLanguage === 'ES' ? 'Vinculado al Portafolio ✅' : 'Linked to active portfolio ✅'}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleLinkRecommendedProduct(rec)}
                                  className="w-full py-2 bg-[#00897B] hover:bg-[#00796B] text-white font-black text-[10.5px] uppercase tracking-wider rounded-xl cursor-pointer transition active:scale-97 flex items-center justify-center gap-1 shadow-xs"
                                >
                                  + {selectedLanguage === 'ES' ? 'Vincular a mis Productos' : 'Link to active portfolio'}
                                </button>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Minimal info brand footer */}
        <div className="text-center pt-2 text-[11px] text-gray-500 space-y-0.5 pb-10 mt-4">
          <p>© FinDream</p>
          <p className="flex items-center justify-center gap-1">
            {selectedLanguage === 'ES' ? 'Recomendaciones con IA de' : 'AI recommendations by'} <span className="font-semibold text-[#00897B]">Google Gemini</span>
          </p>
        </div>
      </div>
  );
}
