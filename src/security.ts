// Utilidades de seguridad compartidas por el cliente.
// Nunca se debe guardar ni enviar un PIN/contraseña en texto plano.

const SECRET_KEYS = ['contraseña', 'contrasena', 'password', 'pin'];

/** Devuelve una copia del objeto sin campos de secretos (PIN / contraseña). */
export function stripSecrets<T>(obj: T): T {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const copy: any = { ...(obj as any) };
  for (const k of SECRET_KEYS) delete copy[k];
  return copy;
}

const PROFILE_STORAGE_KEYS = [
  'finanza_user_profile_v2',
  'finanza_user_profile_v6_temp',
  'finanza_user_profile_v2_CO',
  'finanza_user_profile_v2_CL',
];

/** Elimina PINs/contraseñas guardados por versiones anteriores en localStorage. */
export function scrubStoredProfiles(): void {
  try {
    for (const key of PROFILE_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && SECRET_KEYS.some(k => k in parsed)) {
          localStorage.setItem(key, JSON.stringify(stripSecrets(parsed)));
        }
      } catch {
        // valor corrupto: no lo tocamos
      }
    }
  } catch {
    // localStorage no disponible
  }
}
