import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { idSuscripcion } from '../../api/_lib/push/logica';

// Endpoints /api/push/* con Firebase Admin, la guardia de seguridad y el cron simulados.
const PUB = 'BOgQPtxEl_xeU-GjteJdqJoS4-lRAHgHFny1Ao9BDvMDH0Ova-WUi54Vuj1yZMY5dgBXsaVCalqJShMA2CjIdWs';
const SA = { project_id: 'p', client_email: 'push@p.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n' };

const h = vi.hoisted(() => {
  const store = new Map<string, any>();
  const db = {
    store,
    collection: (_c: string) => ({ doc: (id: string) => ({ id }) }),
    runTransaction: async (fn: any) => fn({
      get: async (r: any) => ({ exists: store.has(r.id), get: (f: string) => store.get(r.id)?.[f] }),
      set: (r: any, v: any) => store.set(r.id, v),
      delete: (r: any) => store.delete(r.id),
    }),
  };
  const estado: { usuario: { uid: string } | null } = { usuario: { uid: 'u1' } };
  const ejecutar = vi.fn(async (_deps?: unknown) => ({ usuarios: 0, documentos: 0, alertas: 0, enviadas: 0, fallidas: 0, expiradas: 0 }));
  return { db, estado, ejecutar };
});

vi.mock('../../api/_lib/security.js', () => ({
  guardRequest: async (_req: any, res: any) => {
    if (!h.estado.usuario) { res.status(401).json({ error: 'Autenticacion requerida' }); return null; }
    return h.estado.usuario;
  },
  getFirebaseProjectId: () => 'p',
}));
vi.mock('../../api/_lib/push/servicios.js', () => ({
  firestoreServidor: async () => h.db,
  recordarTokenOidc: () => {},
  depsReales: async () => ({}),
}));
vi.mock('../../api/_lib/push/cron.js', () => ({ ejecutarCron: (d: unknown) => h.ejecutar(d) }));

const resFalsa = () => {
  const r: any = { code: 0, body: undefined, headers: {} as Record<string, any> };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = (k: string, v: any) => { r.headers[k] = v; return r; };
  r.end = () => r;
  return r;
};
const ENV = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'FIREBASE_SERVICE_ACCOUNT', 'CRON_SECRET', 'GCP_PROJECT_NUMBER', 'GCP_WORKLOAD_IDENTITY_POOL_ID', 'GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'GCP_SERVICE_ACCOUNT_EMAIL', 'GCP_OIDC_AUDIENCE'];
const guardado: Record<string, string | undefined> = {};
const configurar = (modo: 'llave' | 'gcp' = 'llave') => {
  process.env.VAPID_PUBLIC_KEY = PUB; process.env.VAPID_PRIVATE_KEY = 'x'; process.env.VAPID_SUBJECT = 'mailto:a@b.co';
  process.env.CRON_SECRET = 's'.repeat(32);
  if (modo === 'llave') process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(SA);
  else {
    process.env.GCP_PROJECT_NUMBER = '123456789012';
    process.env.GCP_WORKLOAD_IDENTITY_POOL_ID = 'vercel';
    process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID = 'vercel-findream';
    process.env.GCP_SERVICE_ACCOUNT_EMAIL = 'findream-push@p.iam.gserviceaccount.com';
  }
};

describe('endpoints /api/push/*', () => {
  beforeEach(() => { for (const k2 of ENV) { guardado[k2] = process.env[k2]; delete process.env[k2]; } h.estado.usuario = { uid: 'u1' }; h.db.store.clear(); h.ejecutar.mockClear(); });
  afterEach(() => { for (const k2 of ENV) { if (guardado[k2] === undefined) delete process.env[k2]; else process.env[k2] = guardado[k2]; } });
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: PUB, auth: 'abcdefghijklmnop' } };

  it('subscribe sin configuración: 503 deshabilitado (la app sigue solo con notificaciones locales)', async () => {
    const { default: handler } = await import('../../api/_lib/push/subscribe');
    const res = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { subscription: sub } } as any, res);
    expect(res.code).toBe(503);
    expect(res.body.deshabilitado).toBe(true);
  });
  it('subscribe sin token: 401 (guardia de seguridad)', async () => {
    configurar(); h.estado.usuario = null;
    const { default: handler } = await import('../../api/_lib/push/subscribe');
    const res = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { subscription: sub } } as any, res);
    expect(res.code).toBe(401);
  });
  it('subscribe válido guarda uid, llaves y preferencias; cuerpo inválido -> 400', async () => {
    configurar();
    const { default: handler } = await import('../../api/_lib/push/subscribe');
    const res = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { subscription: sub, idioma: 'EN', ocultarMontos: false } } as any, res);
    expect(res.code).toBe(200);
    const guardada = h.db.store.get(idSuscripcion(sub.endpoint));
    expect(guardada).toMatchObject({ uid: 'u1', endpoint: sub.endpoint, idioma: 'EN', ocultarMontos: false });
    const mal = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { subscription: { endpoint: 'http://x' } } } as any, mal);
    expect(mal.code).toBe(400);
  });
  it('unsubscribe solo borra suscripciones del mismo usuario', async () => {
    configurar();
    h.db.store.set(idSuscripcion(sub.endpoint), { uid: 'otro' });
    const { default: handler } = await import('../../api/_lib/push/unsubscribe');
    const res = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { endpoint: sub.endpoint } } as any, res);
    expect(res.body).toEqual({ ok: true, borrada: false });
    expect(h.db.store.has(idSuscripcion(sub.endpoint))).toBe(true);
    h.db.store.set(idSuscripcion(sub.endpoint), { uid: 'u1' });
    const res2 = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { endpoint: sub.endpoint } } as any, res2);
    expect(res2.body).toEqual({ ok: true, borrada: true });
  });
  it('subscribe con federación OIDC (sin llave JSON) también funciona', async () => {
    configurar('gcp');
    const { default: handler } = await import('../../api/_lib/push/subscribe');
    const res = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { subscription: sub } } as any, res);
    expect(res.code).toBe(200);
  });
  it('solo VAPID sin credenciales de Google: 503 deshabilitado', async () => {
    configurar('llave'); delete process.env.FIREBASE_SERVICE_ACCOUNT;
    const { default: handler } = await import('../../api/_lib/push/subscribe');
    const res = resFalsa();
    await handler({ method: 'POST', headers: {}, body: { subscription: sub } } as any, res);
    expect(res.code).toBe(503);
  });
  it('cron sin CRON_SECRET: no hace nada (200 deshabilitado)', async () => {
    const { default: handler } = await import('../../api/push/cron');
    const res = resFalsa();
    await handler({ method: 'GET', headers: {} } as any, res);
    expect(res.code).toBe(200);
    expect(res.body.deshabilitado).toBeTruthy();
    expect(h.ejecutar).not.toHaveBeenCalled();
  });
  it('cron con secreto incorrecto: 401', async () => {
    configurar();
    const { default: handler } = await import('../../api/push/cron');
    const res = resFalsa();
    await handler({ method: 'GET', headers: { authorization: 'Bearer malo' } } as any, res);
    expect(res.code).toBe(401);
    expect(h.ejecutar).not.toHaveBeenCalled();
  });
  it('cron con secreto pero sin VAPID/cuenta: 200 deshabilitado con la lista de faltantes', async () => {
    process.env.CRON_SECRET = 's'.repeat(32);
    const { default: handler } = await import('../../api/push/cron');
    const res = resFalsa();
    await handler({ method: 'GET', headers: { authorization: `Bearer ${'s'.repeat(32)}` } } as any, res);
    expect(res.body.faltantes.join(' ')).toMatch(/FIREBASE_SERVICE_ACCOUNT.*GCP_PROJECT_NUMBER/);
    expect(h.ejecutar).not.toHaveBeenCalled();
  });
  it('cron configurado y autorizado: ejecuta', async () => {
    configurar();
    const { default: handler } = await import('../../api/push/cron');
    const res = resFalsa();
    await handler({ method: 'GET', headers: { authorization: `Bearer ${'s'.repeat(32)}` } } as any, res);
    expect(res.code).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(h.ejecutar).toHaveBeenCalledTimes(1);
  });
});

