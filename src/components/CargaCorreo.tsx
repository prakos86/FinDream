import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, HelpCircle, Inbox, Mail, Pencil, Trash2, X } from 'lucide-react';
import type { Transaccion, TipoMovimiento } from '../types';
import type { MarcaCorreo } from '../correoBancos';
import {
  COLECCION_CONFIG,
  COLECCION_PENDIENTES,
  DOC_AJUSTES,
  cargaCorreoActiva,
  confirmacionInicial,
  confirmacionValida,
  marcasConDuplicado,
  monedaDelPais,
  ordenarPendientes,
  pendienteDesdeDoc,
  transaccionDesdePendiente,
  type ConfirmacionPendiente,
  type PendienteCorreo,
} from '../correoPendientes';
import { InputMiles } from './InputMiles';
import { formatearNumero } from '../formatoMoneda';

// Carga automática desde el correo (Beta): interruptor de activación en Mi Cuenta y bandeja «Por confirmar».
// Apagada por defecto. Mientras esté apagada no se lee la bandeja y el flujo manual no cambia.

type Idioma = 'ES' | 'EN';
type Pais = 'CO' | 'CL';

const TEXTOS = {
  ES: {
    titulo: 'Carga automática desde el correo',
    beta: 'Beta',
    notaBeta: 'Función en pruebas: cada movimiento se confirma antes de guardarse.',
    activar: 'Activar la carga automática desde el correo',
    apagada: 'Apagada. Sigues registrando tus movimientos como siempre.',
    encendida: 'Encendida. Los movimientos que lleguen por correo esperan en «Por confirmar».',
    proximamente: 'La recepción de correos todavía no está disponible: la bandeja se llenará cuando se active.',
    necesitaSesion: 'Inicia sesión para usar esta función.',
    errorGuardar: 'No se pudo guardar el cambio. Inténtalo de nuevo.',
    verBandeja: 'Ver «Por confirmar»',
    bandeja: 'Por confirmar',
    vacia: 'No tienes movimientos por confirmar.',
    cargando: 'Cargando…',
    errorCarga: 'No se pudo cargar la bandeja. Revisa tu conexión.',
    noReconocido: 'No reconocido',
    noReconocidoTexto: 'No pudimos leer este aviso. Puedes ingresar el movimiento a mano o descartarlo.',
    de: 'De',
    confirmar: 'Confirmar',
    editar: 'Editar',
    guardar: 'Guardar',
    cancelar: 'Cancelar',
    descartar: 'Descartar',
    ingresar: 'Ingresar a mano',
    cerrar: 'Cerrar',
    tipo: 'Tipo',
    gasto: 'Gasto',
    ingreso: 'Ingreso',
    monto: 'Monto',
    fecha: 'Fecha',
    descripcion: 'Descripción',
    categoria: 'Categoría',
    otraMonedaAviso: 'El aviso trae el monto en otra moneda. Escribe el monto en',
    invalido: 'Revisa el monto, la fecha y la descripción.',
    errorAccion: 'No se pudo completar. Inténtalo de nuevo.',
    guardado: 'Movimiento guardado',
    marcas: {
      pago_tarjeta: 'Pago de tarjeta: revísalo para no contar dos veces los gastos de la tarjeta',
      posible_cuenta_propia: 'Puede ser una transferencia entre tus propias cuentas',
      monto_en_otra_moneda: 'Monto en otra moneda',
      posible_duplicado: 'Posible duplicado de un movimiento existente',
    } as Record<MarcaCorreo, string>,
    subtipos: {
      compra: 'Compra',
      transferencia_enviada: 'Transferencia enviada',
      transferencia_recibida: 'Transferencia recibida',
      pago_tarjeta: 'Pago de tarjeta',
      pago_servicio: 'Pago de servicio',
      retiro: 'Retiro',
    } as Record<string, string>,
  },
  EN: {
    titulo: 'Automatic import from email',
    beta: 'Beta',
    notaBeta: 'Feature in testing: every transaction is confirmed before it is saved.',
    activar: 'Turn on automatic import from email',
    apagada: 'Off. You keep adding your transactions as usual.',
    encendida: 'On. Transactions that arrive by email wait in “To confirm”.',
    proximamente: 'Email receiving is not available yet: the inbox will fill up once it is enabled.',
    necesitaSesion: 'Sign in to use this feature.',
    errorGuardar: 'The change could not be saved. Please try again.',
    verBandeja: 'Open “To confirm”',
    bandeja: 'To confirm',
    vacia: 'You have no transactions to confirm.',
    cargando: 'Loading…',
    errorCarga: 'The inbox could not be loaded. Check your connection.',
    noReconocido: 'Not recognized',
    noReconocidoTexto: 'We could not read this alert. You can add the transaction manually or discard it.',
    de: 'From',
    confirmar: 'Confirm',
    editar: 'Edit',
    guardar: 'Save',
    cancelar: 'Cancel',
    descartar: 'Discard',
    ingresar: 'Add manually',
    cerrar: 'Close',
    tipo: 'Type',
    gasto: 'Expense',
    ingreso: 'Income',
    monto: 'Amount',
    fecha: 'Date',
    descripcion: 'Description',
    categoria: 'Category',
    otraMonedaAviso: 'The alert shows the amount in another currency. Enter the amount in',
    invalido: 'Check the amount, date and description.',
    errorAccion: 'Could not complete. Please try again.',
    guardado: 'Transaction saved',
    marcas: {
      pago_tarjeta: 'Card payment: check it so card expenses are not counted twice',
      posible_cuenta_propia: 'May be a transfer between your own accounts',
      monto_en_otra_moneda: 'Amount in another currency',
      posible_duplicado: 'Possible duplicate of an existing transaction',
    } as Record<MarcaCorreo, string>,
    subtipos: {
      compra: 'Purchase',
      transferencia_enviada: 'Transfer sent',
      transferencia_recibida: 'Transfer received',
      pago_tarjeta: 'Card payment',
      pago_servicio: 'Bill payment',
      retiro: 'Withdrawal',
    } as Record<string, string>,
  },
};

export const textosCargaCorreo = (idioma: Idioma) => TEXTOS[idioma === 'EN' ? 'EN' : 'ES'];

export const InsigniaBeta: React.FC<{ idioma: Idioma }> = ({ idioma }) => (
  <span data-testid="insignia-beta" className="inline-flex items-center rounded-full bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider">
    {textosCargaCorreo(idioma).beta}
  </span>
);

// ---- Firestore (carga diferida para no sumar peso al arranque) ---------------------------------

const fs = async () => {
  const [{ db }, f] = await Promise.all([import('../firebase'), import('firebase/firestore')]);
  return { db, ...f };
};

export const leerAjustesCorreo = async (uid: string): Promise<boolean> => {
  const { db, doc, getDoc } = await fs();
  const s = await getDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES));
  return cargaCorreoActiva(s.exists() ? (s.data() as Record<string, unknown>) : null);
};

export const guardarAjustesCorreo = async (uid: string, activa: boolean): Promise<void> => {
  const { db, doc, setDoc, serverTimestamp } = await fs();
  await setDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES), { activa, actualizadaEn: serverTimestamp() });
};

export const leerPendientesCorreo = async (uid: string): Promise<PendienteCorreo[]> => {
  const { db, collection, getDocs } = await fs();
  const snap = await getDocs(collection(db, 'users', uid, COLECCION_PENDIENTES));
  const lista: PendienteCorreo[] = [];
  snap.forEach(d => {
    const p = pendienteDesdeDoc(d.id, d.data() as Record<string, unknown>);
    if (p) lista.push(p);
  });
  return ordenarPendientes(lista);
};

export const borrarPendienteCorreo = async (uid: string, id: string): Promise<void> => {
  const { db, doc, deleteDoc } = await fs();
  await deleteDoc(doc(db, 'users', uid, COLECCION_PENDIENTES, id));
};

/** Borra la bandeja y la preferencia (al borrar los datos o la cuenta). Los errores no detienen el borrado principal. */
export const borrarDatosCorreo = async (uid: string): Promise<void> => {
  try {
    const { db, doc, collection, getDocs, deleteDoc, writeBatch } = await fs();
    const snap = await getDocs(collection(db, 'users', uid, COLECCION_PENDIENTES));
    const lote = writeBatch(db);
    snap.forEach(d => lote.delete(d.ref));
    await lote.commit();
    await deleteDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES));
  } catch { /* si no hay datos de correo o falla, el borrado principal sigue */ }
};

// ---- Hook -------------------------------------------------------------------------------------

export interface EstadoCargaCorreo {
  activa: boolean;
  cargandoAjustes: boolean;
  cambiarActiva: (v: boolean) => Promise<boolean>;
  pendientes: PendienteCorreo[];
  cargandoPendientes: boolean;
  errorPendientes: boolean;
  recargar: () => Promise<void>;
  quitar: (id: string) => Promise<void>;
}

export const useCargaCorreo = (uid: string | null): EstadoCargaCorreo => {
  const [activa, setActiva] = useState(false);
  const [cargandoAjustes, setCargandoAjustes] = useState(false);
  const [pendientes, setPendientes] = useState<PendienteCorreo[]>([]);
  const [cargandoPendientes, setCargandoPendientes] = useState(false);
  const [errorPendientes, setErrorPendientes] = useState(false);

  useEffect(() => {
    let vivo = true;
    setActiva(false);
    setPendientes([]);
    if (!uid) return;
    setCargandoAjustes(true);
    leerAjustesCorreo(uid)
      .then(v => { if (vivo) setActiva(v); })
      .catch(() => { if (vivo) setActiva(false); })
      .finally(() => { if (vivo) setCargandoAjustes(false); });
    return () => { vivo = false; };
  }, [uid]);

  const recargar = useCallback(async () => {
    if (!uid || !activa) { setPendientes([]); return; }
    setCargandoPendientes(true);
    setErrorPendientes(false);
    try {
      setPendientes(await leerPendientesCorreo(uid));
    } catch {
      setErrorPendientes(true);
    } finally {
      setCargandoPendientes(false);
    }
  }, [uid, activa]);

  useEffect(() => { void recargar(); }, [recargar]);

  const cambiarActiva = useCallback(async (v: boolean) => {
    if (!uid) return false;
    const antes = activa;
    setActiva(v);
    try {
      await guardarAjustesCorreo(uid, v);
      return true;
    } catch {
      setActiva(antes);
      return false;
    }
  }, [uid, activa]);

  const quitar = useCallback(async (id: string) => {
    if (!uid) return;
    await borrarPendienteCorreo(uid, id);
    setPendientes(lista => lista.filter(p => p.id !== id));
  }, [uid]);

  return { activa, cargandoAjustes, cambiarActiva, pendientes, cargandoPendientes, errorPendientes, recargar, quitar };
};

// ---- Interruptor en Mi Cuenta -----------------------------------------------------------------

interface SeccionProps {
  idioma: Idioma;
  conSesion: boolean;
  estado: EstadoCargaCorreo;
  onAbrirBandeja: () => void;
}

export const SeccionCargaCorreo: React.FC<SeccionProps> = ({ idioma, conSesion, estado, onAbrirBandeja }) => {
  const t = textosCargaCorreo(idioma);
  const [error, setError] = useState(false);
  const activa = conSesion && estado.activa;
  return (
    <div data-testid="seccion-carga-correo" className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col text-left gap-1">
          <span className="flex items-center gap-1.5 text-[11px] font-black text-slate-800 tracking-wider uppercase">
            <Mail className="w-3.5 h-3.5 text-[#00796B]" aria-hidden="true" />
            {t.titulo}
            <InsigniaBeta idioma={idioma} />
          </span>
          <span className="text-[11px] text-slate-500 font-medium">{t.notaBeta}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={activa}
          aria-label={t.activar}
          data-testid="interruptor-carga-correo"
          disabled={!conSesion || estado.cargandoAjustes}
          onClick={async () => { setError(false); const ok = await estado.cambiarActiva(!activa); if (!ok) setError(true); }}
          className={`relative shrink-0 w-12 h-7 rounded-full transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${activa ? 'bg-[#00796B]' : 'bg-slate-300'}`}
        >
          <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${activa ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
      <p className="text-xs text-slate-600">{!conSesion ? t.necesitaSesion : activa ? t.encendida : t.apagada}</p>
      {activa && (
        <>
          <p className="text-[11px] text-slate-500">{t.proximamente}</p>
          <button
            type="button"
            data-testid="abrir-por-confirmar"
            onClick={onAbrirBandeja}
            className="w-full min-h-[44px] py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-black text-xs rounded-xl cursor-pointer transition flex items-center justify-center gap-1.5"
          >
            <Inbox className="w-4 h-4" aria-hidden="true" />
            <span>{t.verBandeja}</span>
            {estado.pendientes.length > 0 && (
              <span className="ml-1 rounded-full bg-[#00796B] text-white text-[10px] px-1.5 py-0.5">{estado.pendientes.length}</span>
            )}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-xs font-bold text-rose-700">{t.errorGuardar}</p>}
    </div>
  );
};

// ---- Bandeja «Por confirmar» ------------------------------------------------------------------

interface BandejaProps {
  abierta: boolean;
  onCerrar: () => void;
  idioma: Idioma;
  pais: Pais;
  estado: EstadoCargaCorreo;
  transacciones: Transaccion[];
  categorias: string[];
  /** Guarda la lista completa de movimientos (igual que el flujo manual). Devuelve false si no se pudo. */
  onGuardarTransacciones: (nuevas: Transaccion[]) => boolean;
  onGuardado?: () => void;
}

const formatoMonto = (monto: number, moneda: string, idioma: Idioma) =>
  moneda + ' ' + (moneda === 'USD'
    ? monto.toLocaleString(idioma === 'EN' ? 'en-US' : 'es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : formatearNumero(monto));

export const BandejaPorConfirmar: React.FC<BandejaProps> = ({
  abierta, onCerrar, idioma, pais, estado, transacciones, categorias, onGuardarTransacciones, onGuardado,
}) => {
  const t = textosCargaCorreo(idioma);
  const [editando, setEditando] = useState<string | null>(null);
  const [form, setForm] = useState<ConfirmacionPendiente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => { if (abierta) { setEditando(null); setForm(null); setError(null); void estado.recargar(); } }, [abierta]);

  const visibles = useMemo(() => estado.pendientes.filter(p => p.pais === pais), [estado.pendientes, pais]);

  if (!abierta) return null;

  const empezarEdicion = (p: PendienteCorreo) => { setEditando(p.id); setForm(confirmacionInicial(p)); setError(null); };

  const confirmar = async (p: PendienteCorreo, datos: ConfirmacionPendiente) => {
    if (!confirmacionValida(datos)) { setError(t.invalido); return; }
    setOcupado(p.id);
    setError(null);
    try {
      const nueva = transaccionDesdePendiente(p, datos);
      if (!onGuardarTransacciones([nueva, ...transacciones])) { setOcupado(null); return; }
      await estado.quitar(p.id);
      setEditando(null);
      setForm(null);
      onGuardado?.();
    } catch {
      setError(t.errorAccion);
    } finally {
      setOcupado(null);
    }
  };

  const descartar = async (p: PendienteCorreo) => {
    setOcupado(p.id);
    setError(null);
    try {
      await estado.quitar(p.id);
      if (editando === p.id) { setEditando(null); setForm(null); }
    } catch {
      setError(t.errorAccion);
    } finally {
      setOcupado(null);
    }
  };

  const contenido = (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-900/50" role="dialog" aria-modal="true" aria-label={t.bandeja} data-testid="bandeja-por-confirmar">
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-800 uppercase tracking-wider">
            <Inbox className="w-4 h-4 text-[#00796B]" aria-hidden="true" />
            {t.bandeja}
            <InsigniaBeta idioma={idioma} />
          </h2>
          <button type="button" onClick={onCerrar} aria-label={t.cerrar} className="p-2 rounded-full hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5 text-slate-600" aria-hidden="true" />
          </button>
        </div>
        {estado.cargandoPendientes && <p className="text-xs text-slate-500">{t.cargando}</p>}
        {estado.errorPendientes && <p role="alert" className="text-xs font-bold text-rose-700">{t.errorCarga}</p>}
        {!estado.cargandoPendientes && !estado.errorPendientes && visibles.length === 0 && (
          <p data-testid="bandeja-vacia" className="text-sm text-slate-600 py-6 text-center">{t.vacia}</p>
        )}
        {error && <p role="alert" className="text-xs font-bold text-rose-700">{error}</p>}
        <ul className="space-y-3">
          {visibles.map(p => {
            const marcas = marcasConDuplicado(p, transacciones);
            const enEdicion = editando === p.id && form;
            const monedaPais = monedaDelPais(p.pais);
            const otraMoneda = p.marcas.includes('monto_en_otra_moneda') || (p.moneda !== undefined && p.moneda !== monedaPais);
            return (
              <li key={p.id} data-testid={p.reconocido ? 'pendiente-reconocido' : 'pendiente-no-reconocido'} className={`rounded-2xl border p-3 space-y-2 ${p.reconocido ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {!p.reconocido ? (
                      <p className="flex items-center gap-1 text-xs font-black text-slate-700"><HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />{t.noReconocido}</p>
                    ) : (
                      <p className="text-xs font-bold text-slate-500">{p.subtipo ? t.subtipos[p.subtipo] : p.tipo === 'Ingreso' ? t.ingreso : t.gasto}{p.banco ? ' · ' + p.banco : ''}</p>
                    )}
                    {p.reconocido && (
                      <p className="text-sm font-black text-slate-900 break-words">{p.descripcion}</p>
                    )}
                    {!p.reconocido && (
                      <p className="text-xs text-slate-600">{t.noReconocidoTexto}</p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      {[p.fecha || p.recibidoEn.slice(0, 10), p.hora, !p.reconocido && (p.banco || p.remitenteDominio) ? t.de + ' ' + (p.banco || p.remitenteDominio) : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {p.reconocido && p.monto !== undefined && (
                    <span className={`shrink-0 text-sm font-black ${p.tipo === 'Ingreso' ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {p.tipo === 'Ingreso' ? '+' : '-'}{formatoMonto(p.monto, p.moneda || monedaPais, idioma)}
                    </span>
                  )}
                </div>
                {marcas.length > 0 && (
                  <ul className="space-y-1">
                    {marcas.map(m => (
                      <li key={m} data-testid={'marca-' + m} className="flex items-start gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                        <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{t.marcas[m]}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {enEdicion && form && (
                  <div className="space-y-2 pt-1">
                    {otraMoneda && p.monto !== undefined && (
                      <p className="text-[11px] text-amber-800">{t.otraMonedaAviso} {monedaPais} ({formatoMonto(p.monto, p.moneda || '', idioma)}).</p>
                    )}
                    <div className="flex gap-2" role="group" aria-label={t.tipo}>
                      {(['Gasto', 'Ingreso'] as TipoMovimiento[]).map(tp => (
                        <button key={tp} type="button" aria-pressed={form.tipo === tp}
                          onClick={() => setForm({ ...form, tipo: tp, categoria: tp === 'Gasto' ? form.categoria : undefined })}
                          className={`flex-1 min-h-[40px] rounded-xl border text-xs font-black cursor-pointer ${form.tipo === tp ? 'bg-[#00796B] text-white border-[#00796B]' : 'bg-white text-slate-700 border-slate-200'}`}>
                          {tp === 'Gasto' ? t.gasto : t.ingreso}
                        </button>
                      ))}
                    </div>
                    <label className="block text-[11px] font-bold text-slate-600">{t.monto} ({monedaPais})
                      <InputMiles valor={form.monto || null} onValor={n => setForm({ ...form, monto: n })} inputMode="numeric"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                    </label>
                    <label className="block text-[11px] font-bold text-slate-600">{t.fecha}
                      <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                    </label>
                    <label className="block text-[11px] font-bold text-slate-600">{t.descripcion}
                      <input type="text" value={form.descripcion} maxLength={200} onChange={e => setForm({ ...form, descripcion: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                    </label>
                    {form.tipo === 'Gasto' && categorias.length > 0 && (
                      <label className="block text-[11px] font-bold text-slate-600">{t.categoria}
                        <select value={form.categoria || 'Otros'} onChange={e => setForm({ ...form, categoria: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                          {(categorias.includes(form.categoria || '') || !form.categoria ? categorias : [form.categoria, ...categorias]).map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {enEdicion && form ? (
                    <>
                      <button type="button" disabled={ocupado === p.id} onClick={() => confirmar(p, form)}
                        className="flex-1 min-h-[40px] rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1 disabled:opacity-50">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />{t.guardar}
                      </button>
                      <button type="button" onClick={() => { setEditando(null); setForm(null); setError(null); }}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer">{t.cancelar}</button>
                    </>
                  ) : (
                    <>
                      <button type="button" disabled={ocupado === p.id} onClick={() => (p.reconocido && !otraMoneda ? confirmar(p, confirmacionInicial(p)) : empezarEdicion(p))}
                        className="flex-1 min-h-[40px] rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1 disabled:opacity-50">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />{p.reconocido ? t.confirmar : t.ingresar}
                      </button>
                      {p.reconocido && (
                        <button type="button" onClick={() => empezarEdicion(p)}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer flex items-center gap-1">
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />{t.editar}
                        </button>
                      )}
                    </>
                  )}
                  <button type="button" disabled={ocupado === p.id} onClick={() => descartar(p)}
                    className="min-h-[40px] px-3 rounded-xl border border-rose-200 text-xs font-black text-rose-700 cursor-pointer flex items-center gap-1 disabled:opacity-50">
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />{t.descartar}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(contenido, document.body) : contenido;
};
