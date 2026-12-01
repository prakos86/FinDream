// Seguridad compartida para las funciones /api/gemini/* (Vercel) y server.ts (dev).
// - CORS con lista blanca de origenes (ALLOWED_ORIGINS).
// - Autenticacion obligatoria: `Authorization: Bearer <Firebase ID token>`,
//   verificado con las llaves publicas (JWKS) de Google via `jose`; no requiere
//   cuenta de servicio ni secretos.
// - Limite de peticiones por uid (en memoria, ver nota abajo).
// Los archivos bajo api/_lib no se publican como funciones (prefijo "_").
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://fin-dream.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
const getJwks = () => {
  if (!jwks) jwks = createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  return jwks;
};

export const getFirebaseProjectId = (): string | undefined =>
  process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || undefined;

// El propio despliegue de Vercel (preview o produccion) siempre puede llamarse a si mismo.
const ownDeploymentOrigins = (): string[] =>
  [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter((h): h is string => Boolean(h))
    .map(h => `https://${h.replace(/\/$/, '')}`);

export const getAllowedOrigins = (): string[] => {
  const raw = process.env.ALLOWED_ORIGINS;
  const base = raw
    ? raw.split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS;
  return [...base, ...ownDeploymentOrigins()];
};

export interface VerifiedUser {
  uid: string;
  email?: string;
  claims: JWTPayload;
}

/** Verifica un ID token de Firebase (firma, issuer, audience, exp). Rechaza sesiones anonimas. */
export async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const projectId = getFirebaseProjectId();
  if (!projectId) throw Object.assign(new Error('FIREBASE_PROJECT_ID no configurado'), { status: 500 });

  const { payload } = await jwtVerify(token, getJwks(), {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });

  if (!payload.sub || typeof payload.sub !== 'string') throw new Error('Token sin sub');
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 60) {
    throw new Error('auth_time en el futuro');
  }
  const provider = (payload as any).firebase?.sign_in_provider;
  if (provider === 'anonymous') throw new Error('Sesion anonima no permitida');

  return { uid: payload.sub, email: (payload as any).email, claims: payload };
}

// ---- Rate limit por uid ----
// NOTA: es un limite en memoria por instancia. En Vercel cada instancia "tibia"
// tiene su propio contador y se reinicia en cold starts, asi que es un freno
// basico (best-effort), no una garantia global. Para un limite estricto se
// necesitaria un almacen compartido (p. ej. Upstash/Vercel KV).
const buckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.resetAt) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k);
  }
  return { ok: b.count <= limit, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
}

// Tipos minimos compatibles con VercelRequest/VercelResponse y Express.
interface ReqLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}
interface ResLike {
  setHeader(name: string, value: string | number): any;
  status(code: number): ResLike;
  json(body: any): any;
  end(): any;
}

const headerValue = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

/** Aplica CORS con lista blanca. Devuelve false si el origen no esta permitido (ya respondio 403). */
export function applyCors(req: ReqLike, res: ResLike): boolean {
  const origin = headerValue(req.headers['origin']);
  res.setHeader('Vary', 'Origin');
  if (!origin) return true; // peticiones sin Origin (mismo origen / no navegador): igual requieren token
  const allowed = getAllowedOrigins();
  if (!allowed.includes(origin.replace(/\/$/, ''))) {
    res.status(403).json({ error: 'Origen no permitido' });
    return false;
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '600');
  return true;
}

export interface GuardOptions {
  /** Nombre de la ruta para separar contadores. */
  route: string;
  /** Peticiones permitidas por uid dentro de la ventana. */
  limit: number;
  /** Ventana en ms (por defecto 10 minutos). */
  windowMs?: number;
}

/**
 * Guardia comun para cada handler: CORS, metodo POST, ID token valido y rate limit por uid.
 * Devuelve el usuario verificado, o null si ya respondio (OPTIONS / error).
 */
export async function guardRequest(req: ReqLike, res: ResLike, opts: GuardOptions): Promise<VerifiedUser | null> {
  if (!applyCors(req, res)) return null;

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return null;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return null;
  }

  const authHeader = headerValue(req.headers['authorization']) || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Autenticacion requerida' });
    return null;
  }

  let user: VerifiedUser;
  try {
    user = await verifyFirebaseIdToken(match[1].trim());
  } catch (e: any) {
    if (e?.status === 500) {
      console.error('[auth] Configuracion faltante:', e.message);
      res.status(500).json({ error: 'Servidor mal configurado' });
    } else {
      res.status(401).json({ error: 'Token invalido o expirado' });
    }
    return null;
  }

  const rl = checkRateLimit(`${opts.route}:${user.uid}`, opts.limit, opts.windowMs ?? 10 * 60 * 1000);
  if (!rl.ok) {
    res.setHeader('Retry-After', rl.retryAfterSec);
    res.status(429).json({ error: 'Has alcanzado el límite de consultas. Intenta de nuevo más tarde.' });
    return null;
  }

  return user;
}
