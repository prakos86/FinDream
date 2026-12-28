import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CasillaLegal } from './CasillaLegal';
import { useDialogoAccesible } from './useDialogoAccesible';
import { textosLegalesUi } from '../legal/uiTextos';
import type { IdiomaLegal } from '../legal/versiones';

interface Props {
  idioma: IdiomaLegal;
  onAceptar: () => Promise<void> | void;
  onEliminarCuenta: () => void;
  onCerrarSesion: () => void;
  /** Mi Cuenta está abierta encima: se apaga la trampa de foco del bloqueo. */
  cuentaAbierta?: boolean;
}

export const PantallaAceptacionLegal: React.FC<Props> = ({ idioma, onAceptar, onEliminarCuenta, onCerrarSesion, cuentaAbierta = false }) => {
  const t = textosLegalesUi(idioma);
  const [marcada, setMarcada] = useState(false);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const eliminarRef = useRef<HTMLButtonElement>(null);
  const volverDeCuenta = useRef(false);
  useEffect(() => {
    if (cuentaAbierta) volverDeCuenta.current = true;
  }, [cuentaAbierta]);
  const focoEliminar = useCallback(() => (volverDeCuenta.current ? eliminarRef.current : null), []);
  const dialogoRef = useDialogoAccesible(!cuentaAbierta, undefined, {
    restaurarFoco: !cuentaAbierta,
    focoInicial: focoEliminar,
  });

  const aceptar = async () => {
    if (!marcada) {
      setError(t.faltaCasillaContinuar);
      return;
    }
    setTrabajando(true);
    setError('');
    try {
      await onAceptar();
    } catch {
      setError(idioma === 'ES' ? 'No se pudo guardar la aceptación. Inténtalo de nuevo.' : 'Could not save your acceptance. Please try again.');
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[180] bg-slate-900/70 flex items-end sm:items-center justify-center p-4"
      data-testid="pantalla-aceptacion-legal"
      inert={cuentaAbierta || undefined}
      aria-hidden={cuentaAbierta || undefined}
    >
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="aceptacion-legal-titulo"
        tabIndex={-1}
        className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-4 outline-none"
      >
        <h2 id="aceptacion-legal-titulo" className="text-base font-black text-slate-900">{t.antesTitulo}</h2>
        <p className="text-xs text-slate-700 leading-relaxed">{t.antesTexto}</p>
        <CasillaLegal idioma={idioma} marcada={marcada} onChange={setMarcada} id="casilla-legal-existente" />
        {error && <p role="alert" className="text-xs font-bold text-rose-700">{error}</p>}
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => { void aceptar(); }} disabled={trabajando}
            className="w-full min-h-[44px] py-2.5 bg-teal-700 text-white text-xs font-black rounded-xl cursor-pointer disabled:opacity-50">
            {t.aceptarContinuar}
          </button>
          <button ref={eliminarRef} type="button" id="aceptacion-eliminar-cuenta" onClick={onEliminarCuenta}
            className="w-full min-h-[44px] py-2.5 bg-white border border-rose-200 text-rose-700 text-xs font-bold rounded-xl cursor-pointer">
            {t.eliminarCuenta}
          </button>
          <button type="button" onClick={onCerrarSesion} data-testid="aceptacion-cerrar-sesion"
            className="w-full min-h-[44px] py-2.5 bg-slate-100 text-slate-800 text-xs font-bold rounded-xl cursor-pointer">
            {t.cerrarSesion}
          </button>
        </div>
      </div>
    </div>
  );
};
