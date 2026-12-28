import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, UserX, Loader2, AlertTriangle, X } from 'lucide-react';
import {
  PALABRA_CONFIRMACION,
  borrarMisDatos,
  confirmacionValida,
  eliminarMiCuenta,
  llavesLocalesDeLaApp,
  mensajeErrorCuenta,
  proveedorPrincipal,
  type DepsCuenta,
  type ProveedorCuenta,
} from '../cuenta';

type Accion = 'datos' | 'cuenta';

interface ZonaCuentaProps {
  selectedLanguage: 'ES' | 'EN';
  /** Detiene la sincronización con Firestore antes de borrar (ver useFirestore). */
  detenerSincronizacion: () => void;
  /** Se llama cuando todo terminó bien (la app recarga). */
  onTerminado: (accion: Accion) => void;
  /** Solo para pruebas: proveedor de acceso a mostrar sin leer Firebase. */
  proveedorInicial?: ProveedorCuenta;
}

const limpiarLocalStorage = () => {
  try {
    const llaves: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) llaves.push(k);
    }
    llavesLocalesDeLaApp(llaves).forEach(k => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch { /* sin almacenamiento local */ }
};

/** El diálogo va al body: dentro de la hoja de Mi Cuenta (con transform) `fixed` no cubriría la pantalla. */
const enPortal = (nodo: React.ReactElement) =>
  typeof document !== 'undefined' ? createPortal(nodo, document.body) : nodo;

const depsReales = async (detenerSincronizacion: () => void): Promise<DepsCuenta & { user: any }> => {
  const { auth, db } = await import('../firebase');
  const { doc, deleteDoc } = await import('firebase/firestore');
  const user = auth.currentUser;
  if (!user || user.isAnonymous) throw Object.assign(new Error('sin-sesion'), { code: 'auth/no-current-user' });
  return {
    user,
    uid: user.uid,
    detenerSincronizacion,
    borrarDocumento: async ruta => {
      // Antes del documento principal: la bandeja «Por confirmar» y la preferencia de la carga desde el correo
      // (borrar users/{uid} no borra sus subcolecciones).
      if (ruta.length === 2 && ruta[0] === 'users') {
        const { borrarDatosCorreo } = await import('./CargaCorreo');
        await borrarDatosCorreo(ruta[1]);
      }
      await deleteDoc(doc(db, ruta[0], ...ruta.slice(1)));
    },
    darDeBajaPush: async () => {
      try {
        const { darDeBajaPush, depsPushNavegador } = await import('../pushServidor');
        await darDeBajaPush(depsPushNavegador());
      } catch { /* el push es opcional */ }
    },
    limpiarLocal: limpiarLocalStorage,
    borrarEnServidor: async modo => {
      const { apiFetch } = await import('../apiClient');
      if (modo === 'cuenta') {
        try { await user.getIdToken(true); } catch { /* el token actual puede bastar */ }
      }
      const resp = await apiFetch('/api/soporte/reportar', {
        method: 'POST',
        body: JSON.stringify({ action: 'borrarCuenta', modo }),
      });
      if (!resp.ok && resp.status !== 207) {
        let codigo = 'server-delete-failed';
        try {
          const cuerpo = await resp.json();
          if (cuerpo?.error === 'borrado_no_disponible' || resp.status === 503) codigo = 'borrado_no_disponible';
        } catch { /* el cuerpo puede no ser JSON */ }
        throw Object.assign(new Error('borrado-servidor'), { code: codigo, status: resp.status });
      }
    },
  };
};

/**
 * Sección "Privacidad y datos" de Mi Cuenta: borrar los datos (la cuenta sigue) o eliminar la cuenta
 * (datos + usuario de acceso). Ambas piden escribir ELIMINAR; eliminar la cuenta además pide reautenticar.
 */
export const ZonaCuenta: React.FC<ZonaCuentaProps> = ({ selectedLanguage, detenerSincronizacion, onTerminado, proveedorInicial }) => {
  const es = selectedLanguage === 'ES';
  const [accion, setAccion] = useState<Accion | null>(null);
  const [texto, setTexto] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [proveedor, setProveedor] = useState<ProveedorCuenta>(proveedorInicial ?? 'otro');

  const abrir = async (a: Accion) => {
    setAccion(a); setTexto(''); setClave(''); setError('');
    if (proveedorInicial) return;
    try {
      const { auth } = await import('../firebase');
      setProveedor(proveedorPrincipal((auth.currentUser?.providerData ?? []).map(p => p.providerId)));
    } catch { /* se queda en 'otro' */ }
  };

  const cerrar = () => { if (!trabajando) setAccion(null); };

  const ejecutar = async () => {
    if (!accion || !confirmacionValida(texto)) return;
    if (accion === 'cuenta' && proveedor === 'password' && !clave) {
      setError(es ? 'Escribe tu contraseña para confirmar.' : 'Enter your password to confirm.');
      return;
    }
    setTrabajando(true); setError('');
    try {
      const deps = await depsReales(detenerSincronizacion);
      let r;
      if (accion === 'datos') {
        r = await borrarMisDatos(deps);
      } else {
        const fa = await import('firebase/auth');
        r = await eliminarMiCuenta({
          ...deps,
          reautenticar: async () => {
            if (proveedor === 'password') {
              await fa.reauthenticateWithCredential(deps.user, fa.EmailAuthProvider.credential(deps.user.email || '', clave));
            } else if (proveedor === 'google') {
              await fa.reauthenticateWithPopup(deps.user, new fa.GoogleAuthProvider());
            }
            // Otros proveedores: Firebase decidirá al borrar (puede pedir sesión reciente).
          },
          borrarUsuarioAuth: () => fa.deleteUser(deps.user),
        });
      }
      if (r.ok) {
        onTerminado(accion);
        return;
      }
      setError(mensajeErrorCuenta(r, selectedLanguage));
    } catch {
      setError(es ? 'No hay una sesión activa. Inicia sesión e inténtalo de nuevo.' : 'No active session. Sign in and try again.');
    } finally {
      setTrabajando(false);
    }
  };

  const titulo = accion === 'cuenta'
    ? (es ? 'Eliminar mi cuenta' : 'Delete my account')
    : (es ? 'Borrar mis datos' : 'Delete my data');
  const descripcion = accion === 'cuenta'
    ? (es
      ? 'Se borrarán para siempre tus movimientos, sueños, presupuestos, productos y perfil de todos los países (Colombia y Chile), y también tu usuario de acceso. También se apaga la carga automática desde el correo y se borran tu dirección de reenvío y los avisos por confirmar. No se puede deshacer.'
      : 'All your transactions, dreams, budgets, products and profile in every country (Colombia and Chile) will be permanently deleted, along with your login. Automatic import from email is also turned off, and your forwarding address and pending alerts are deleted. This cannot be undone.')
    : (es
      ? 'Se borrarán para siempre tus movimientos, sueños, presupuestos, productos y perfil de todos los países (Colombia y Chile). Tu cuenta de acceso seguirá activa y empezarás desde cero. También se apaga la carga automática desde el correo y se borran tu dirección de reenvío y los avisos por confirmar. No se puede deshacer.'
      : 'All your transactions, dreams, budgets, products and profile in every country (Colombia and Chile) will be permanently deleted. Your login stays active and you will start from scratch. Automatic import from email is also turned off, and your forwarding address and pending alerts are deleted. This cannot be undone.');

  return (
    <section aria-labelledby="zona-cuenta-titulo" className="mt-2 p-3.5 rounded-2xl border border-rose-100 bg-rose-50/40 space-y-2">
      <h3 id="zona-cuenta-titulo" className="text-[11px] font-black uppercase tracking-wider text-rose-800">
        {es ? 'Privacidad y datos' : 'Privacy and data'}
      </h3>
      <p className="text-[11px] text-slate-600 leading-snug">
        {es ? 'Puedes borrar toda tu información o eliminar tu cuenta cuando quieras.' : 'You can delete all your information or your account at any time.'}
      </p>
      <p className="text-[11px] text-slate-600 leading-snug flex flex-wrap gap-x-2 gap-y-1" data-testid="enlaces-legales-cuenta">
        <a href={es ? '/terminos' : '/terms'} target="_blank" rel="noopener noreferrer" className="font-bold text-teal-800 underline min-h-[44px] inline-flex items-center">{es ? 'Términos y Condiciones' : 'Terms and Conditions'}</a>
        <span aria-hidden="true">·</span>
        <a href={es ? '/privacidad' : '/privacy'} target="_blank" rel="noopener noreferrer" className="font-bold text-teal-800 underline min-h-[44px] inline-flex items-center">{es ? 'Política de Privacidad' : 'Privacy Policy'}</a>
        <span aria-hidden="true">·</span>
        <a href="mailto:privacidad@findream.app" className="font-bold text-teal-800 underline min-h-[44px] inline-flex items-center">{es ? 'Contacto: privacidad@findream.app' : 'Contact: privacidad@findream.app'}</a>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => abrir('datos')}
          className="py-2 px-2 bg-white border border-rose-200 text-rose-700 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-rose-50">
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{es ? 'Borrar mis datos' : 'Delete my data'}</span>
        </button>
        <button type="button" onClick={() => abrir('cuenta')}
          className="py-2 px-2 bg-rose-600 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer hover:bg-rose-700">
          <UserX className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{es ? 'Eliminar mi cuenta' : 'Delete my account'}</span>
        </button>
      </div>

      {accion && enPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60" onClick={cerrar}>
          <div role="dialog" aria-modal="true" aria-labelledby="zona-cuenta-dialogo"
            onClick={e => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" aria-hidden="true" />
                <h4 id="zona-cuenta-dialogo" className="text-sm font-black text-slate-900">{titulo}</h4>
              </div>
              <button type="button" onClick={cerrar} aria-label={es ? 'Cerrar' : 'Close'} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-snug">{descripcion}</p>
            <label className="block text-xs font-bold text-slate-800">
              {es ? `Escribe ${PALABRA_CONFIRMACION} para confirmar` : `Type ${PALABRA_CONFIRMACION} to confirm`}
              <input type="text" value={texto} onChange={e => setTexto(e.target.value)} autoComplete="off"
                className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase" />
            </label>
            {accion === 'cuenta' && proveedor === 'password' && (
              <label className="block text-xs font-bold text-slate-800">
                {es ? 'Tu contraseña' : 'Your password'}
                <input type="password" value={clave} onChange={e => setClave(e.target.value)} autoComplete="current-password"
                  className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
            )}
            {accion === 'cuenta' && proveedor === 'google' && (
              <p className="text-[11px] text-slate-600">{es ? 'Te pediremos confirmar con tu cuenta de Google.' : 'We will ask you to confirm with your Google account.'}</p>
            )}
            {error && <p role="alert" className="text-xs font-bold text-rose-700">{error}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={cerrar} disabled={trabajando}
                className="flex-1 py-2.5 bg-slate-100 text-slate-800 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50">
                {es ? 'Cancelar' : 'Cancel'}
              </button>
              <button type="button" onClick={ejecutar} disabled={trabajando || !confirmacionValida(texto)}
                className="flex-1 py-2.5 bg-rose-600 text-white text-xs font-black rounded-xl cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5">
                {trabajando && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{accion === 'cuenta' ? (es ? 'Eliminar cuenta' : 'Delete account') : (es ? 'Borrar datos' : 'Delete data')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
