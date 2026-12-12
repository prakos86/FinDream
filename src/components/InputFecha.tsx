import React from 'react';
import { fechaCampo } from '../fechas';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string;
  onValor: (v: string) => void;
  idioma: 'ES' | 'EN';
};

/**
 * Campo de fecha con el texto en día-mes legible («Hoy · 3 dic 2026») encima del input nativo,
 * que conserva su selector de calendario y la accesibilidad (UX 1, M2: se veía en formato MM/DD).
 */
export const InputFecha: React.FC<Props> = ({ value, onValor, idioma, className = '', ...rest }) => (
  <div className="relative">
    <input
      {...rest}
      type="date"
      lang={idioma === 'ES' ? 'es-CO' : 'en'}
      value={value}
      onChange={(e) => onValor(e.target.value)}
      className={`${className} text-transparent [&::-webkit-datetime-edit]:text-transparent caret-transparent`}
      style={{ colorScheme: 'light' }}
    />
    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 right-9 flex items-center pl-4 text-xs font-bold text-slate-800 truncate">
      {fechaCampo(value, idioma)}
    </span>
  </div>
);
