import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { SignJWT, generateKeyPair } from 'jose';

type KeyLike = CryptoKey;

const PROJECT = 'proyecto-prueba';

// Las llaves publicas de Google (JWKS) se reemplazan por un par RSA local: asi jwtVerify
// corre de verdad (firma, issuer, audience, exp) sin red.
let privateKey: KeyLike;
let otherPrivateKey: KeyLike;
vi.mock('jose', async importOriginal => {
  const real = await importOriginal<typeof import('jose')>();
  return {
    ...real,
    createRemoteJWKSet: () => async () => (globalThis as any).__testPublicKey,
  };
});

import {
  getAllowedOrigins,
  getFirebaseProjectId,
  applyCors,
  checkRateLimit,
  verifyFirebaseIdToken,
  guardRequest,
} from '../../api/_lib/security';

const ENV_KEYS = [
  'ALLOWED_ORIGINS',
  'VERCEL_URL',
  'VERCEL_BRANCH_URL',
  'VERCEL_PROJECT_PRODUCTION_URL',
  'FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_PROJECT_ID',
] as const;

const savedEnv: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

beforeAll(async () => {
  const a = await generateKeyPair('RS256');
  const b = await generateKeyPair('RS256');
  privateKey = a.privateKey;
  otherPrivateKey = b.privateKey;
  (globalThis as any).__testPublicKey = a.publicKey;
});

interface TokenOpts {
  sub?: string | null;
  iss?: string;
  aud?: string;
  exp?: string | number;
  key?: KeyLike;
  claims?: Record<string, unknown>;
  alg?: string;
}
async function makeToken(o: TokenOpts = {}): Promise<string> {
  const jwt = new SignJWT({ firebase: { sign_in_provider: 'google.com' }, email: 'a@b.co', ...o.claims });
  jwt.setProtectedHeader({ alg: o.alg ?? 'RS256' });
  if (o.sub !== null) jwt.setSubject(o.sub ?? 'uid-1');
  jwt.setIssuer(o.iss ?? `https://securetoken.google.com/${PROJECT}`);
  jwt.setAudience(o.aud ?? PROJECT);
  jwt.setIssuedAt();
  jwt.setExpirationTime(o.exp ?? '1h');
  return jwt.sign(o.key ?? privateKey);
}

// Doble minimo de req/res (compatible con VercelRequest/VercelResponse y Express)
function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, any>,
    body: undefined as any,
    ended: false,
    setHeader(n: string, v: any) {
      this.headers[n] = v;
      return this;
    },
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    json(b: any) {
      this.body = b;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
  return res;
}
const mockReq = (headers: Record<string, any> = {}, method = 'POST') => ({ method, headers });

describe('getAllowedOrigins', () => {
  it('por defecto permite produccion y localhost', () => {
    expect(getAllowedOrigins()).toEqual([
      'https://fin-dream.vercel.app',
      'http://localhost:3000',
      'http://localhost:5173',
    ]);
  });

  it('ALLOWED_ORIGINS reemplaza la lista base (recorta espacios, barra final y vacios)', () => {
    process.env.ALLOWED_ORIGINS = ' https://a.com/ , https://b.com,, ';
    expect(getAllowedOrigins()).toEqual(['https://a.com', 'https://b.com']);
  });

  it('agrega VERCEL_URL, VERCEL_BRANCH_URL y VERCEL_PROJECT_PRODUCTION_URL con https://', () => {
    process.env.VERCEL_URL = 'fin-dream-abc123.vercel.app';
    process.env.VERCEL_BRANCH_URL = 'fin-dream-git-mi-rama.vercel.app';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'fin-dream.vercel.app/';
    const o = getAllowedOrigins();
    expect(o).toContain('https://fin-dream-abc123.vercel.app');
    expect(o).toContain('https://fin-dream-git-mi-rama.vercel.app');
    expect(o).toContain('https://fin-dream.vercel.app'); // sin barra final
    expect(o).toContain('http://localhost:5173');
  });

  it('las URLs del despliegue tambien se suman cuando hay ALLOWED_ORIGINS', () => {
    process.env.ALLOWED_ORIGINS = 'https://a.com';
    process.env.VERCEL_URL = 'preview.vercel.app';
    expect(getAllowedOrigins()).toEqual(['https://a.com', 'https://preview.vercel.app']);
  });

  it('ignora las variables de Vercel vacias', () => {
    process.env.VERCEL_URL = '';
    expect(getAllowedOrigins()).toHaveLength(3);
  });
});

describe('getFirebaseProjectId', () => {
  it('prefiere FIREBASE_PROJECT_ID sobre VITE_FIREBASE_PROJECT_ID', () => {
    process.env.FIREBASE_PROJECT_ID = 'servidor';
    process.env.VITE_FIREBASE_PROJECT_ID = 'cliente';
    expect(getFirebaseProjectId()).toBe('servidor');
  });
  it('usa VITE_FIREBASE_PROJECT_ID como respaldo', () => {
    process.env.VITE_FIREBASE_PROJECT_ID = 'cliente';
    expect(getFirebaseProjectId()).toBe('cliente');
  });
  it('devuelve undefined si no hay ninguna', () => {
    expect(getFirebaseProjectId()).toBeUndefined();
  });
});

describe('applyCors', () => {
  it('permite el origen de produccion y devuelve los encabezados CORS', () => {
    const res = mockRes();
    expect(applyCors(mockReq({ origin: 'https://fin-dream.vercel.app' }), res)).toBe(true);
    expect(res.headers['Access-Control-Allow-Origin']).toBe('https://fin-dream.vercel.app');
    expect(res.headers['Access-Control-Allow-Headers']).toContain('Authorization');
    expect(res.headers['Vary']).toBe('Origin');
  });

  it('acepta un origen con barra final', () => {
    const res = mockRes();
    expect(applyCors(mockReq({ origin: 'https://fin-dream.vercel.app/' }), res)).toBe(true);
  });

  it('rechaza un origen desconocido con 403', () => {
    const res = mockRes();
    expect(applyCors(mockReq({ origin: 'https://evil.example.com' }), res)).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ error: 'Origen no permitido' });
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('no confunde subdominios ni esquemas parecidos con origenes permitidos', () => {
    for (const origin of [
      'http://fin-dream.vercel.app',
      'https://fin-dream.vercel.app.evil.com',
      'https://evil-fin-dream.vercel.app',
      'null',
    ]) {
      const res = mockRes();
      expect(applyCors(mockReq({ origin }), res), origin).toBe(false);
    }
  });

  it('permite el despliegue de preview indicado por VERCEL_URL y VERCEL_BRANCH_URL', () => {
    process.env.VERCEL_URL = 'fin-dream-xyz.vercel.app';
    process.env.VERCEL_BRANCH_URL = 'fin-dream-git-rama.vercel.app';
    expect(applyCors(mockReq({ origin: 'https://fin-dream-xyz.vercel.app' }), mockRes())).toBe(true);
    expect(applyCors(mockReq({ origin: 'https://fin-dream-git-rama.vercel.app' }), mockRes())).toBe(true);
    expect(applyCors(mockReq({ origin: 'https://otro-preview.vercel.app' }), mockRes())).toBe(false);
  });

  it('sin encabezado Origin pasa (la autenticacion se exige despues)', () => {
    const res = mockRes();
    expect(applyCors(mockReq({}), res)).toBe(true);
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined();
  });
});

describe('checkRateLimit', () => {
  it('permite hasta el limite y luego bloquea', () => {
    const key = `rl-${Math.random()}`;
    expect(checkRateLimit(key, 2, 1000).ok).toBe(true);
    expect(checkRateLimit(key, 2, 1000).ok).toBe(true);
    const third = checkRateLimit(key, 2, 1000);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThanOrEqual(1);
  });

  it('reinicia el contador cuando pasa la ventana', () => {
    vi.useFakeTimers();
    try {
      const key = `rl-${Math.random()}`;
      checkRateLimit(key, 1, 1000);
      expect(checkRateLimit(key, 1, 1000).ok).toBe(false);
      vi.advanceTimersByTime(1500);
      expect(checkRateLimit(key, 1, 1000).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('los contadores son independientes por clave', () => {
    const a = `rl-a-${Math.random()}`;
    const b = `rl-b-${Math.random()}`;
    checkRateLimit(a, 1, 1000);
    expect(checkRateLimit(a, 1, 1000).ok).toBe(false);
    expect(checkRateLimit(b, 1, 1000).ok).toBe(true);
  });
});

describe('verifyFirebaseIdToken', () => {
  beforeEach(() => {
    process.env.FIREBASE_PROJECT_ID = PROJECT;
  });

  it('acepta un token valido y devuelve uid y correo', async () => {
    const user = await verifyFirebaseIdToken(await makeToken({ sub: 'abc', claims: { email: 'x@y.co' } }));
    expect(user.uid).toBe('abc');
    expect(user.email).toBe('x@y.co');
  });

  it('falla con status 500 si no hay project id configurado', async () => {
    delete process.env.FIREBASE_PROJECT_ID;
    await expect(verifyFirebaseIdToken(await makeToken())).rejects.toMatchObject({ status: 500 });
  });

  it('rechaza basura que no es un JWT', async () => {
    await expect(verifyFirebaseIdToken('no-es-un-jwt')).rejects.toBeDefined();
  });

  it('rechaza un token firmado con otra llave', async () => {
    await expect(verifyFirebaseIdToken(await makeToken({ key: otherPrivateKey }))).rejects.toBeDefined();
  });

  it('rechaza un token expirado', async () => {
    const past = Math.floor(Date.now() / 1000) - 3600;
    await expect(verifyFirebaseIdToken(await makeToken({ exp: past }))).rejects.toBeDefined();
  });

  it('rechaza un issuer de otro proyecto', async () => {
    await expect(
      verifyFirebaseIdToken(await makeToken({ iss: 'https://securetoken.google.com/otro' })),
    ).rejects.toBeDefined();
  });

  it('rechaza una audience de otro proyecto', async () => {
    await expect(verifyFirebaseIdToken(await makeToken({ aud: 'otro' }))).rejects.toBeDefined();
  });

  it('rechaza un token sin sub', async () => {
    await expect(verifyFirebaseIdToken(await makeToken({ sub: null }))).rejects.toThrow();
  });

  it('rechaza sesiones anonimas', async () => {
    const t = await makeToken({ claims: { firebase: { sign_in_provider: 'anonymous' } } });
    await expect(verifyFirebaseIdToken(t)).rejects.toThrow(/anonima/i);
  });

  it('rechaza auth_time en el futuro', async () => {
    const t = await makeToken({ claims: { auth_time: Math.floor(Date.now() / 1000) + 3600 } });
    await expect(verifyFirebaseIdToken(t)).rejects.toThrow(/auth_time/);
  });

  it('rechaza un token sin firma (alg none)', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const token = `${b64({ alg: 'none' })}.${b64({
      sub: 'x',
      iss: `https://securetoken.google.com/${PROJECT}`,
      aud: PROJECT,
      exp: now + 3600,
    })}.`;
    await expect(verifyFirebaseIdToken(token)).rejects.toBeDefined();
  });
});

describe('guardRequest', () => {
  const ORIGIN = 'https://fin-dream.vercel.app';
  beforeEach(() => {
    process.env.FIREBASE_PROJECT_ID = PROJECT;
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  const opts = () => ({ route: `ruta-${Math.random()}`, limit: 100 });

  it('rechaza origenes desconocidos con 403 antes de mirar el token', async () => {
    const res = mockRes();
    const token = await makeToken();
    const user = await guardRequest(
      mockReq({ origin: 'https://evil.com', authorization: `Bearer ${token}` }),
      res,
      opts(),
    );
    expect(user).toBeNull();
    expect(res.statusCode).toBe(403);
  });

  it('responde 204 a OPTIONS (preflight) sin exigir token', async () => {
    const res = mockRes();
    expect(await guardRequest(mockReq({ origin: ORIGIN }, 'OPTIONS'), res, opts())).toBeNull();
    expect(res.statusCode).toBe(204);
    expect(res.ended).toBe(true);
  });

  it.each(['GET', 'PUT', 'DELETE', undefined])('rechaza el metodo %s con 405', async method => {
    const res = mockRes();
    const req: any = { method, headers: { origin: ORIGIN, authorization: `Bearer ${await makeToken()}` } };
    expect(await guardRequest(req, res, opts())).toBeNull();
    expect(res.statusCode).toBe(405);
  });

  it('sin encabezado Authorization responde 401', async () => {
    const res = mockRes();
    expect(await guardRequest(mockReq({ origin: ORIGIN }), res, opts())).toBeNull();
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Autenticacion requerida' });
  });

  it.each(['Basic abc', 'Bearer', 'Bearer   ', 'token-sin-esquema', ''])(
    'Authorization mal formado (%j) responde 401',
    async authorization => {
      const res = mockRes();
      expect(await guardRequest(mockReq({ origin: ORIGIN, authorization }), res, opts())).toBeNull();
      expect(res.statusCode).toBe(401);
    },
  );

  it('token invalido responde 401', async () => {
    const res = mockRes();
    const user = await guardRequest(mockReq({ origin: ORIGIN, authorization: 'Bearer basura.token.malo' }), res, opts());
    expect(user).toBeNull();
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Token invalido o expirado' });
  });

  it('token firmado por otra llave responde 401', async () => {
    const res = mockRes();
    const t = await makeToken({ key: otherPrivateKey });
    expect(await guardRequest(mockReq({ origin: ORIGIN, authorization: `Bearer ${t}` }), res, opts())).toBeNull();
    expect(res.statusCode).toBe(401);
  });

  it('sesion anonima responde 401', async () => {
    const res = mockRes();
    const t = await makeToken({ claims: { firebase: { sign_in_provider: 'anonymous' } } });
    expect(await guardRequest(mockReq({ origin: ORIGIN, authorization: `Bearer ${t}` }), res, opts())).toBeNull();
    expect(res.statusCode).toBe(401);
  });

  it('sin FIREBASE_PROJECT_ID responde 500 (servidor mal configurado), no 401', async () => {
    delete process.env.FIREBASE_PROJECT_ID;
    const res = mockRes();
    const t = await makeToken();
    expect(await guardRequest(mockReq({ origin: ORIGIN, authorization: `Bearer ${t}` }), res, opts())).toBeNull();
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Servidor mal configurado' });
  });

  it('token valido: devuelve el usuario verificado (esquema Bearer sin importar mayusculas)', async () => {
    const res = mockRes();
    const t = await makeToken({ sub: 'uid-feliz' });
    const user = await guardRequest(mockReq({ origin: ORIGIN, authorization: `bearer ${t}` }), res, opts());
    expect(user?.uid).toBe('uid-feliz');
    expect(res.statusCode).toBe(200);
    expect(res.headers['Access-Control-Allow-Origin']).toBe(ORIGIN);
  });

  it('acepta peticiones sin Origin si traen un token valido', async () => {
    const res = mockRes();
    const t = await makeToken({ sub: 'sin-origen' });
    expect((await guardRequest(mockReq({ authorization: `Bearer ${t}` }), res, opts()))?.uid).toBe('sin-origen');
  });

  it('acepta el origen del preview de Vercel (VERCEL_URL)', async () => {
    process.env.VERCEL_URL = 'fin-dream-pr.vercel.app';
    const res = mockRes();
    const t = await makeToken();
    const user = await guardRequest(
      mockReq({ origin: 'https://fin-dream-pr.vercel.app', authorization: `Bearer ${t}` }),
      res,
      opts(),
    );
    expect(user).not.toBeNull();
  });

  it('aplica el rate limit por uid: 429 con Retry-After al pasar el limite', async () => {
    const o = { route: `rl-${Math.random()}`, limit: 2 };
    const t = await makeToken({ sub: 'uid-limitado' });
    const call = () => {
      const res = mockRes();
      return guardRequest(mockReq({ origin: ORIGIN, authorization: `Bearer ${t}` }), res, o).then(u => ({ u, res }));
    };
    expect((await call()).u).not.toBeNull();
    expect((await call()).u).not.toBeNull();
    const blocked = await call();
    expect(blocked.u).toBeNull();
    expect(blocked.res.statusCode).toBe(429);
    expect(blocked.res.headers['Retry-After']).toBeGreaterThan(0);
  });

  it('el rate limit no se comparte entre usuarios', async () => {
    const o = { route: `rl2-${Math.random()}`, limit: 1 };
    const run = async (sub: string) =>
      guardRequest(
        mockReq({ origin: ORIGIN, authorization: `Bearer ${await makeToken({ sub })}` }),
        mockRes(),
        o,
      );
    expect(await run('u1')).not.toBeNull();
    expect(await run('u2')).not.toBeNull();
    expect(await run('u1')).toBeNull();
  });
});
