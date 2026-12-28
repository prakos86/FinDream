import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { fechaLegible, localeFechas } from '../fechas';
import { traducirCategoria } from '../etiquetas';
import { textosLegalesUi } from '../legal/uiTextos';
import { rutaPrivacidad } from '../legal/rutas';
import { CORREO_CONSENT_VERSION } from '../legal/versiones';
import { guardarConsentimientoFuncion } from '../legal/consentimiento';
import { useDialogoAccesible } from './useDialogoAccesible';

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
    errorCopiar: 'No se pudo copiar. Mantén pulsada la dirección para copiarla.',
    privacidad: 'Esta dirección es solo tuya. Solo llegan los correos que decidas reenviar, idealmente los avisos de tu banco. Los leemos con plantillas, sin inteligencia artificial, y no guardamos el correo original. De cada aviso guardamos los datos del movimiento: monto, fecha, comercio y, si el aviso los trae, los últimos 4 dígitos de la tarjeta o cuenta. Si no podemos leer un aviso que parece financiero, además guardamos su formato anonimizado (montos, fechas, nombres y números reemplazados) para mejorar la lectura. Los avisos que no revises se borran a los 30 días. Los correos pasan por Cloudflare, que los recibe en tu dirección de FinDream. Puedes apagar la función cuando quieras.',
    apagadaRecordatorio: 'Recuerda quitar en tu correo el filtro o la regla que reenvía los avisos a FinDream. Mientras la función esté apagada, lo que llegue se descarta.',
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
    verificacionInstruccion: 'Vuelve a Gmail > Configuración > Reenvío y correo POP/IMAP y escribe este código donde Gmail lo pide. Si prefieres, pulsa «Confirmar reenvío» para abrir el enlace de verificación de Gmail.',
    verificacionInstruccionSinCodigo: 'Pulsa «Confirmar reenvío» para abrir el enlace de verificación de Gmail y acepta el reenvío.',
    copiarCodigo: 'Copiar código',
    codigoCopiado: 'Código copiado',
    errorCopiarCodigo: 'No se pudo copiar. Mantén pulsado el código para copiarlo.',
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
        'No actives el reenvío general de Outlook, porque reenviaría todo tu correo.',
        'Crea una regla para reenviar solo los avisos del banco: Configuración > Correo > Reglas > Agregar nueva regla. Condición «De» con el remitente de tu banco y acción «Redirigir a» tu dirección de FinDream. Guarda.',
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
    reintentar: 'Reintentar',
    ingresarMonto: 'Ingresar monto en',
    descartado: 'Aviso descartado',
    deshacer: 'Deshacer',
    otroPais: 'Tienes avisos de',
    otroPaisFin: 'en el otro país. Cambia de país para verlos.',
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
    errorCopiar: 'Could not copy. Press and hold the address to copy it.',
    privacidad: 'This address is only yours. It only receives the emails you choose to forward, ideally your bank alerts. We read them with templates, without artificial intelligence, and we do not store the original email. For each alert we store the transaction details: amount, date, merchant and, if the alert includes them, the last 4 digits of the card or account. If we cannot read an alert that looks financial, we also store its anonymized format (amounts, dates, names and numbers replaced) to improve reading. Alerts you do not review are deleted after 30 days. Emails go through Cloudflare, which receives them at your FinDream address. You can turn this feature off at any time.',
    apagadaRecordatorio: 'Remember to remove the filter or rule in your email that forwards alerts to FinDream. While this feature is off, anything that arrives is discarded.',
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
    verificacionInstruccion: 'Go back to Gmail > Settings > Forwarding and POP/IMAP and enter this code where Gmail asks for it. Or tap “Confirm forwarding” to open the Gmail verification link.',
    verificacionInstruccionSinCodigo: 'Tap “Confirm forwarding” to open the Gmail verification link and accept forwarding.',
    copiarCodigo: 'Copy code',
    codigoCopiado: 'Code copied',
    errorCopiarCodigo: 'Could not copy. Press and hold the code to copy it.',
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
        'Do not turn on Outlook’s general forwarding, because it would forward all your email.',
        'Create a rule to forward only bank alerts: Settings > Mail > Rules > Add new rule. Condition “From” with your bank sender and action “Redirect to” your FinDream address. Save.',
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
    reintentar: 'Try again',
    ingresarMonto: 'Enter amount in',
    descartado: 'Alert discarded',
    deshacer: 'Undo',
    otroPais: 'You have alerts from',
    otroPaisFin: 'in your other country. Switch country to see them.',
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

/**
 * Fecha visible de la carga desde el correo (QA PR #59): un instante ISO con hora (ultimoCorreoEn, recibidoEn)
 * se muestra en el día LOCAL del usuario (a las 10:25 PM del 17 en Bogotá ya es 18 en UTC). Una fecha sola
 * YYYY-MM-DD (p.fecha) se lee como día local, sin correrse.
 */
export const fechaCorreoVisible = (valor: string, idioma: Idioma): string => {
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(valor)) return fechaLegible(valor, idioma);
  const d = new Date(valor);
  if (isNaN(d.getTime())) return fechaLegible(valor, idioma);
  return d.toLocaleDateString(localeFechas(idioma), { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Foco visible con teclado (B5). */
const FOCO = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00796B] focus-visible:ring-offset-2';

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
  pais?: Pais;
  conSesion: boolean;
  estado: EstadoCargaCorreo;
  onAbrirBandeja: () => void;
}

export const SeccionCargaCorreo: React.FC<SeccionProps> = ({ idioma, pais, conSesion, estado, onAbrirBandeja }) => {
  const t = textosCargaCorreo(idioma);
  const tLegal = textosLegalesUi(idioma);
  const [error, setError] = useState(false);
  const [apagadaAhora, setApagadaAhora] = useState(false);
  const [pedirAuthCorreo, setPedirAuthCorreo] = useState(false);
  const [authCorreoMarcada, setAuthCorreoMarcada] = useState(false);
  const cancelarAuthCorreo = useCallback(() => setPedirAuthCorreo(false), []);
  const dialogoCorreoRef = useDialogoAccesible(pedirAuthCorreo, cancelarAuthCorreo);
  const activa = conSesion && estado.activa;
  const uidActual = async () => {
    try {
      const { auth } = await import('../firebase');
      return auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser.uid : null;
    } catch { return null; }
  };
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
          onClick={async () => {
            setError(false);
            if (!activa) {
              setAuthCorreoMarcada(false);
              setPedirAuthCorreo(true);
              return;
            }
            const ok = await estado.cambiarActiva(false);
            if (!ok) setError(true);
            else {
              setApagadaAhora(Boolean(estado.token));
              const uid = await uidActual();
              if (uid) {
                try { await guardarConsentimientoFuncion({ uid, tipo: 'correoBancario', granted: false, version: CORREO_CONSENT_VERSION }); } catch { /* la función ya quedó apagada */ }
              }
            }
          }}
          className={`relative shrink-0 w-14 min-h-[44px] flex items-center justify-center rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${FOCO}`}
        >
          <span aria-hidden="true" className={`relative block w-12 h-7 rounded-full transition ${activa ? 'bg-[#00796B]' : 'bg-slate-300'}`}>
            <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${activa ? 'left-6' : 'left-1'}`} />
          </span>
        </button>
      </div>
      <p className="text-xs text-slate-600">{!conSesion ? t.necesitaSesion : activa ? t.encendida : t.apagada}</p>
      {activa && <AsistenteReenvio idioma={idioma} estado={estado} onAbrirBandeja={onAbrirBandeja} pais={pais} />}
      {!activa && apagadaAhora && conSesion && (
        <p role="status" data-testid="recordatorio-apagar" className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{t.apagadaRecordatorio}</p>
      )}
      {error && <p role="alert" className="text-xs font-bold text-rose-700">{t.errorGuardar}</p>}
      {pedirAuthCorreo && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60" data-testid="autorizacion-correo">
          <div
            ref={dialogoCorreoRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="autorizacion-correo-titulo"
            tabIndex={-1}
            className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-2xl space-y-3 outline-none"
          >
            <h4 id="autorizacion-correo-titulo" className="text-sm font-black text-slate-900">{tLegal.correoTitulo}</h4>
            <p className="text-xs text-slate-700 leading-relaxed">{tLegal.correoTexto.replace(/`/g, '')}</p>
            <label className="flex items-start gap-2 min-h-[44px] py-2 text-[11px] text-slate-700 font-medium cursor-pointer">
              <input type="checkbox" data-testid="casilla-correo" checked={authCorreoMarcada} onChange={e => setAuthCorreoMarcada(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0" />
              <span>
                {tLegal.correoCasillaAntes}
                <a href={rutaPrivacidad(idioma)} target="_blank" rel="noopener noreferrer" className="font-bold text-teal-800 underline">{tLegal.privacidad}</a>
                {tLegal.correoCasillaDespues}
              </span>
            </label>
            {!authCorreoMarcada && <p className="text-[11px] font-bold text-slate-700">{tLegal.correoMarcaCasilla}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={cancelarAuthCorreo} className="flex-1 min-h-[44px] py-2.5 bg-slate-100 text-slate-800 text-xs font-bold rounded-xl cursor-pointer">{tLegal.correoCancelar}</button>
              <button type="button" disabled={!authCorreoMarcada} data-testid="activar-correo" onClick={async () => {
                if (!authCorreoMarcada) return;
                const ok = await estado.cambiarActiva(true);
                if (!ok) setError(true);
                else {
                  const uid = await uidActual();
                  if (uid) {
                    try { await guardarConsentimientoFuncion({ uid, tipo: 'correoBancario', granted: true, version: CORREO_CONSENT_VERSION }); } catch { /* la dirección igual se crea */ }
                  }
                }
                setPedirAuthCorreo(false);
              }} className="flex-1 min-h-[44px] py-2.5 bg-[#00796B] text-white text-xs font-black rounded-xl cursor-pointer disabled:bg-slate-300 disabled:text-slate-700 disabled:cursor-not-allowed">{tLegal.correoActivar}</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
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

export const AsistenteReenvio: React.FC<{ idioma: Idioma; pais?: Pais; estado: EstadoCargaCorreo; onAbrirBandeja: () => void }> = ({ idioma, pais, estado, onAbrirBandeja }) => {
  const t = textosCargaCorreo(idioma);
  const [copiada, setCopiada] = useState(false);
  const [falloCopiar, setFalloCopiar] = useState(false);
  const [codigoCopiado, setCodigoCopiado] = useState(false);
  const [falloCopiarCodigo, setFalloCopiarCodigo] = useState(false);
  const [pasos, setPasos] = useState(false);
  const [proveedor, setProveedor] = useState<Proveedor>('gmail');
  const [confirmarRegenerar, setConfirmarRegenerar] = useState(false);
  const [error, setError] = useState(false);
  const direccion = estado.token ? direccionReenvio(estado.token) : '';

  const copiar = async () => {
    if (!direccion) return;
    setFalloCopiar(false);
    if (await copiarTexto(direccion)) { setCopiada(true); setTimeout(() => setCopiada(false), 2000); }
    else setFalloCopiar(true);
  };
  const copiarCodigo = async () => {
    const codigo = estado.verificacion?.codigo;
    if (!codigo) return;
    setFalloCopiarCodigo(false);
    if (await copiarTexto(codigo)) { setCodigoCopiado(true); setTimeout(() => setCodigoCopiado(false), 2000); }
    else setFalloCopiarCodigo(true);
  };
  const pendientesPais = pais ? estado.pendientes.filter(p => p.pais === pais).length : estado.pendientes.length;
  const pendientesOtroPais = estado.pendientes.length - pendientesPais;
  const corte = direccion.indexOf('@');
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
          <>
          <div className="flex flex-col gap-2">
            <code data-testid="direccion-reenvio" className="block rounded-lg bg-white border border-slate-200 px-2 py-2 text-xs font-bold text-slate-800 select-all">
              <span className="whitespace-nowrap">{direccion.slice(0, corte)}</span><wbr /><span className="whitespace-nowrap">{direccion.slice(corte)}</span>
            </code>
            <button type="button" onClick={copiar} data-testid="copiar-direccion"
              className={`self-start min-h-[44px] px-4 rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1 ${FOCO}`}>
              {copiada ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copiada ? t.copiada : t.copiar}
            </button>
            <span className="sr-only" aria-live="polite">{copiada ? t.copiada : ''}</span>
            {falloCopiar && <p role="alert" className="text-[11px] font-bold text-rose-700">{t.errorCopiar}</p>}
          </div>
          <p data-testid="privacidad-correo" className="text-[11px] leading-relaxed text-slate-600">{t.privacidad}</p>
          </>
        ) : (
          <button type="button" disabled={estado.generandoDireccion} onClick={regenerar} data-testid="crear-direccion"
            className={`w-full min-h-[44px] rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer disabled:opacity-50 ${FOCO}`}>
            {estado.generandoDireccion ? t.generando : t.crearDireccion}
          </button>
        )}
        {!direccion && <p data-testid="privacidad-correo" className="text-[11px] leading-relaxed text-slate-600">{t.privacidad}</p>}
        {direccion && !confirmarRegenerar && (
          <button type="button" onClick={() => setConfirmarRegenerar(true)} className={`min-h-[44px] px-1 text-xs font-bold text-slate-700 underline cursor-pointer flex items-center gap-1 rounded ${FOCO}`}>
            <RefreshCw className="w-3 h-3" aria-hidden="true" />{t.regenerar}
          </button>
        )}
        {confirmarRegenerar && (
          <div className="space-y-2">
            <p className="text-[11px] text-amber-800">{t.regenerarAviso}</p>
            <div className="flex gap-2">
              <button type="button" disabled={estado.generandoDireccion} onClick={regenerar} className={`min-h-[44px] px-3 rounded-xl bg-amber-700 text-white text-xs font-black cursor-pointer disabled:opacity-50 ${FOCO}`}>{t.regenerar}</button>
              <button type="button" onClick={() => setConfirmarRegenerar(false)} className={`min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer ${FOCO}`}>{t.cancelar}</button>
            </div>
          </div>
        )}
        {estado.ultimoCorreoEn && (
          <p className="text-[11px] text-slate-500">{t.ultimoAviso}: {fechaCorreoVisible(estado.ultimoCorreoEn, idioma)}</p>
        )}
      </div>

      {estado.verificacion && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 space-y-2" data-testid="verificacion-gmail">
          <p className="text-xs font-black text-sky-900">{t.verificacionTitulo}</p>
          <p className="text-xs text-sky-900">{estado.verificacion.codigo ? t.verificacionInstruccion : t.verificacionInstruccionSinCodigo}</p>
          {estado.verificacion.codigo && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-sky-900">{t.verificacionCodigo}: <code className="text-sm font-black select-all tracking-wider">{estado.verificacion.codigo}</code></p>
              <button type="button" onClick={copiarCodigo} data-testid="copiar-codigo"
                className={`min-h-[44px] px-3 rounded-xl border border-sky-300 bg-white text-sky-900 text-xs font-black cursor-pointer flex items-center gap-1 ${FOCO}`}>
                {codigoCopiado ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                {codigoCopiado ? t.codigoCopiado : t.copiarCodigo}
              </button>
              <span className="sr-only" aria-live="polite">{codigoCopiado ? t.codigoCopiado : ''}</span>
            </div>
          )}
          {falloCopiarCodigo && <p role="alert" className="text-[11px] font-bold text-rose-700">{t.errorCopiarCodigo}</p>}
          {estado.verificacion.enlace && (
            <a href={estado.verificacion.enlace} target="_blank" rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl bg-sky-700 text-white text-xs font-black ${FOCO}`}>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />{t.confirmarReenvio}
            </a>
          )}
        </div>
      )}

      <button type="button" onClick={() => { setPasos(v => !v); if (!pasos) void estado.recargarAjustes(); }} aria-expanded={pasos}
        className={`w-full min-h-[44px] rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer ${FOCO}`}>
        {pasos ? t.ocultarPasos : t.comoConfigurar}
      </button>
      {pasos && (
        <div className="space-y-2" data-testid="pasos-reenvio">
          <div className="flex gap-1" role="tablist">
            {(['gmail', 'outlook', 'apple'] as Proveedor[]).map(pv => (
              <button key={pv} type="button" role="tab" aria-selected={proveedor === pv} onClick={() => setProveedor(pv)}
                className={'flex-1 min-h-[44px] rounded-lg border text-[11px] font-black cursor-pointer ' + FOCO + ' ' + (proveedor === pv ? 'bg-[#00796B] text-white border-[#00796B]' : 'bg-white text-slate-700 border-slate-200')}>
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
            <button type="button" onClick={() => void estado.recargarAjustes()} className={`min-h-[44px] text-[11px] font-bold text-[#00796B] underline cursor-pointer rounded ${FOCO}`}>{t.revisarVerificacion}</button>
          )}
        </div>
      )}

      <button
        type="button"
        data-testid="abrir-por-confirmar"
        onClick={onAbrirBandeja}
        className={`w-full min-h-[44px] py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-black text-xs rounded-xl cursor-pointer transition flex items-center justify-center gap-1.5 ${FOCO}`}
      >
        <Inbox className="w-4 h-4" aria-hidden="true" />
        <span>{t.verBandeja}</span>
        {pendientesPais > 0 && (
          <span className="ml-1 rounded-full bg-[#00796B] text-white text-[10px] px-1.5 py-0.5">{pendientesPais}</span>
        )}
      </button>
      {pendientesOtroPais > 0 && pais && (
        <p className="text-[11px] text-slate-600" data-testid="pendientes-otro-pais">{t.otroPais} {pais === 'CO' ? 'Chile' : 'Colombia'} {t.otroPaisFin} ({pendientesOtroPais})</p>
      )}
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
  // B3: al descartar, el aviso se oculta y se borra unos segundos después, para poder deshacer.
  const [descartados, setDescartados] = useState<string[]>([]);
  const temporizadores = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const quitarRef = useRef(estado.quitar);
  quitarRef.current = estado.quitar;
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;

  useEffect(() => { if (abierta) { setEditando(null); setForm(null); setError(null); void estado.recargar(); } }, [abierta]);

  const borrarDefinitivo = useCallback((id: string) => {
    const tm = temporizadores.current.get(id);
    if (tm) clearTimeout(tm);
    temporizadores.current.delete(id);
    void quitarRef.current(id)
      .then(() => setDescartados(d => d.filter(x => x !== id)))
      .catch(() => setDescartados(d => d.filter(x => x !== id)));
  }, []);
  const borrarTodosLosDescartados = useCallback(() => {
    for (const id of Array.from(temporizadores.current.keys())) borrarDefinitivo(id);
  }, [borrarDefinitivo]);
  useEffect(() => { if (!abierta) borrarTodosLosDescartados(); }, [abierta, borrarTodosLosDescartados]);
  useEffect(() => () => { for (const id of Array.from(temporizadores.current.keys())) { clearTimeout(temporizadores.current.get(id)); void quitarRef.current(id).catch(() => {}); } }, []);

  // B4: Esc cierra la bandeja y el foco entra al abrirla; al cerrar vuelve a donde estaba.
  useEffect(() => {
    if (!abierta) return;
    const previo = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    botonCerrar.current?.focus();
    const alPulsar = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onCerrarRef.current(); } };
    document.addEventListener('keydown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      if (previo && typeof previo.focus === 'function' && document.contains(previo)) previo.focus();
    };
  }, [abierta]);

  const visibles = useMemo(() => estado.pendientes.filter(p => p.pais === pais && !descartados.includes(p.id)), [estado.pendientes, pais, descartados]);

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

  const descartar = (p: PendienteCorreo) => {
    setError(null);
    if (editando === p.id) { setEditando(null); setForm(null); }
    setDescartados(d => (d.includes(p.id) ? d : [...d, p.id]));
    const previo = temporizadores.current.get(p.id);
    if (previo) clearTimeout(previo);
    temporizadores.current.set(p.id, setTimeout(() => borrarDefinitivo(p.id), 7000));
  };
  const deshacerDescarte = () => {
    for (const tm of temporizadores.current.values()) clearTimeout(tm);
    temporizadores.current.clear();
    setDescartados([]);
  };

  const contenido = (
    <div className={`fixed inset-0 z-[195] flex items-end sm:items-center justify-center bg-slate-900/50`} role="dialog" aria-modal="true" aria-label={t.bandeja} data-testid="bandeja-por-confirmar">
      <div className={`w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-xl p-4 space-y-3`}>
        <div className={`flex items-center justify-between gap-2`}>
          <h2 className={`flex items-center gap-2 text-sm font-black text-slate-800 uppercase tracking-wider`}>
            <Inbox className={`w-4 h-4 text-[#00796B]`} aria-hidden="true" />
            {t.bandeja}
            <InsigniaBeta idioma={idioma} />
          </h2>
          <button ref={botonCerrar} type="button" onClick={onCerrar} aria-label={t.cerrar} className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 cursor-pointer ${FOCO}`}>
            <X className={`w-5 h-5 text-slate-600`} aria-hidden="true" />
          </button>
        </div>
        {estado.cargandoPendientes && <p className={`text-xs text-slate-500`}>{t.cargando}</p>}
        {estado.errorPendientes && (
          <div className={`space-y-2`}>
            <p role="alert" className={`text-xs font-bold text-rose-700`}>{t.errorCarga}</p>
            <button type="button" onClick={() => void estado.recargar()} disabled={estado.cargandoPendientes} data-testid="reintentar-bandeja"
              className={`min-h-[44px] px-4 rounded-xl border border-slate-300 text-xs font-black text-slate-700 cursor-pointer disabled:opacity-50 ${FOCO}`}>
              {t.reintentar}
            </button>
          </div>
        )}
        <p className={`text-[11px] text-slate-500`} data-testid="nota-vencimiento">{t.notaVencimiento}</p>
        {!estado.cargandoPendientes && !estado.errorPendientes && visibles.length === 0 && (
          <p data-testid="bandeja-vacia" className={`text-sm text-slate-600 py-6 text-center`}>{t.vacia}</p>
        )}
        {error && <p role="alert" className={`text-xs font-bold text-rose-700`}>{error}</p>}
        {descartados.length > 0 && (
          <div role="status" data-testid="aviso-descartado" className={`flex items-center justify-between gap-2 rounded-xl bg-slate-800 text-white px-3 py-1 text-xs font-bold`}>
            <span>{t.descartado}</span>
            <button type="button" onClick={deshacerDescarte} data-testid="deshacer-descarte"
              className={`min-h-[44px] px-3 rounded-lg underline font-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white`}>
              {t.deshacer}
            </button>
          </div>
        )}
        <ul className={`space-y-3`}>
          {visibles.map(p => {
            const marcas = marcasConDuplicado(p, transacciones);
            const enEdicion = editando === p.id && form;
            const monedaPais = monedaDelPais(p.pais);
            const otraMoneda = p.marcas.includes('monto_en_otra_moneda') || (p.moneda !== undefined && p.moneda !== monedaPais);
            const dias = diasParaVencer(p);
            return (
              <li key={p.id} data-testid={p.reconocido ? 'pendiente-reconocido' : 'pendiente-no-reconocido'} className={`rounded-2xl border p-3 space-y-2 ${p.reconocido ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50'}`}>
                <div className={`flex items-start justify-between gap-2`}>
                  <div className={`min-w-0`}>
                    {!p.reconocido ? (
                      <p className={`flex items-center gap-1 text-xs font-black text-slate-700`}><HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />{t.noReconocido}</p>
                    ) : (
                      <p className={`text-xs font-bold text-slate-500`}>{p.subtipo ? t.subtipos[p.subtipo] : p.tipo === 'Ingreso' ? t.ingreso : t.gasto}{p.banco ? ' · ' + p.banco : ''}</p>
                    )}
                    {p.reconocido && (
                      <p className={`text-sm font-black text-slate-900 break-words`}>{p.descripcion}</p>
                    )}
                    {!p.reconocido && (
                      <p className={`text-xs text-slate-600`}>{t.noReconocidoTexto}</p>
                    )}
                    <p className={`text-[11px] text-slate-500`}>
                      {[fechaCorreoVisible(p.fecha || p.recibidoEn, idioma), p.hora, !p.reconocido && (p.banco || p.remitenteDominio) ? t.de + ' ' + (p.banco || p.remitenteDominio) : null].filter(Boolean).join(' · ')}
                      {dias <= 7 && <span className={dias <= 3 ? 'font-semibold text-amber-800' : 'text-slate-600'}> · {t.venceEn} {dias} {dias === 1 ? t.dia : t.dias}</span>}
                    </p>
                  </div>
                  {p.reconocido && p.monto !== undefined && (
                    <span className={`shrink-0 text-sm font-black ${p.tipo === 'Ingreso' ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {p.tipo === 'Ingreso' ? '+' : '-'}{formatoMonto(p.monto, p.moneda || monedaPais, idioma)}
                    </span>
                  )}
                </div>
                {marcas.length > 0 && (
                  <ul className={`space-y-1`}>
                    {marcas.map(m => (
                      <li key={m} data-testid={'marca-' + m} className={`flex items-start gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1`}>
                        <AlertTriangle className={`w-3 h-3 mt-0.5 shrink-0`} aria-hidden="true" />
                        <span>{t.marcas[m]}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {enEdicion && form && (
                  <div className={`space-y-2 pt-1`}>
                    {otraMoneda && p.monto !== undefined && (
                      <p className={`text-[11px] text-amber-800`}>{t.otraMonedaAviso} {monedaPais} ({formatoMonto(p.monto, p.moneda || '', idioma)}).</p>
                    )}
                    <div className={`flex gap-2`} role="group" aria-label={t.tipo}>
                      {(['Gasto', 'Ingreso'] as TipoMovimiento[]).map(tp => (
                        <button key={tp} type="button" aria-pressed={form.tipo === tp}
                          onClick={() => setForm({ ...form, tipo: tp, categoria: tp === 'Gasto' ? form.categoria : undefined })}
                          className={`flex-1 min-h-[44px] rounded-xl border text-xs font-black cursor-pointer ${FOCO} ${form.tipo === tp ? 'bg-[#00796B] text-white border-[#00796B]' : 'bg-white text-slate-700 border-slate-200'}`}>
                          {tp === 'Gasto' ? t.gasto : t.ingreso}
                        </button>
                      ))}
                    </div>
                    <label className={`block text-[11px] font-bold text-slate-600`}>{t.monto} ({monedaPais})
                      <InputMiles valor={form.monto || null} onValor={n => setForm({ ...form, monto: n })} inputMode="numeric"
                        className={`mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm`} />
                    </label>
                    <label className={`block text-[11px] font-bold text-slate-600`}>{t.fecha}
                      <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })}
                        className={`mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm ${FOCO}`} />
                    </label>
                    <label className={`block text-[11px] font-bold text-slate-600`}>{t.descripcion}
                      <input type="text" value={form.descripcion} maxLength={200} onChange={e => setForm({ ...form, descripcion: e.target.value })}
                        className={`mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm ${FOCO}`} />
                    </label>
                    {form.tipo === 'Gasto' && categorias.length > 0 && (
                      <label className={`block text-[11px] font-bold text-slate-600`}>{t.categoria}
                        <select value={form.categoria || 'Otros'} onChange={e => setForm({ ...form, categoria: e.target.value })}
                          className={`mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white ${FOCO}`}>
                          {(categorias.includes(form.categoria || '') || !form.categoria ? categorias : [form.categoria, ...categorias]).map(c => <option key={c} value={c}>{traducirCategoria(c, idioma)}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                )}
                <div className={`flex flex-wrap gap-2 pt-1`}>
                  {enEdicion && form ? (
                    <>
                      <button type="button" disabled={ocupado === p.id} onClick={() => confirmar(p, form)}
                        className={`flex-1 min-h-[44px] rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1 disabled:opacity-50 ${FOCO}`}>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />{t.guardar}
                      </button>
                      <button type="button" onClick={() => { setEditando(null); setForm(null); setError(null); }}
                        className={`min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer ${FOCO}`}>{t.cancelar}</button>
                    </>
                  ) : (
                    <>
                      <button type="button" disabled={ocupado === p.id} onClick={() => (p.reconocido && !otraMoneda ? confirmar(p, confirmacionInicial(p)) : empezarEdicion(p))}
                        className={`flex-1 min-h-[44px] rounded-xl bg-[#00796B] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1 disabled:opacity-50 ${FOCO}`}>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />{p.reconocido ? (otraMoneda ? t.ingresarMonto + ' ' + monedaPais : t.confirmar) : t.ingresar}
                      </button>
                      {p.reconocido && (
                        <button type="button" onClick={() => empezarEdicion(p)}
                          className={`min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-black text-slate-700 cursor-pointer flex items-center gap-1 ${FOCO}`}>
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />{t.editar}
                        </button>
                      )}
                    </>
                  )}
                  <button type="button" disabled={ocupado === p.id} onClick={() => descartar(p)}
                    className={`min-h-[44px] px-3 rounded-xl border border-rose-200 text-xs font-black text-rose-700 cursor-pointer flex items-center gap-1 disabled:opacity-50 ${FOCO}`}>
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
