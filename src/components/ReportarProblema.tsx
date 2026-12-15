import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, LifeBuoy, Loader2 } from 'lucide-react';
import {
  MAX_DESCRIPCION,
  TIPOS_REPORTE,
  armarSolicitud,
  descripcionValida,
  enviarReporte,
  type ErrorReporte,
  type PaisReporte,
  type ResultadoReporte,
  type SolicitudReporte,
  type TipoReporte,
} from '../soporte';
import { textosSoporte, type IdiomaSoporte } from '../soporteTextos';

interface ReportarProblemaProps {
  idioma: IdiomaSoporte;
  pais: PaisReporte;
  /** Pantalla (pestaña principal/sección) en la que estaba el usuario antes de abrir Mi Cuenta. */
  pantalla: string;
  /** Sesión real (no invitado). Sin ella se explica de entrada que hay que iniciar sesión. */
  conSesion?: boolean;
  /** Envío del reporte (por defecto, POST /api/soporte/reportar con el ID token). Se reemplaza en las pruebas. */
  enviar?: (solicitud: SolicitudReporte) => Promise<ResultadoReporte>;
  /** Solo para pruebas: arranca con el formulario abierto. */
  abiertoInicial?: boolean;
}

/** Error del envío: el límite diario es un aviso neutro (gris, role=status, como el límite de Finn del PR #54); el resto, rojo. */
export const MensajeErrorReporte: React.FC<{ idioma: IdiomaSoporte; error: ErrorReporte }> = ({ idioma, error }) => {
  const t = textosSoporte(idioma);
  return error === 'LIMITE' ? (
    <p role="status" data-testid="reporte-limite" className="text-xs font-semibold rounded-xl px-3 py-2 border break-words text-slate-700 bg-slate-50 border-slate-200">
      {t.errores[error]}
    </p>
  ) : (
    <p role="alert" data-testid="reporte-error" className="text-xs font-bold rounded-xl px-3 py-2 border break-words text-rose-700 bg-rose-50 border-rose-100">
      {t.errores[error]}
    </p>
  );
};

const enviarReal = async (s: SolicitudReporte): Promise<ResultadoReporte> => {
  const { apiFetch } = await import('../apiClient');
  return enviarReporte(apiFetch, s);
};

/**
 * «Reportar un problema» en Mi Cuenta: tipo, mensaje y casilla de contacto por correo. Solo se envía lo que dice la línea de
 * privacidad (mensaje + pantalla, idioma, país, versión y fecha); nunca movimientos, saldos ni datos bancarios.
 */
export const ReportarProblema: React.FC<ReportarProblemaProps> = ({ idioma, pais, pantalla, conSesion = true, enviar = enviarReal, abiertoInicial = false }) => {
  const t = textosSoporte(idioma);
  const [abierto, setAbierto] = useState(abiertoInicial);
  const [tipo, setTipo] = useState<TipoReporte>('error');
  const [texto, setTexto] = useState('');
  const [contacto, setContacto] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  // Se guarda el código del error (no el texto) para que se traduzca si cambia el idioma.
  const [error, setError] = useState<ErrorReporte | null>(null);

  const exitoRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (enviado) exitoRef.current?.focus(); }, [enviado]);
  const cantidad = Array.from(texto).length;
  const puedeEnviar = descripcionValida(texto) && !trabajando;
  const aviso = texto.trim().length === 0 ? t.vacio : cantidad > MAX_DESCRIPCION ? t.largo : null;

  const mandar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!puedeEnviar) return;
    setTrabajando(true);
    setError(null);
    const r = await enviar(armarSolicitud({ tipo, descripcion: texto, contactoPorCorreo: contacto, pantalla, idioma, pais }));
    setTrabajando(false);
    if (r.ok) {
      setTexto('');
      setContacto(false);
      setTipo('error');
      setEnviado(true);
    } else {
      setError((r as { ok: false; error: ErrorReporte }).error);
    }
  };

  return (
    <section id="reportar-problema" aria-label={t.titulo} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm text-left space-y-3">
      <button
        type="button"
        onClick={() => setAbierto(a => !a)}
        aria-expanded={abierto}
        aria-controls="reportar-problema-contenido"
        className="w-full min-h-[44px] -my-2 flex items-center justify-between gap-2 cursor-pointer text-left"
      >
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-[11px] font-black text-slate-700 uppercase tracking-wide">
            <LifeBuoy className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
            {t.titulo}
          </span>
          <span className="text-sm font-bold text-slate-900">{t.entrada}</span>
        </span>
        <ChevronDown className={'w-4 h-4 text-slate-500 transition-transform ' + (abierto ? 'rotate-180' : '')} aria-hidden="true" />
      </button>

      {abierto && (
        <div id="reportar-problema-contenido">
          {!conSesion ? (
            <p data-testid="reporte-sin-sesion" className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              {t.sinSesion}
            </p>
          ) : enviado ? (
            <div className="space-y-2.5">
              <p ref={exitoRef} tabIndex={-1} role="status" data-testid="reporte-exito" className="outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 flex items-start gap-1.5 text-xs font-bold text-teal-800 bg-teal-50 border border-teal-100 rounded-xl px-3 py-2 break-words">
                <Check className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <span className="min-w-0">{t.exito}</span>
              </p>
              <button
                type="button"
                onClick={() => setEnviado(false)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-black uppercase tracking-wide cursor-pointer hover:bg-slate-50 transition"
              >
                {t.enviarOtro}
              </button>
            </div>
          ) : (
            <form onSubmit={mandar} className="space-y-3" aria-label={t.entrada}>
              <fieldset className="space-y-1.5">
                <legend className="text-[11px] font-black text-slate-700 uppercase tracking-wide mb-1.5">{t.queTipo}</legend>
                <div className="flex flex-wrap gap-2">
                  {TIPOS_REPORTE.map(v => (
                    <label
                      key={v}
                      className={'min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center cursor-pointer transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-500/60 has-[:focus-visible]:ring-offset-1 ' + (tipo === v ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-slate-300 bg-white text-slate-700')}
                    >
                      <input
                        type="radio"
                        name="reporte-tipo"
                        value={v}
                        checked={tipo === v}
                        onChange={() => setTipo(v)}
                        disabled={trabajando}
                        className="sr-only"
                      />
                      {t.tipos[v]}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-1">
                <label htmlFor="reporte-descripcion" className="block text-[11px] font-black text-slate-700 uppercase tracking-wide">
                  {t.etiquetaDescripcion}
                </label>
                <textarea
                  id="reporte-descripcion"
                  value={texto}
                  onChange={e => { setTexto(Array.from(e.target.value).slice(0, MAX_DESCRIPCION).join('')); if (error) setError(null); }}
                  maxLength={MAX_DESCRIPCION}
                  placeholder={t.placeholder}
                  rows={5}
                  required
                  disabled={trabajando}
                  aria-describedby="reporte-contador reporte-aviso"
                  className="w-full min-h-[120px] px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-y"
                />
                <div className="flex items-start justify-between gap-2 text-xs font-medium text-slate-600">
                  <p id="reporte-aviso" data-testid="reporte-aviso" className="min-w-0">{aviso ?? ''}</p>
                  <p id="reporte-contador" className="flex-shrink-0">{t.contador(cantidad)}</p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="flex items-start gap-2.5 min-h-[44px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contacto}
                    onChange={e => setContacto(e.target.checked)}
                    disabled={trabajando}
                    aria-describedby="reporte-contacto-ayuda"
                    className="mt-1 w-4 h-4 accent-teal-700 flex-shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-800">{t.contacto}</span>
                </label>
                <p id="reporte-contacto-ayuda" className="text-xs font-medium text-slate-600 px-1">{t.contactoAyuda}</p>
              </div>

              <p data-testid="reporte-privacidad" className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 leading-relaxed">
                {t.privacidad}
              </p>

              {error && <MensajeErrorReporte idioma={idioma} error={error} />}

              <button
                type="submit"
                disabled={!puedeEnviar}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#00796B] text-white text-xs font-black uppercase tracking-wide disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {trabajando && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{trabajando ? t.enviando : t.enviar}</span>
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
};
