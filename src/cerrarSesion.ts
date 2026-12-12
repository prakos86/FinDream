/**
 * Cerrar sesión sin destello (revisión QA: «al cerrar sesión se ve un instante el sueño»).
 *
 * El orden importa:
 *  1. Se cierra Mi Cuenta y se pone la portada ANTES de esperar a Firebase: desde ese momento el tablero ya no se pinta.
 *     (Con el perfil local todavía guardado, la portada no intenta «restaurar» la sesión que se está cerrando.)
 *  2. Se cierra la sesión en Firebase (si falla, se sigue igual: la portada ya está puesta).
 *  3. Se borra el perfil local y se avisa.
 */
export interface PasosCerrarSesion {
  cerrarCuenta: () => void;
  mostrarPortada: () => void;
  cerrarSesionFirebase: () => Promise<void>;
  borrarPerfilLocal: () => void;
  avisar: () => void;
}

export const cerrarSesionOrdenado = async (pasos: PasosCerrarSesion): Promise<void> => {
  pasos.cerrarCuenta();
  pasos.mostrarPortada();
  try {
    await pasos.cerrarSesionFirebase();
  } catch (e) {
    console.error(e);
  }
  pasos.borrarPerfilLocal();
  pasos.avisar();
};
