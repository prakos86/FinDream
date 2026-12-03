// Configuración de las notificaciones push del servidor (Web Push + Firebase Admin + cron).
// Todo es opcional: si falta algo, los endpoints responden "deshabilitado" y la app sigue
// funcionando igual que antes (avisos dentro de la app y notificaciones locales).

export interface CuentaServicio {
  project_id?: string;
  client_email: string;
  private_key: string;
}

/** Federación sin llaves: token OIDC de Vercel -> Workload Identity Federation de Google -> cuenta de servicio. */
export interface ConfigGcp {
  numeroProyecto: string;
  poolId: string;
  proveedorId: string;
  cuentaServicioEmail: string;
  /** Audiencia personalizada del token (solo si el proveedor usa "Default audience"); si no, la de Vercel por defecto. */
  audiencia: string | null;
}

export interface ConfigPush {
  vapid: { publica: string; privada: string; sujeto: string } | null;
  /** Llave JSON de una cuenta de servicio (alternativa; no se puede crear con la política de la organización). */
  cuentaServicio: CuentaServicio | null;
  /** Federación OIDC (recomendada, sin llaves). Tiene prioridad si ambas están configuradas. */
  gcp: ConfigGcp | null;
  /** Cómo se autentica Firestore: `gcp` (OIDC), `cuenta` (llave JSON) o `null` (push deshabilitado). */
  credencial: 'gcp' | 'cuenta' | null;
  cronSecret: string | null;
  /** Nombres de variables que faltan o son inválidas (para el log / respuesta). */
  faltantes: string[];
}

type Env = Record<string, string | undefined>;

/** Lee FIREBASE_SERVICE_ACCOUNT: JSON tal cual o en base64. Devuelve null si falta o es inválida. */
export const leerCuentaServicio = (raw: string | undefined): CuentaServicio | null => {
  if (!raw || !raw.trim()) return null;
  const intentos = [raw.trim()];
  try { intentos.push(Buffer.from(raw.trim(), 'base64').toString('utf8')); } catch { /* no es base64 */ }
  for (const t of intentos) {
    try {
      const j = JSON.parse(t);
      if (j && typeof j.client_email === 'string' && typeof j.private_key === 'string') {
        return { project_id: j.project_id, client_email: j.client_email, private_key: j.private_key.replace(/\\n/g, '\n') };
      }
    } catch { /* siguiente */ }
  }
  return null;
};

const VARIABLES_GCP = [
  'GCP_PROJECT_NUMBER',
  'GCP_WORKLOAD_IDENTITY_POOL_ID',
  'GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID',
  'GCP_SERVICE_ACCOUNT_EMAIL',
] as const;

/** Lee la configuración de federación; `faltantes` lista lo que falta o es inválido (vacío si no hay nada configurado). */
export const leerConfigGcp = (env: Env = process.env): { gcp: ConfigGcp | null; faltantes: string[] } => {
  const numeroProyecto = (env.GCP_PROJECT_NUMBER || '').trim();
  const poolId = (env.GCP_WORKLOAD_IDENTITY_POOL_ID || '').trim();
  const proveedorId = (env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID || '').trim();
  const cuentaServicioEmail = (env.GCP_SERVICE_ACCOUNT_EMAIL || '').trim();
  const audiencia = (env.GCP_OIDC_AUDIENCE || '').trim() || null;
  if (!numeroProyecto && !poolId && !proveedorId && !cuentaServicioEmail) return { gcp: null, faltantes: [] };
  const faltantes: string[] = [];
  if (!/^\d{6,20}$/.test(numeroProyecto)) faltantes.push('GCP_PROJECT_NUMBER (número del proyecto, solo dígitos)');
  if (!/^[a-z][a-z0-9-]{2,30}[a-z0-9]$/.test(poolId)) faltantes.push('GCP_WORKLOAD_IDENTITY_POOL_ID');
  if (!/^[a-z][a-z0-9-]{2,30}[a-z0-9]$/.test(proveedorId)) faltantes.push('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID');
  if (!/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(cuentaServicioEmail)) faltantes.push('GCP_SERVICE_ACCOUNT_EMAIL');
  if (faltantes.length > 0) return { gcp: null, faltantes };
  return { gcp: { numeroProyecto, poolId, proveedorId, cuentaServicioEmail, audiencia }, faltantes: [] };
};

/** Audiencia (`audience`) del cliente de cuenta externa para Google STS. */
export const audienciaProveedor = (g: Pick<ConfigGcp, 'numeroProyecto' | 'poolId' | 'proveedorId'>): string =>
  `//iam.googleapis.com/projects/${g.numeroProyecto}/locations/global/workloadIdentityPools/${g.poolId}/providers/${g.proveedorId}`;

/** URL para generar el token de acceso de la cuenta de servicio suplantada. */
export const urlSuplantacion = (email: string): string =>
  `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${email}:generateAccessToken`;

export { VARIABLES_GCP };

export const leerConfigPush = (env: Env = process.env): ConfigPush => {
  const faltantes: string[] = [];
  const publica = env.VAPID_PUBLIC_KEY || env.VITE_VAPID_PUBLIC_KEY || '';
  const privada = env.VAPID_PRIVATE_KEY || '';
  const sujeto = env.VAPID_SUBJECT || '';
  if (!publica) faltantes.push('VAPID_PUBLIC_KEY');
  if (!privada) faltantes.push('VAPID_PRIVATE_KEY');
  if (!sujeto) faltantes.push('VAPID_SUBJECT');
  else if (!/^(mailto:|https:\/\/)/.test(sujeto)) faltantes.push('VAPID_SUBJECT (debe empezar con mailto: o https://)');
  const cuentaServicio = leerCuentaServicio(env.FIREBASE_SERVICE_ACCOUNT);
  const g = leerConfigGcp(env);
  if (!cuentaServicio && !g.gcp) {
    // Si ya empezaron a configurar la federación, se listan sus variables pendientes.
    if (g.faltantes.length > 0) faltantes.push(...g.faltantes);
    else faltantes.push('FIREBASE_SERVICE_ACCOUNT o las GCP_* (' + VARIABLES_GCP.join(', ') + ')');
  }
  const cronSecret = env.CRON_SECRET && env.CRON_SECRET.length >= 16 ? env.CRON_SECRET : null;
  if (!cronSecret) faltantes.push('CRON_SECRET (mínimo 16 caracteres)');
  const vapidOk = publica && privada && sujeto && /^(mailto:|https:\/\/)/.test(sujeto);
  return {
    vapid: vapidOk ? { publica, privada, sujeto } : null,
    cuentaServicio,
    gcp: g.gcp,
    credencial: g.gcp ? 'gcp' : cuentaServicio ? 'cuenta' : null,
    cronSecret,
    faltantes,
  };
};
