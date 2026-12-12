import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bell, BellOff, BellRing, Pencil, PiggyBank, Plus, Trash2, X } from 'lucide-react';
import type { Transaccion } from '../types';
import type { MonedaPais } from '../movimientos';
import {
  estadosPresupuestos,
  parsearLimite,
  resumenPresupuestos,
  sugerenciaDe,
  sugerirPresupuestos,
  alcanceDe,
  type AlertaPresupuesto,
  type EntradaPresupuesto,
  type EstadoPresupuesto,
  type NivelPresupuesto,
  type Presupuesto,
} from '../presupuestos';
import type { SoporteNotificaciones } from '../notificacionesPresupuesto';
import type { EstadoPush } from '../pushServidor';
import { formatoMoneda, mensajeAlerta, textoPresupuesto, MENSAJES_NOTIF_OK, type ClaveTextoPresupuesto, type Idioma } from '../presupuestosTextos';

/** Colores del progreso: verde menos de 80%, ámbar 80-99%, rojo 100% o más. */
export const COLOR_NIVEL: Record<NivelPresupuesto, { barra: string; texto: string; fondo: string }> = {
  ok: { barra: 'bg-emerald-500', texto: 'text-emerald-700', fondo: 'bg-emerald-50' },
  riesgo: { barra: 'bg-amber-500', texto: 'text-amber-700', fondo: 'bg-amber-50' },
  excedido: { barra: 'bg-red-500', texto: 'text-red-700', fondo: 'bg-red-50' },
};

interface PresupuestosProps {
  presupuestos: Presupuesto[];
  transacciones: Transaccion[];
  moneda: MonedaPais;
  /** Nombres de las categorías de gasto del usuario. */
  categorias: string[];
  idioma: Idioma;
  hideBalances: boolean;
  traducirCategoria: (nombre: string) => string;
  onGuardar: (entrada: EntradaPresupuesto) => void;
  onEliminar: (presupuesto: Presupuesto) => void;
  /** Opcional: si se pasa, muestra el interruptor de notificaciones del sistema al pie de la tarjeta. */
  notificaciones?: PanelNotificacionesProps;
}

export interface PanelNotificacionesProps {
  soporte: SoporteNotificaciones;
  activa: boolean;
  mensaje: ClaveTextoPresupuesto | null;
  onActivar: () => void;
  onDesactivar: () => void;
  onProbar: () => void;
  /** Estado del push del servidor (con la app cerrada). Opcional: sin él solo se habla de notificaciones locales. */
  push?: EstadoPush;
}

/** Interruptor de notificaciones del sistema (pide el permiso solo al tocar "Activar"). */
export const PanelNotificaciones: React.FC<PanelNotificacionesProps & { idioma: Idioma }> = ({
  soporte, activa, mensaje, onActivar, onDesactivar, onProbar, idioma, push,
}) => {
  const tx = (clave: ClaveTextoPresupuesto) => textoPresupuesto(idioma, clave);
  // Sin soporte real (navegador sin la API): solo se explica; en iPhone sin instalar se deja pulsar para ver cómo.
  const bloqueado = soporte === 'no-soportado';
  return (
    <div data-testid="notificaciones-presupuesto" data-soporte={soporte} data-activa={activa ? 'si' : 'no'} className="border-t border-gray-100 pt-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-black text-slate-700 flex items-center gap-1.5">
            {activa ? <Bell className="w-3.5 h-3.5 text-emerald-600" /> : <BellOff className="w-3.5 h-3.5 text-slate-500" />}
            {tx('notifTitulo')}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-0.5 pl-5">
            {activa ? tx('notifActivas') : tx('notifDescripcion')}
          </p>
        </div>
        {activa ? (
          <div className="flex gap-1 shrink-0">
            <button type="button" data-testid="notif-probar" onClick={onProbar} className="px-2 py-1.5 text-[11px] font-bold rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer whitespace-nowrap">
              {tx('notifProbar')}
            </button>
            <button type="button" data-testid="notif-desactivar" onClick={onDesactivar} className="px-2 py-1.5 text-[11px] font-bold rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer whitespace-nowrap">
              {tx('notifDesactivar')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="notif-activar"
            onClick={onActivar}
            disabled={bloqueado}
            className="px-2.5 py-1.5 text-[11px] font-black rounded-lg bg-[#312E81] text-white cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {tx('notifActivar')}
          </button>
        )}
      </div>
      {bloqueado && <p className="text-[11px] font-medium text-slate-500 pl-5">{tx('notifNoSoportado')}</p>}
      {!bloqueado && soporte === 'ios-instalar' && !mensaje && (
        <p className="text-[11px] font-medium text-slate-500 pl-5">{tx('notifIosInstalar')}</p>
      )}
      {mensaje && (
        <p role="status" aria-live="polite" data-testid="notif-mensaje" data-ok={MENSAJES_NOTIF_OK.includes(mensaje) ? 'si' : 'no'}
          className={`text-[11px] font-bold pl-5 ${MENSAJES_NOTIF_OK.includes(mensaje) ? 'text-emerald-700' : 'text-amber-700'}`}>
          {tx(mensaje)}
        </p>
      )}
      {activa && (
        <p data-testid="notif-nota" data-push={push ?? 'inactivo'} className="text-[9px] text-slate-500 font-medium pl-5">
          {push === 'activo' ? tx('notifPushActivo') : tx('notifNota')}
        </p>
      )}
      {activa && push === 'error' && (
        <p role="alert" data-testid="notif-push-error" className="text-[10px] font-bold pl-5 text-rose-700">
          {tx('notifPushError')}
        </p>
      )}
    </div>
  );
};

const BarraProgreso: React.FC<{ estado: EstadoPresupuesto }> = ({ estado }) => (
  <div
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.min(estado.porcentaje, 100)}
    data-nivel={estado.nivel}
    className="w-full bg-gray-100 h-2 rounded-full overflow-hidden"
  >
    <div
      className={`h-full rounded-full transition-all duration-500 ${COLOR_NIVEL[estado.nivel].barra}`}
      style={{ width: `${Math.min(estado.porcentaje, 100)}%` }}
    />
  </div>
);

/** Tarjeta "Presupuestos del mes": progreso por categoría, alta, edición y borrado. */
export const Presupuestos: React.FC<PresupuestosProps> = ({
  presupuestos, transacciones, moneda, categorias, idioma, hideBalances, traducirCategoria, onGuardar, onEliminar, notificaciones,
}) => {
  const tx = (clave: ClaveTextoPresupuesto, v?: Record<string, string | number>) => textoPresupuesto(idioma, clave, v);
  const f = (n: number) => formatoMoneda(n, moneda, hideBalances);

  const estados = useMemo(
    () => estadosPresupuestos(presupuestos, transacciones, moneda),
    [presupuestos, transacciones, moneda]
  );
  const sugerencias = useMemo(() => sugerirPresupuestos(transacciones, moneda), [transacciones, moneda]);
  const diasRestantes = estados[0]?.diasRestantes ?? new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1;

  // Formulario: `editando` = id del presupuesto, 'nuevo' o null (cerrado).
  const [editando, setEditando] = useState<string | 'nuevo' | null>(null);
  const [categoriaSel, setCategoriaSel] = useState<string>('');
  const [montoTxt, setMontoTxt] = useState('');
  const [error, setError] = useState('');

  const usados = new Set(estados.map(e => alcanceDe(e.presupuesto.categoria)));
  const opcionesCategoria = [
    ...(usados.has('global') ? [] : [{ valor: '__global__', etiqueta: tx('global') }]),
    ...categorias
      .filter(c => !usados.has(alcanceDe(c)))
      .map(c => ({ valor: c, etiqueta: traducirCategoria(c) })),
  ];

  const abrirNuevo = () => {
    setEditando('nuevo');
    setCategoriaSel(opcionesCategoria[0]?.valor ?? '');
    setMontoTxt('');
    setError('');
  };
  const abrirEditar = (e: EstadoPresupuesto) => {
    setEditando(e.presupuesto.id);
    setCategoriaSel(e.presupuesto.categoria ?? '__global__');
    setMontoTxt(String(e.presupuesto.limite));
    setError('');
  };
  const cerrar = () => { setEditando(null); setError(''); };

  const categoriaDelForm: string | null = categoriaSel === '__global__' ? null : categoriaSel;
  const sugerencia = editando === 'nuevo' && categoriaSel ? sugerenciaDe(sugerencias, categoriaDelForm) : undefined;

  const guardar = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!categoriaSel) { setError(tx('errorCategoria')); return; }
    const limite = parsearLimite(montoTxt, moneda);
    if (limite === null) { setError(tx('errorMonto')); return; }
    onGuardar({ moneda, categoria: categoriaDelForm, limite });
    cerrar();
  };

  // Si cambia la moneda (cambio de país) se cierra el formulario.
  useEffect(() => { setEditando(null); }, [moneda]);

  return (
    <div id="presupuestos" className="bg-white p-4 rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-gray-100 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <PiggyBank className="w-4 h-4 text-indigo-600 shrink-0" /> {tx('titulo')}
          </h3>
          <p data-testid="presupuestos-dias" className="text-[11px] font-bold text-slate-500 mt-0.5 pl-[22px]">
            {diasRestantes === 1 ? tx('unDiaRestante') : tx('diasRestantes', { n: diasRestantes })}
          </p>
        </div>
        {editando === null && (
          <button
            type="button"
            id="btn-nuevo-presupuesto"
            onClick={abrirNuevo}
            className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-black rounded-lg bg-[#312E81] text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3 h-3" /> {tx('nuevo')}
          </button>
        )}
      </div>

      {editando !== null && (
        <form onSubmit={guardar} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2" aria-label={tx('nuevo')}>
          <label className="block text-[9px] font-black uppercase text-slate-500">
            {tx('categoria')}
            {editando === 'nuevo' && opcionesCategoria.length === 0 ? (
              <span className="block text-[11px] font-medium normal-case text-slate-500 mt-1">{tx('todosCreados')}</span>
            ) : (
              <select
                value={categoriaSel}
                onChange={e => setCategoriaSel(e.target.value)}
                disabled={editando !== 'nuevo'}
                className="mt-1 w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 outline-none disabled:opacity-70"
              >
                {editando !== 'nuevo' && (
                  <option value={categoriaSel}>{categoriaDelForm === null ? tx('global') : traducirCategoria(categoriaDelForm)}</option>
                )}
                {editando === 'nuevo' && opcionesCategoria.map(o => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
              </select>
            )}
          </label>
          <label className="block text-[9px] font-black uppercase text-slate-500">
            {tx('limite')} ({moneda})
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={montoTxt}
              onChange={e => { setMontoTxt(e.target.value); setError(''); }}
              placeholder={tx('limitePlaceholder')}
              className="mt-1 w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-800 outline-none focus:border-indigo-400"
            />
          </label>
          {sugerencia && (
            <button
              type="button"
              onClick={() => { setMontoTxt(String(sugerencia.sugerido)); setError(''); }}
              className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-1 cursor-pointer text-left"
            >
              {(sugerencia.mesesConDatos === 1
                ? tx('sugerenciaUnMes', { monto: formatoMoneda(sugerencia.sugerido, moneda) })
                : tx('sugerencia', { monto: formatoMoneda(sugerencia.sugerido, moneda), n: sugerencia.mesesConDatos }))}
              {' · '}<span className="underline">{tx('usarSugerencia')}</span>
            </button>
          )}
          {error && <p role="alert" className="text-[11px] font-bold text-red-600">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={editando === 'nuevo' && opcionesCategoria.length === 0}
              className="flex-1 py-2 text-xs font-black rounded-lg bg-[#312E81] text-white cursor-pointer disabled:opacity-40"
            >
              {tx('guardar')}
            </button>
            <button type="button" onClick={cerrar} className="px-4 py-2 text-xs font-bold rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer">
              {tx('cancelar')}
            </button>
          </div>
        </form>
      )}

      {estados.length === 0 && editando === null && (
        <div className="text-center py-4 space-y-2">
          <p className="text-[11px] text-slate-500 font-medium">{tx('vacio')}</p>
          <button
            type="button"
            onClick={abrirNuevo}
            className="inline-flex items-center gap-1 px-3 py-2 text-[11px] font-black rounded-lg bg-[#312E81] text-white cursor-pointer"
          >
            <Plus className="w-3 h-3" /> {tx('nuevo')}
          </button>
        </div>
      )}

      <ul className="space-y-3">
        {estados.map(e => {
          const color = COLOR_NIVEL[e.nivel];
          const nombre = e.presupuesto.categoria === null ? tx('global') : traducirCategoria(e.presupuesto.categoria);
          return (
            <li key={e.presupuesto.id} data-testid="presupuesto-item" data-nivel={e.nivel} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-800 truncate">{nombre}</p>
                  {e.presupuesto.categoria === null && <p className="text-[9px] text-slate-500 font-medium">{tx('globalDesc')}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`px-1.5 py-0.5 rounded-md text-[11px] font-black ${color.fondo} ${color.texto}`}>
                    {e.porcentaje}% · {e.nivel === 'ok' ? tx('estadoOk') : e.nivel === 'riesgo' ? tx('estadoRiesgo') : tx('estadoExcedido')}
                  </span>
                  <button type="button" aria-label={`${tx('editar')} ${nombre}`} onClick={() => abrirEditar(e)} className="p-1 text-slate-500 hover:text-indigo-600 cursor-pointer">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" aria-label={`${tx('eliminar')} ${nombre}`} onClick={() => onEliminar(e.presupuesto)} className="p-1 text-slate-500 hover:text-red-600 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <BarraProgreso estado={e} />
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>{f(e.gastado)} {tx('de')} {f(e.limite)}</span>
                <span className={e.restante < 0 ? 'text-red-600 font-black' : ''}>
                  {e.restante < 0 ? tx('excedidoPor', { monto: f(-e.restante) }) : tx('restante', { monto: f(e.restante) })}
                </span>
              </div>
              {e.restante > 0 && e.disponiblePorDia > 0 && (
                <p className="text-[9px] text-slate-500 font-medium">{tx('porDia', { monto: f(e.disponiblePorDia) })}</p>
              )}
            </li>
          );
        })}
      </ul>

      {notificaciones && <PanelNotificaciones {...notificaciones} idioma={idioma} />}
    </div>
  );
};

interface BannerProps {
  presupuestos: Presupuesto[];
  transacciones: Transaccion[];
  moneda: MonedaPais;
  idioma: Idioma;
  onVer: () => void;
}

/** Banner del dashboard: aparece solo si hay presupuestos excedidos o en riesgo este mes. */
export const BannerPresupuestos: React.FC<BannerProps> = ({ presupuestos, transacciones, moneda, idioma, onVer }) => {
  const resumen = useMemo(
    () => resumenPresupuestos(estadosPresupuestos(presupuestos, transacciones, moneda)),
    [presupuestos, transacciones, moneda]
  );
  const ex = resumen.excedidos.length;
  const ri = resumen.enRiesgo.length;
  if (ex === 0 && ri === 0) return null;
  const tx = (clave: ClaveTextoPresupuesto, v?: Record<string, string | number>) => textoPresupuesto(idioma, clave, v);
  const partes = [
    ex > 0 ? tx(ex === 1 ? 'bannerExcedidos' : 'bannerExcedidosPlural', { n: ex }) : '',
    ri > 0 ? tx('bannerRiesgo', { n: ri }) : '',
  ].filter(Boolean);
  const rojo = ex > 0;
  return (
    <button
      type="button"
      id="banner-presupuestos"
      data-nivel={rojo ? 'excedido' : 'riesgo'}
      onClick={onVer}
      className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-2xl border text-left cursor-pointer ${rojo ? 'bg-red-50 border-red-200 text-red-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}
    >
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span className="flex-1 text-xs font-black">{partes.join(' · ')}</span>
      <span className="text-[11px] font-bold underline">{tx('bannerVer')}</span>
    </button>
  );
};

interface ToastsProps {
  alertas: Array<AlertaPresupuesto & { id: string }>;
  idioma: Idioma;
  hideBalances: boolean;
  traducirCategoria: (nombre: string) => string;
  onCerrar: (id: string) => void;
  /** Si es true, no se posiciona solo: va apilado bajo el aviso global. */
  embebido?: boolean;
}

/** Segundos que un aviso de presupuesto queda visible (antes 12: se acumulaban y tapaban la cabecera). */
export const SEGUNDOS_TOAST_PRESUPUESTO = 7;
const SEGUNDOS_VISIBLE = SEGUNDOS_TOAST_PRESUPUESTO;
/** Máximo de avisos de presupuesto apilados a la vez. */
export const MAX_TOASTS_PRESUPUESTO = 2;

/**
 * Agrega avisos nuevos: reemplaza el de la misma alerta (misma clave) en vez de duplicarlo
 * y deja solo los más recientes (QA M6).
 */
export const agregarToastsPresupuesto = <T extends { id: string; clave: string }>(previos: T[], nuevos: T[]): T[] => {
  const clavesNuevas = new Set(nuevos.map(n => n.clave));
  return [...previos.filter(p => !clavesNuevas.has(p.clave)), ...nuevos].slice(-MAX_TOASTS_PRESUPUESTO);
};

const ToastItem: React.FC<{ alerta: AlertaPresupuesto & { id: string }; idioma: Idioma; hideBalances: boolean; traducirCategoria: (n: string) => string; onCerrar: (id: string) => void }> = ({
  alerta, idioma, hideBalances, traducirCategoria, onCerrar,
}) => {
  useEffect(() => {
    const timer = setTimeout(() => onCerrar(alerta.id), SEGUNDOS_VISIBLE * 1000);
    return () => clearTimeout(timer);
  }, [alerta.id]);
  const cat = alerta.estado.presupuesto.categoria;
  const { titulo, detalle } = mensajeAlerta(alerta, idioma, {
    nombreCategoria: cat === null ? undefined : traducirCategoria(cat),
    ocultar: hideBalances,
  });
  const rojo = alerta.nivel === 'excedido';
  return (
    <div
      role="alert"
      data-testid="toast-presupuesto"
      data-nivel={alerta.nivel}
      className={`pointer-events-auto flex items-start gap-2 p-3 rounded-2xl border shadow-lg ${rojo ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}
    >
      <BellRing className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-black">{titulo}</p>
        <p className="text-[11px] font-medium leading-snug">{detalle}</p>
      </div>
      <button type="button" aria-label={textoPresupuesto(idioma, 'cerrar')} onClick={() => onCerrar(alerta.id)} className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

/** Avisos emergentes de presupuesto (se cierran solos a los pocos segundos o con la X). */
export const ToastsPresupuesto: React.FC<ToastsProps> = ({ alertas, idioma, hideBalances, traducirCategoria, onCerrar, embebido }) => {
  if (alertas.length === 0) return null;
  const lista = (
    <div className="w-full max-w-sm space-y-2">
      {alertas.map(a => (
        <ToastItem key={a.id} alerta={a} idioma={idioma} hideBalances={hideBalances} traducirCategoria={traducirCategoria} onCerrar={onCerrar} />
      ))}
    </div>
  );
  if (embebido) return lista;
  return (
    <div className="absolute top-3 inset-x-0 z-[10000] flex flex-col items-center gap-2 px-4 pointer-events-none">
      {lista}
    </div>
  );
};
