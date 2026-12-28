/** El bloqueo «Antes de continuar» sigue activo mientras no haya aceptación vigente. Cerrar Mi Cuenta no lo levanta. */
export const bloqueoLegalActivo = (opts: {
  pideAceptacion: boolean;
  aceptado: boolean;
  cuentaEliminada?: boolean;
}): boolean => Boolean(opts.pideAceptacion) && !opts.aceptado && !opts.cuentaEliminada;
