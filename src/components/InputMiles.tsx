import React, { useLayoutEffect, useRef } from 'react';
import { formatearMilesEntrada, leerMontoEntero, posicionTrasDigitos } from '../montoEntero';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  valor: number | null | undefined;
  onValor: (n: number) => void;
};

/**
 * Campo de monto entero con punto de miles mientras se escribe (COP/CLP).
 * Conserva la posición del cursor al reformatear: antes saltaba al final y un dígito
 * escrito en medio terminaba en otro sitio (posible causa del «3.000.005» de QA #21).
 */
export const InputMiles = React.forwardRef<HTMLInputElement, Props>(({ valor, onValor, ...rest }, refExterno) => {
  const ref = useRef<HTMLInputElement | null>(null);
  const digitosAntesDelCursor = useRef<number | null>(null);
  const texto = formatearMilesEntrada(valor);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || digitosAntesDelCursor.current === null || document.activeElement !== el) return;
    const pos = posicionTrasDigitos(texto, digitosAntesDelCursor.current);
    el.setSelectionRange(pos, pos);
    digitosAntesDelCursor.current = null;
  }, [texto]);

  return (
    <input
      {...rest}
      ref={(el) => {
        ref.current = el;
        if (typeof refExterno === 'function') refExterno(el);
        else if (refExterno) refExterno.current = el;
      }}
      type="text"
      inputMode="numeric"
      value={texto}
      onChange={(e) => {
        const crudo = e.target.value;
        const cursor = e.target.selectionStart ?? crudo.length;
        digitosAntesDelCursor.current = crudo.slice(0, cursor).replace(/\D/g, '').replace(/^0+/, '').length;
        onValor(leerMontoEntero(crudo));
      }}
    />
  );
});
InputMiles.displayName = 'InputMiles';
