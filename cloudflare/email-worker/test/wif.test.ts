
// Autenticación sin llaves (Workload Identity Federation). Clave RSA generada solo para la prueba.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { firmarJwtWif, leerConfigWif, obtenerCredenciales, obtenerTokenWif, type ConfigWif } from '../src/firestore';
import { tokenFirestore, limpiarCacheToken } from '../src/index';

let cfg: ConfigWif;
let publica: CryptoKey;

const pem = (b64: string, tipo: string) => '-----BEGIN ' + tipo + '-----\n' + (b64.match(/.{1,64}/g) ?? []).join('\n') + '\n-----END ' + tipo + '-----\n';

beforeAll(async () => {
  const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const priv = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', par.privateKey) as ArrayBuffer)));
  publica = par.publicKey;
  cfg = {
    project_id: 'proyecto-prueba',
    service_account_email: 'worker@proyecto-prueba.iam.gserviceaccount.com',
    audience: 'https://iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/pool/providers/prov',
    issuer: 'https://findream.app/oidc/email-worker',
    key_id: 'cf-email-worker-1',
    private_key: pem(priv, 'PRIVATE KEY'),
  };
});

const dec = (s: string) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));

interface Llamada { url: string; init?: RequestInit }

const fetchFalso = (opciones: { sts?: number; ic?: number; expireTime?: string } = {}) => {
  const llamadas: Llamada[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    llamadas.push({ url, init });
    if (url.startsWith('https://sts.googleapis.com/')) {
      if (opciones.sts && opciones.sts !== 200) return new Response('{}', { status: opciones.sts });
      return Response.json({ access_token: 'federado', expires_in: 3600 });
    }
    if (url.startsWith('https://iamcredentials.googleapis.com/')) {
      if (opciones.ic && opciones.ic !== 200) return new Response('{}', { status: opciones.ic });
      return Response.json({ accessToken: 'token-sa-' + llamadas.length, expireTime: opciones.expireTime ?? new Date(Date.now() + 3600_000).toISOString() });
    }
    if (url.startsWith('https://oauth2.googleapis.com/')) return Response.json({ access_token: 'token-llave' });
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
  return { f, llamadas };
};

describe('JWT para WIF', () => {
  it('firma un JWT RS256 verificable con los datos esperados', async () => {
    const ahora = Date.parse('2026-12-18T03:00:00Z');
    const jwt = await firmarJwtWif(cfg, ahora);
    const [h, p, s] = jwt.split('.');
    expect(dec(h)).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'cf-email-worker-1' });
    const iat = Math.floor(ahora / 1000);
    expect(dec(p)).toEqual({ iss: cfg.issuer, sub: 'findream-email-worker', aud: cfg.audience, iat, exp: iat + 300 });
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publica, Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), new TextEncoder().encode(h + '.' + p));
    expect(ok).toBe(true);
  });
  it('acepta la clave con saltos de línea escapados', async () => {
    const jwt = await firmarJwtWif({ ...cfg, private_key: cfg.private_key.replace(/\n/g, '\\n') });
    expect(jwt.split('.')).toHaveLength(3);
  });
  it('rechaza una configuración incompleta', () => {
    expect(() => leerConfigWif(JSON.stringify({ project_id: 'x' }))).toThrow(/incompleto/);
  });
});

describe('intercambio de tokens', () => {
  it('cambia el JWT en STS y luego pide el token de la cuenta de servicio', async () => {
    const { f, llamadas } = fetchFalso({ expireTime: '2026-12-18T04:00:00Z' });
    const r = await obtenerTokenWif(cfg, f);
    expect(r).toEqual({ token: 'token-sa-2', vence: Date.parse('2026-12-18T04:00:00Z') });
    expect(llamadas.map(l => l.url)).toEqual([
      'https://sts.googleapis.com/v1/token',
      'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/worker%40proyecto-prueba.iam.gserviceaccount.com:generateAccessToken',
    ]);
    const cuerpoSts = JSON.parse(String(llamadas[0].init?.body));
    expect(cuerpoSts).toMatchObject({
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
      audience: '//iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/pool/providers/prov',
    });
    expect(dec(cuerpoSts.subjectToken.split('.')[1]).sub).toBe('findream-email-worker');
    expect((llamadas[1].init?.headers as Record<string, string>).authorization).toBe('Bearer federado');
    expect(JSON.parse(String(llamadas[1].init?.body))).toEqual({ scope: ['https://www.googleapis.com/auth/datastore'] });
  });
  it('informa errores de STS o de IAM Credentials sin incluir tokens', async () => {
    await expect(obtenerTokenWif(cfg, fetchFalso({ sts: 400 }).f)).rejects.toThrow('STS: 400');
    await expect(obtenerTokenWif(cfg, fetchFalso({ ic: 403 }).f)).rejects.toThrow('IAM Credentials: 403');
  });
  it('prefiere WIF y usa la cuenta de servicio con llave solo como alternativa', async () => {
    const a = fetchFalso();
    expect(await obtenerCredenciales({ FIREBASE_WIF_CONFIG: JSON.stringify(cfg) }, a.f)).toMatchObject({ projectId: 'proyecto-prueba' });
    expect(a.llamadas[0].url).toContain('sts.googleapis.com');
    await expect(obtenerCredenciales({}, fetchFalso().f)).rejects.toThrow(/faltan credenciales/);
  });
});

describe('caché del token', () => {
  beforeEach(() => limpiarCacheToken());
  it('reutiliza el token hasta 60 s antes de vencer', async () => {
    const t0 = Date.parse('2026-12-18T03:00:00Z');
    const { f, llamadas } = fetchFalso({ expireTime: new Date(t0 + 3600_000).toISOString() });
    const env = { FIREBASE_WIF_CONFIG: JSON.stringify(cfg) };
    const a = await tokenFirestore(env, f, t0);
    const b = await tokenFirestore(env, f, t0 + 30 * 60_000);
    expect(b.token).toBe(a.token);
    expect(llamadas).toHaveLength(2);
    await tokenFirestore(env, f, t0 + 3600_000 - 30_000);
    expect(llamadas).toHaveLength(4);
  });
});
