import React, { useState } from 'react';
import { Check, Gift, Loader2 } from 'lucide-react';
import { textosPlanes, type Idioma } from '../planesTextos';
import type { ResultadoCanjeCliente } from '../hooks/usePlan';

interface CodigoCanjeProps {
  idioma: Idioma;
  /** Código ya canjeado por esta cuenta (solo se puede canjear uno). */
  codigoCanjeado: string | null;
  onCanjear: (codigo: string) => Promise<ResultadoCanjeCliente>;
  /** Prefijo para los id (Mi Cuenta y Planes pueden estar abiertos a la vez). */
  idBase: string;
  /**
   * Planes apagados: cualquier texto escrito muestra la misma nota neutra (sin error rojo de formato),
   * se limpia el campo y hay una línea fija «Los códigos todavía no están activos.».
   */
  planesApagados?: boolean;
}

/** Campo «¿Tienes un código?»: canjea un código de amigos y familia contra el servidor. */
export const CodigoCanje: React.FC<CodigoCanjeProps> = ({ idioma, codigoCanjeado, onCanjear, idBase, planesApagados = false }) => {
  const t = textosPlanes(idioma);
  const [codigo, setCodigo] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  // Se guarda el código del mensaje, no el texto: así se vuelve a traducir si cambia el idioma (QA PR #52).
  const [mensaje, setMensaje] = useState<
    | { tipo: 'ok'; meses: number; planHasta: Date }
    | { tipo: 'error'; error: keyof ReturnType<typeof textosPlanes>['errores'] }
    | null
  >(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trabajando) return;
    setTrabajando(true);
    setMensaje(null);
    // Planes apagados: se consulta igual al servidor (que no guarda nada), pero la nota es siempre la misma.
    const r = await onCanjear(codigo);
    setTrabajando(false);
    if (planesApagados) {
      const err = r.ok === false ? (r as { error: keyof typeof t.errores }).error : null;
      setCodigo('');
      // Solo los avisos que no dependen del código (sin sesión, demasiados intentos, sin conexión) se muestran tal cual, en neutro.
      const propio = err === 'SIN_SESION' || err === 'DEMASIADOS' || err === 'RED' ? err : 'PLANES_APAGADOS';
      setMensaje({ tipo: 'error', error: propio });
      return;
    }
    if (r.ok === true) {
      setCodigo('');
      setMensaje({ tipo: 'ok', meses: r.meses, planHasta: r.planHasta });
    } else {
      setMensaje({ tipo: 'error', error: (r as { error: keyof typeof t.errores }).error });
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-2 text-left" aria-label={t.tienesCodigo}>
      <label htmlFor={`${idBase}-codigo`} className="flex items-center gap-1.5 text-[11px] font-black text-slate-700 uppercase tracking-wide">
        <Gift className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
        {t.tienesCodigo}
      </label>
      {codigoCanjeado && !mensaje ? (
        <p className="flex items-center gap-1.5 text-xs font-bold text-teal-800 bg-teal-50 border border-teal-100 rounded-xl px-3 py-2">
          <Check className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{t.codigoCanjeado(codigoCanjeado)}</span>
        </p>
      ) : (
        <div className="flex gap-2">
          <input
            id={`${idBase}-codigo`}
            type="text"
            value={codigo}
            onChange={e => { setCodigo(e.target.value.toUpperCase()); if (mensaje) setMensaje(null); }}
            placeholder={t.placeholderCodigo}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            disabled={trabajando}
            className="min-w-0 flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-bold tracking-wide text-slate-900 placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
          />
          <button
            type="submit"
            disabled={trabajando || codigo.trim().length === 0}
            className="min-h-[44px] px-4 rounded-xl bg-[#00796B] text-white text-xs font-black uppercase tracking-wide disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {trabajando && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{trabajando ? t.canjeando : t.canjear}</span>
          </button>
        </div>
      )}
      {planesApagados && !codigoCanjeado && (
        <p id={idBase + '-ayuda'} data-testid="codigo-ayuda" className="text-[11px] font-medium text-slate-500 px-1">
          {t.codigosNoActivos}
        </p>
      )}
      {mensaje && (() => {
        const apagado = mensaje.tipo === 'error' && (mensaje.error === 'PLANES_APAGADOS' || planesApagados);
        const clase = mensaje.tipo === 'ok'
          ? 'text-teal-800 bg-teal-50 border-teal-100'
          : apagado ? 'text-slate-700 bg-slate-50 border-slate-200' : 'text-rose-700 bg-rose-50 border-rose-100';
        return (
          <p
            role={mensaje.tipo === 'error' && !apagado ? 'alert' : 'status'}
            data-testid={apagado ? 'codigo-planes-apagados' : undefined}
            className={'text-xs font-bold rounded-xl px-3 py-2 border break-words ' + clase}
          >
            {mensaje.tipo === 'ok' ? t.exitoCodigo(mensaje.meses, mensaje.planHasta) : t.errores[mensaje.error]}
          </p>
        );
      })()}
    </form>
  );
};
