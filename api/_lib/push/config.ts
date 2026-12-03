// Configuración de las notificaciones push del servidor (Web Push + Firebase Admin + cron).
// Todo es opcional: si falta algo, los endpoints responden "deshabilitado" y la app sigue
// funcionando igual que antes (avisos dentro de la app y notificaciones locales).

export interface CuentaServicio {
  project_id?: string;
  client_email: string;
  private_key: string;
}

export interface ConfigPush {
  vapid: { publica: string; privada: string; sujeto: string } | null;
  cuentaServicio: CuentaServicio | null;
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
  if (!cuentaServicio) faltantes.push('FIREBASE_SERVICE_ACCOUNT');
  const cronSecret = env.CRON_SECRET && env.CRON_SECRET.length >= 16 ? env.CRON_SECRET : null;
  if (!cronSecret) faltantes.push('CRON_SECRET (mínimo 16 caracteres)');
  const vapidOk = publica && privada && sujeto && /^(mailto:|https:\/\/)/.test(sujeto);
  return {
    vapid: vapidOk ? { publica, privada, sujeto } : null,
    cuentaServicio,
    cronSecret,
    faltantes,
  };
};
