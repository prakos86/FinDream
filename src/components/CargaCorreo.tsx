import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Copy, ExternalLink, HelpCircle, Inbox, Mail, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import type { Transaccion, TipoMovimiento } from '../types';
import type { MarcaCorreo } from '../correoBancos';
import {
  COLECCION_CONFIG,
  COLECCION_PENDIENTES,
  COLECCION_TOKENS,
  DOC_AJUSTES,
  ajustesDesdeDoc,
  diasParaVencer,
  direccionReenvio,
  filtrarPendientesVigentes,
  generarTokenCorreo,
  tokenValido,
  type AjustesCorreo,
  type VerificacionReenvio,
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
    tuDireccion: 'Tu dirección de FinDream para reenviar',
    copiar: 'Copiar',
    copiada: 'Copiada',
    regenerar: 'Generar otra dirección',
    regenerarAviso: 'Si generas otra dirección, la anterior deja de recibir. Tendrás que actualizar el reenvío en tu correo.',
    crearDireccion: 'Crear mi dirección',
    generando: 'Creando tu dirección…',
    errorDireccion: 'No se pudo crear la dirección. Inténtalo de nuevo.',
    comoConfigurar: 'Cómo configurar el reenvío',
    ocultarPasos: 'Ocultar los pasos',
    soloBanco: 'Reenvía solo los avisos de tu banco, nunca todo tu correo.',
    desdeComputador: 'Estos ajustes son más fáciles desde un computador.',
    verificacionTitulo: 'Gmail te envió una verificación',
    verificacionCodigo: 'Código',
    confirmarReenvio: 'Confirmar reenvío',
    revisarVerificacion: 'Ya lo pedí: revisar si llegó',
    ultimoAviso: 'Último correo recibido',
    proveedores: { gmail: 'Gmail', outlook: 'Outlook', apple: 'Apple Mail (iCloud)' } as Record<string, string>,
    pasos: {
      gmail: [
        'Copia tu dirección de FinDream.',
        'En Gmail, desde un computador: Configuración (engranaje) > Ver toda la configuración > Reenvío y correo POP/IMAP > Añadir una dirección de reenvío. Pega tu dirección y acepta.',
        'Gmail envía una verificación a esa dirección. Cuando llegue, aquí aparecerá el código o el botón «Confirmar reenvío».',
        'Crea un filtro: en el buscador de Gmail, abre las opciones de búsqueda, escribe el remitente de tu banco (por ejemplo, el correo de alertas) y elige «Crear filtro».',
        'Marca «Reenviarlo a:» y elige tu dirección de FinDream. Guarda el filtro.',
        'Haz una compra o transferencia de prueba: el aviso aparecerá en «Por confirmar».',
      ],
      outlook: [
        'Copia tu dirección de FinDream.',
        'En Outlook.com: Configuración > Correo > Reenvío. Activa el reenvío, pega tu dirección y decide si conservas una copia. Guarda.',
        'Para reenviar solo los avisos del banco, crea una regla: Configuración > Correo > Reglas > Agregar nueva regla, condición «De» con el remitente de tu banco y acción «Redirigir a» tu dirección de FinDream.',
        'Haz una compra o transferencia de prueba: el aviso aparecerá en «Por confirmar».',
      ],
      apple: [
        'Copia tu dirección de FinDream.',
        'En iCloud.com, abre Mail > Configuración (engranaje) > Reglas > Añadir regla.',
        'Condición: «Si un mensaje es de» y el remitente de tu banco. Acción: «Reenviar a» tu dirección de FinDream. Guarda.',
        'En el iPhone no se pueden crear reglas de iCloud Mail; hazlo desde iCloud.com en un computador.',
        'Haz una compra o transferencia de prueba: el aviso aparecerá en «Por confirmar».',
      ],
    } as Record<string, string[]>,
    venceEn: 'Se borra en',
    dias: 'días',
    dia: 'día',
    notaVencimiento: 'Los avisos sin revisar se borran a los 30 días.',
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
    tuDireccion: 'Your FinDream forwarding address',
    copiar: 'Copy',
    copiada: 'Copied',
    regenerar: 'Generate a new address',
    regenerarAviso: 'If you generate a new address, the old one stops receiving. You will need to update forwarding in your email.',
    crearDireccion: 'Create my address',
    generando: 'Creating your address…',
    errorDireccion: 'The address could not be created. Please try again.',
    comoConfigurar: 'How to set up forwarding',
    ocultarPasos: 'Hide the steps',
    soloBanco: 'Forward only your bank alerts, never all your email.',
    desdeComputador: 'These settings are easier from a computer.',
    verificacionTitulo: 'Gmail sent you a verification',
    verificacionCodigo: 'Code',
    confirmarReenvio: 'Confirm forwarding',
    revisarVerificacion: 'I requested it: check if it arrived',
    ultimoAviso: 'Last email received',
    proveedores: { gmail: 'Gmail', outlook: 'Outlook', apple: 'Apple Mail (iCloud)' } as Record<string, string>,
    pasos: {
      gmail: [
        'Copy your FinDream address.',
        'In Gmail on a computer: Settings (gear) > See all settings > Forwarding and POP/IMAP > Add a forwarding address. Paste your address and accept.',
        'Gmail sends a verification to that address. When it arrives, the code or the “Confirm forwarding” button will appear here.',
        'Create a filter: in the Gmail search bar, open search options, type your bank sender (for example, its alerts address) and choose “Create filter”.',
        'Check “Forward it to:” and pick your FinDream address. Save the filter.',
        'Make a test purchase or transfer: the alert will appear in “To confirm”.',
      ],
      outlook: [
        'Copy your FinDream address.',
        'In Outlook.com: Settings > Mail > Forwarding. Turn on forwarding, paste your address and choose whether to keep a copy. Save.',
        'To forward only bank alerts, create a rule: Settings > Mail > Rules > Add new rule, condition “From” with your bank sender and action “Redirect to” your FinDream address.',
        'Make a test purchase or transfer: the alert will appear in “To confirm”.',
      ],
      apple: [
        'Copy your FinDream address.',
        'On iCloud.com, open Mail > Settings (gear) > Rules > Add a rule.',
        'Condition: “If a message is from” your bank sender. Action: “Forward to” your FinDream address. Save.',
        'iCloud Mail rules cannot be created on iPhone; use iCloud.com on a computer.',
        'Make a test purchase or transfer: the alert will appear in “To confirm”.',
      ],
    } as Record<string, string[]>,
    venceEn: 'Removed in',
    dias: 'days',
    dia: 'day',
    notaVencimiento: 'Unreviewed alerts are removed after 30 days.',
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

export const leerAjustesCorreo = async (uid: string): Promise<AjustesCorreo> => {
  const { db, doc, getDoc } = await fs();
  const s = await getDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES));
  return ajustesDesdeDoc(s.exists() ? (s.data() as Record<string, unknown>) : null);
};

/** Guarda solo «activa» (y la fecha). No pisa el token ni lo que escribe el worker. */
export const guardarAjustesCorreo = async (uid: string, activa: boolean): Promise<void> => {
  const { db, doc, setDoc, serverTimestamp } = await fs();
  await setDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES), { activa, actualizadaEn: serverTimestamp() }, { merge: true });
};

/**
 * Crea una dirección de reenvío nueva: registra correoTokens/{token} = { uid }, guarda el token en los ajustes y,
 * si había otra dirección, borra su registro para que deje de recibir. Devuelve el token nuevo.
 */
export const generarDireccionCorreo = async (uid: string, tokenAnterior?: string): Promise<string> => {
  const { db, doc, setDoc, deleteDoc, serverTimestamp } = await fs();
  let token = '';
  for (let intento = 0; intento < 3 && !token; intento++) {
    const candidato = generarTokenCorreo();
    try {
      // Las reglas no permiten modificar un token existente: si ya existiera, falla y se prueba otro.
      await setDoc(doc(db, COLECCION_TOKENS, candidato), { uid, creadoEn: serverTimestamp() });
      token = candidato;
    } catch (e) {
      if (intento === 2) throw e;
    }
  }
  await setDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES), { token, actualizadaEn: serverTimestamp() }, { merge: true });
  if (tokenAnterior && tokenAnterior !== token) {
    try { await deleteDoc(doc(db, COLECCION_TOKENS, tokenAnterior)); } catch { /* el worker igual rechaza la dirección vieja */ }
  }
  return token;
};

export const leerPendientesCorreo = async (uid: string): Promise<PendienteCorreo[]> => {
  const { db, collection, getDocs } = await fs();
  const snap = await getDocs(collection(db, 'users', uid, COLECCION_PENDIENTES));
  const lista: PendienteCorreo[] = [];
  snap.forEach(d => {
    const p = pendienteDesdeDoc(d.id, d.data() as Record<string, unknown>);
    if (p) lista.push(p);
  });
  // Los pendientes sin revisar vencen a los 30 días: no se muestran.
  return ordenarPendientes(filtrarPendientesVigentes(lista));
};

export const borrarPendienteCorreo = async (uid: string, id: string): Promise<void> => {
  const { db, doc, deleteDoc } = await fs();
  await deleteDoc(doc(db, 'users', uid, COLECCION_PENDIENTES, id));
};

/** Borra la bandeja y la preferencia (al borrar los datos o la cuenta). Los errores no detienen el borrado principal. */
export const borrarDatosCorreo = async (uid: string): Promise<void> => {
  try {
    const { db, doc, collection, getDoc, getDocs, deleteDoc, writeBatch } = await fs();
    const snap = await getDocs(collection(db, 'users', uid, COLECCION_PENDIENTES));
    const lote = writeBatch(db);
    snap.forEach(d => lote.delete(d.ref));
    await lote.commit();
    try {
      const ajustes = await getDoc(doc(db, 'users', uid, COLECCION_CONFIG, DOC_AJUSTES));
      const token = ajustes.exists() ? (ajustes.data() as Record<string, unknown>).token : undefined;
      if (tokenValido(token)) await deleteDoc(doc(db, COLECCION_TOKENS, token));
    } catch { /* sin dirección */ }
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
  /** Token de la dirección de reenvío u-<token>@findream.app, si ya se generó. */
  token?: string;
  verificacion?: VerificacionReenvio;
  ultimoCorreoEn?: string;
  generandoDireccion: boolean;
  /** Genera una dirección nueva (la anterior deja de recibir). */
  regenerarDireccion: () => Promise<boolean>;
  /** Vuelve a leer los ajustes (p. ej. para ver si llegó la verificación de Gmail). */
  recargarAjustes: () => Promise<void>;
}

export const useCargaCorreo = (uid: string | null): EstadoCargaCorreo => {
  const [ajustes, setAjustes] = useState<AjustesCorreo>({ activa: false });
  const [cargandoAjustes, setCargandoAjustes] = useState(false);
  const [pendientes, setPendientes] = useState<PendienteCorreo[]>([]);
  const [cargandoPendientes, setCargandoPendientes] = useState(false);
  const [errorPendientes, setErrorPendientes] = useState(false);
  const [generandoDireccion, setGenerandoDireccion] = useState(false);
  const activa = ajustes.activa;

  const recargarAjustes = useCallback(async () => {
    if (!uid) return;
    try {
      setAjustes(await leerAjustesCorreo(uid));
    } catch { /* se conserva lo último leído */ }
  }, [uid]);

  useEffect(() => {
    let vivo = true;
    setAjustes({ activa: false });
    setPendientes([]);
    if (!uid) return;
    setCargandoAjustes(true);
    leerAjustesCorreo(uid)
      .then(v => { if (vivo) setAjustes(v); })
      .catch(() => { if (vivo) setAjustes({ activa: false }); })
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

  const regenerarDireccion = useCallback(async () => {
    if (!uid) return false;
    setGenerandoDireccion(true);
    try {
      const token = await generarDireccionCorreo(uid, ajustes.token);
      setAjustes(a => ({ ...a, token, verificacion: undefined }));
      return true;
    } catch {
      return false;
    } finally {
      setGenerandoDireccion(false);
    }
  }, [uid, ajustes.token]);

  const cambiarActiva = useCallback(async (v: boolean) => {
    if (!uid) return false;
    const antes = ajustes;
    setAjustes(a => ({ ...a, activa: v }));
    try {
      await guardarAjustesCorreo(uid, v);
      // Al activar por primera vez se crea la dirección personal de reenvío.
      if (v && !antes.token) {
        setGenerandoDireccion(true);
        try {
          const token = await generarDireccionCorreo(uid);
          setAjustes(a => ({ ...a, token }));
        } finally {
          setGenerandoDireccion(false);
        }
      }
      return true;
    } catch {
      setAjustes(antes);
      return false;
    }
  }, [uid, ajustes]);

  const quitar = useCallback(async (id: string) => {
    if (!uid) return;
    await borrarPendienteCorreo(uid, id);
    setPendientes(lista => lista.filter(p => p.id !== id));
  }, [uid]);

  return {
    activa, cargandoAjustes, cambiarActiva, pendientes, cargandoPendientes, errorPendientes, recargar, quitar,
    token: ajustes.token, verificacion: ajustes.verificacion, ultimoCorreoEn: ajustes.ultimoCorreoEn,
    generandoDireccion, regenerarDireccion, recargarAjustes,
  };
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
      {activa && <AsistenteReenvio idioma={idioma} estado={estado} onAbrirBandeja={onAbrirBandeja} />}
      {error && <p role="alert" className="text-xs font-bold text-rose-700">{t.errorGuardar}</p>}
    </div>
  );
};


// ---- Dirección de reenvío y asistente ----------------------------------------------------------

type Proveedor = 'gmail' | 'outlook' | 'apple';

const copiarTexto = async (texto: string): Promise<boolean> => {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) { await navigator.clipboard.writeText(texto); return true; }
  } catch { /* se intenta con el método antiguo */ }
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
};

export const AsistenteReenvio: React.FC<{ idioma: Idioma; estado: EstadoCargaCorreo; onAbrirBandeja: () => void }> = ({ idioma, estado, onAbrirBandeja }) => {
  const t = textosCargaCorreo(idioma);
  const [copiada, setCopiada] = useState(false);
  const [pasos, setPasos] = useState(false);
  const [proveedor, setProveedor] = useState<Proveedor>('gmail');
  const [confirmarRegenerar, setConfirmarRegenerar] = useState(false);
  const [error, setError] = useState(false);
  const direccion = estado.token ? direccionReenvio(estado.token) : '';

  const copiar = async () => {
    if (!direccion) return;
    if (await copiarTexto(direccion)) { setCopiada(true); setTimeout(() => setCopiada(false), 2000); }
  };
  const regenerar = async () => {
    setError(false);
    const ok = await estado.regenerarDireccion();
    setConfirmarRegenerar(false);
    if (!ok) setError(true);
  };

  return (
    <div className="space-y-3" data-testid="asistente-reenvio">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
        <p className="text-[11px] font-black text-slate-700 uppercase tracking-wider">{t.tuDireccion}</p>
        {direccion ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <code data-testid="direccion-reenvio" className="flex-1 min-w-0 break-all rounded-lg bg-white border border-slate-200 px-2 py-2 text-xs font-bold text-slate-800 select-all">{direccion}</code>
            <button type="button" onClick={copiar} data-testid="copiar-direccion"
              className="min-h-[40px] px-3 rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1">
              {copiada ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copiada ? t.copiada : t.copiar}
            </button>
          </div>
        ) : (
          <button type="button" disabled={estado.generandoDireccion} onClick={regenerar} data-testid="crear-direccion"
            className="w-full min-h-[40px] rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer disabled:opacity-50">
            {estado.generandoDireccion ? t.generando : t.crearDireccion}
          </button>
        )}
        {direccion && !confirmarRegenerar && (
          <button type="button" onClick={() => setConfirmarRegenerar(true)} className="text-[11px] font-bold text-slate-600 underline cursor-pointer flex items-center gap-1">
            <RefreshCw className="w-3 h-3" aria-hidden="true" />{t.regenerar}
          </button>
        )}
        {confirmarRegenerar && (
          <div className="space-y-2">
            <p className="text-[11px] text-amber-800">{t.regenerarAviso}</p>
            <div className="flex gap-2">
              <button type="button" disabled={estado.generandoDireccion} onClick={regenerar} className="min-h-[36px] px-3 rounded-xl bg-amber-600 text-white text-xs font-black cursor-pointer disabled:opacity-50">{t.regenerar}</button>
              <button type="button" onClick={() => setConfirmarRegenerar(false)} className="min-h-[36px] px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer">{t.cancelar}</button>
            </div>
          </div>
        )}
        {estado.ultimoCorreoEn && (
          <p className="text-[11px] text-slate-500">{t.ultimoAviso}: {estado.ultimoCorreoEn.slice(0, 10)}</p>
        )}
      </div>

      {estado.verificacion && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 space-y-2" data-testid="verificacion-gmail">
          <p className="text-xs font-black text-sky-900">{t.verificacionTitulo}</p>
          {estado.verificacion.codigo && (
            <p className="text-xs text-sky-900">{t.verificacionCodigo}: <code className="font-black select-all">{estado.verificacion.codigo}</code></p>
          )}
          {estado.verificacion.enlace && (
            <a href={estado.verificacion.enlace} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl bg-sky-700 text-white text-xs font-black">
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />{t.confirmarReenvio}
            </a>
          )}
        </div>
      )}

      <button type="button" onClick={() => { setPasos(v => !v); if (!pasos) void estado.recargarAjustes(); }} aria-expanded={pasos}
        className="w-full min-h-[40px] rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer">
        {pasos ? t.ocultarPasos : t.comoConfigurar}
      </button>
      {pasos && (
        <div className="space-y-2" data-testid="pasos-reenvio">
          <div className="flex gap-1" role="tablist">
            {(['gmail', 'outlook', 'apple'] as Proveedor[]).map(pv => (
              <button key={pv} type="button" role="tab" aria-selected={proveedor === pv} onClick={() => setProveedor(pv)}
                className={'flex-1 min-h-[36px] rounded-lg border text-[11px] font-black cursor-pointer ' + (proveedor === pv ? 'bg-[#00796B] text-white border-[#00796B]' : 'bg-white text-slate-700 border-slate-200')}>
                {t.proveedores[pv]}
              </button>
            ))}
          </div>
          <p className="text-[11px] font-semibold text-slate-700">{t.soloBanco}</p>
          <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700">
            {t.pasos[proveedor].map((paso, i) => <li key={i}>{paso}</li>)}
          </ol>
          <p className="text-[11px] text-slate-500">{t.desdeComputador}</p>
          {proveedor === 'gmail' && !estado.verificacion && (
            <button type="button" onClick={() => void estado.recargarAjustes()} className="text-[11px] font-bold text-[#00796B] underline cursor-pointer">{t.revisarVerificacion}</button>
          )}
        </div>
      )}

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
      {error && <p role="alert" className="text-xs font-bold text-rose-700">{t.errorDireccion}</p>}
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
        <p className="text-[11px] text-slate-500" data-testid="nota-vencimiento">{t.notaVencimiento}</p>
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
            const dias = diasParaVencer(p);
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
                      {dias <= 7 && <span className="text-slate-400"> · {t.venceEn} {dias} {dias === 1 ? t.dia : t.dias}</span>}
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
