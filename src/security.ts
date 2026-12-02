// Utilidades de seguridad compartidas por el cliente.
// Nunca se debe guardar ni enviar un PIN/contraseña en texto plano.

const SECRET_KEYS = ['contraseña', 'contrasena', 'password', 'passwd', 'pin'];

const esClaveSecreta = (k: string) => SECRET_KEYS.includes(k.toLowerCase());

const esObjetoPlano = (v: unknown): v is Record<string, unknown> => {
  if (!v || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/**
 * Devuelve una copia sin campos de secretos (PIN / contraseña), en cualquier nivel
 * de profundidad: objetos anidados y dentro de arreglos. No distingue mayúsculas
 * ('PIN', 'Password'). No muta el original y deja intactos los valores que no son
 * objetos planos ni arreglos (fechas, Timestamps de Firestore, etc.).
 */
export function stripSecrets<T>(obj: T): T {
  const visitados = new WeakSet<object>();
  const limpiar = (v: any): any => {
    if (Array.isArray(v)) {
      if (visitados.has(v)) return v;
      visitados.add(v);
      return v.map(limpiar);
    }
    if (!esObjetoPlano(v)) return v;
    if (visitados.has(v)) return v;
    visitados.add(v);
    const copy: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (esClaveSecreta(k)) continue;
      copy[k] = limpiar(val);
    }
    return copy;
  };
  return limpiar(obj);
}

/** Indica si el valor contiene alguna clave secreta (PIN / contraseña) en cualquier nivel. */
export function hasSecrets(obj: unknown): boolean {
  const visitados = new WeakSet<object>();
  const buscar = (v: any): boolean => {
    if (Array.isArray(v)) {
      if (visitados.has(v)) return false;
      visitados.add(v);
      return v.some(buscar);
    }
    if (!esObjetoPlano(v)) return false;
    if (visitados.has(v)) return false;
    visitados.add(v);
    return Object.entries(v).some(([k, val]) => esClaveSecreta(k) || buscar(val));
  };
  return buscar(obj);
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
        if (hasSecrets(parsed)) {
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
