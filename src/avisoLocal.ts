/**
 * ¿Mostrar el aviso «Modo Local Activo»? Solo si, cuando toca mostrarlo, sigue sin haber sesión real
 * y la portada no está a la vista (ronda QA #26: salía al iniciar sesión con r16/r17/r21).
 */
export function debeMostrarAvisoLocal(opts: { usuario: { isAnonymous?: boolean } | null | undefined; splashVisible: boolean }): boolean {
  if (opts.splashVisible) return false;
  return !opts.usuario || opts.usuario.isAnonymous === true;
}
