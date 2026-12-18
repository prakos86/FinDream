// Acceso a Firestore por la API REST con una cuenta de servicio (sin SDK, apto para Workers).

export interface CuentaServicio {
  project_id: string;
  client_email: string;
  private_key: string;
}

export type ValorFirestore =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: ValorFirestore[] } }
  | { mapValue: { fields?: Record<string, ValorFirestore> } };

export const aValor = (v: unknown): ValorFirestore => {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(aValor) } };
  if (typeof v === 'object') {
    const fields: Record<string, ValorFirestore> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (x !== undefined) fields[k] = aValor(x);
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
};

export const aCampos = (obj: Record<string, unknown>): Record<string, ValorFirestore> => {
  const fields: Record<string, ValorFirestore> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) fields[k] = aValor(v);
  return fields;
};

export const deValor = (v: ValorFirestore | undefined): unknown => {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(deValor);
  if ('mapValue' in v) return deCampos(v.mapValue.fields ?? {});
  return null;
};

export const deCampos = (fields: Record<string, ValorFirestore>): Record<string, unknown> => {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) o[k] = deValor(v);
  return o;
};

const b64url = (datos: ArrayBuffer | Uint8Array | string): string => {
  const bytes = typeof datos === 'string' ? new TextEncoder().encode(datos) : new Uint8Array(datos);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const pemABytes = (pem: string): Uint8Array => {
  const cuerpo = pem.replace(/-----[A-Z ]+-----/g, '').replace(/\\n/g, '\n').replace(/\s+/g, '');
  const bin = atob(cuerpo);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

export const leerCuentaServicio = (json: string): CuentaServicio => {
  const c = JSON.parse(json);
  if (!c.project_id || !c.client_email || !c.private_key) throw new Error('cuenta de servicio incompleta');
  return c;
};

/** Token de acceso OAuth2 para Firestore (scope datastore). */
export const obtenerTokenAcceso = async (cuenta: CuentaServicio, fetchFn: typeof fetch = fetch, ahora = Date.now()): Promise<string> => {
  const iat = Math.floor(ahora / 1000);
  const cabecera = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const cuerpo = b64url(JSON.stringify({
    iss: cuenta.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat,
    exp: iat + 3600,
  }));
  const clave = await crypto.subtle.importKey('pkcs8', pemABytes(cuenta.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', clave, new TextEncoder().encode(cabecera + '.' + cuerpo));
  const jwt = cabecera + '.' + cuerpo + '.' + b64url(firma);
  const r = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + jwt,
  });
  if (!r.ok) throw new Error('token OAuth: ' + r.status);
  const j = await r.json() as { access_token?: string };
  if (!j.access_token) throw new Error('token OAuth vacío');
  return j.access_token;
};

export interface AlmacenFirestore {
  /** Lee un documento; null si no existe. */
  leer(ruta: string): Promise<Record<string, unknown> | null>;
  /** Crea un documento solo si no existe. Devuelve false si ya existía. */
  crearSiNoExiste(ruta: string, datos: Record<string, unknown>): Promise<boolean>;
  /** Actualiza solo los campos indicados (crea el documento si no existe). */
  actualizarCampos(ruta: string, datos: Record<string, unknown>): Promise<void>;
}

export const crearAlmacenRest = (projectId: string, token: string, fetchFn: typeof fetch = fetch): AlmacenFirestore => {
  const base = 'https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents';
  const url = (ruta: string) => base + '/' + ruta.split('/').map(encodeURIComponent).join('/');
  const auth = { authorization: 'Bearer ' + token };
  return {
    async leer(ruta) {
      const r = await fetchFn(url(ruta), { headers: auth });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('firestore leer: ' + r.status);
      const j = await r.json() as { fields?: Record<string, ValorFirestore> };
      return deCampos(j.fields ?? {});
    },
    async crearSiNoExiste(ruta, datos) {
      const sep = ruta.includes('?') ? '&' : '?';
      const r = await fetchFn(url(ruta) + sep + 'currentDocument.exists=false', {
        method: 'PATCH',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ fields: aCampos(datos) }),
      });
      if (r.ok) return true;
      // 409 ALREADY_EXISTS / 400 FAILED_PRECONDITION cuando ya existe
      if (r.status === 409) return false;
      if (r.status === 400) {
        const t = await r.text();
        if (/FAILED_PRECONDITION|already exists/i.test(t)) return false;
        throw new Error('firestore crear: 400');
      }
      throw new Error('firestore crear: ' + r.status);
    },
    async actualizarCampos(ruta, datos) {
      const mascara = Object.keys(datos).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
      const r = await fetchFn(url(ruta) + '?' + mascara, {
        method: 'PATCH',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ fields: aCampos(datos) }),
      });
      if (!r.ok) throw new Error('firestore actualizar: ' + r.status);
    },
  };
};
