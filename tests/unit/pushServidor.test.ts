import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { audienciaProveedor, leerConfigGcp, leerConfigPush, leerCuentaServicio, urlSuplantacion } from '../../api/_lib/push/config';
import { crearClienteGcp, webPushDeModulo } from '../../api/_lib/push/servicios';
import { crearEnviador } from '../../api/_lib/push/servicios';
import {
  CAMPO_ALERTAS,
  CAMPO_PENDIENTES,
  idSuscripcion,
  payloadDeAlerta,
  planificarDocumento,
  secretoValido,
  validarSuscripcion,
  type DocSuscripcion,
} from '../../api/_lib/push/logica';
import { ejecutarCron, type DepsCron } from '../../api/_lib/push/cron';
import { avanzarAlertas, claveAlerta, sembrarAlertas, type Presupuesto } from '../../src/presupuestos';
import { base64UrlABytes, clavePublicaValida, darDeBajaPush, sincronizarPush, type DepsPush } from '../../src/pushServidor';
import type { Transaccion } from '../../src/types';

const raiz = join(__dirname, '..', '..');
const HOY = new Date(2026, 11, 3, 18, 0, 0);
const MES = '2026-12';
const pre = (categoria: string | null, limite: number, moneda: 'COP' | 'CLP' = 'COP'): Presupuesto =>
  ({ id: `p-${categoria}-${moneda}`, moneda, categoria, limite, creadoEn: '' });
const gasto = (monto: number, categoria = 'Alimentación', fecha = '2026-12-02', id = `g${monto}${categoria}`): Transaccion =>
  ({ id, tipo: 'Gasto', monto, categoria, fecha, descripcion: id });
const k = (cat: string | null, u: 80 | 100, moneda: 'COP' | 'CLP' = 'COP', mes = MES) => claveAlerta(mes, moneda, cat, u);

// Llave pública VAPID válida (65 bytes, empieza con 0x04).
const PUB = 'BOgQPtxEl_xeU-GjteJdqJoS4-lRAHgHFny1Ao9BDvMDH0Ova-WUi54Vuj1yZMY5dgBXsaVCalqJShMA2CjIdWs';
const SA = { project_id: 'p', client_email: 'push@p.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n' };

// ---------------------------------------------------------------------------
describe('configuración (todo opcional)', () => {
  it('sin variables: todo deshabilitado y lista lo que falta', () => {
    const c = leerConfigPush({});
    expect(c.vapid).toBeNull();
    expect(c.cuentaServicio).toBeNull();
    expect(c.cronSecret).toBeNull();
    expect(c.faltantes.join(' ')).toMatch(/VAPID_PUBLIC_KEY.*VAPID_PRIVATE_KEY.*VAPID_SUBJECT.*FIREBASE_SERVICE_ACCOUNT.*CRON_SECRET/);
  });
  it('con todo configurado (cuenta de servicio en JSON o base64)', () => {
    const env = { VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: 'x', VAPID_SUBJECT: 'mailto:a@b.co', FIREBASE_SERVICE_ACCOUNT: JSON.stringify(SA), CRON_SECRET: 'a'.repeat(32) };
    const c = leerConfigPush(env);
    expect(c.faltantes).toEqual([]);
    expect(c.cuentaServicio?.private_key).toContain('\n');
    expect(leerConfigPush({ ...env, FIREBASE_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(SA)).toString('base64') }).cuentaServicio?.client_email).toBe(SA.client_email);
  });
  it('rechaza sujeto VAPID sin mailto/https, cuenta inválida y CRON_SECRET corto', () => {
    expect(leerConfigPush({ VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: 'x', VAPID_SUBJECT: 'a@b.co' }).vapid).toBeNull();
    expect(leerCuentaServicio('{"x":1}')).toBeNull();
    expect(leerCuentaServicio('no-json')).toBeNull();
    expect(leerConfigPush({ CRON_SECRET: 'corto' }).cronSecret).toBeNull();
  });
});

const GCP_ENV = {
  GCP_PROJECT_NUMBER: '123456789012',
  GCP_WORKLOAD_IDENTITY_POOL_ID: 'vercel',
  GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: 'vercel-findream',
  GCP_SERVICE_ACCOUNT_EMAIL: 'findream-push@project-08353d86-fe8c-46ce-957.iam.gserviceaccount.com',
};
const BASE_ENV = { VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: 'x', VAPID_SUBJECT: 'mailto:a@b.co', CRON_SECRET: 'a'.repeat(32) };

describe('federación OIDC de Vercel -> Google (sin llaves)', () => {
  it('con las 4 variables GCP_* queda lista, sin FIREBASE_SERVICE_ACCOUNT', () => {
    const c = leerConfigPush({ ...BASE_ENV, ...GCP_ENV });
    expect(c.faltantes).toEqual([]);
    expect(c.credencial).toBe('gcp');
    expect(c.cuentaServicio).toBeNull();
    expect(c.gcp).toMatchObject({ numeroProyecto: '123456789012', poolId: 'vercel', proveedorId: 'vercel-findream', audiencia: null });
  });
  it('tiene prioridad sobre la llave JSON si están las dos', () => {
    const c = leerConfigPush({ ...BASE_ENV, ...GCP_ENV, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(SA) });
    expect(c.credencial).toBe('gcp');
  });
  it('sin GCP_* pero con llave JSON: usa la llave (alternativa)', () => {
    expect(leerConfigPush({ ...BASE_ENV, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(SA) }).credencial).toBe('cuenta');
  });
  it('configuración parcial o inválida: deshabilitado y dice qué falta', () => {
    const parcial = leerConfigPush({ ...BASE_ENV, GCP_PROJECT_NUMBER: '123456789012' });
    expect(parcial.credencial).toBeNull();
    expect(parcial.faltantes.join(' ')).toMatch(/GCP_WORKLOAD_IDENTITY_POOL_ID.*GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID.*GCP_SERVICE_ACCOUNT_EMAIL/);
    expect(leerConfigGcp({ ...GCP_ENV, GCP_PROJECT_NUMBER: 'project-08353d86-fe8c' }).gcp).toBeNull(); // el ID no sirve: se necesita el número
    expect(leerConfigGcp({ ...GCP_ENV, GCP_SERVICE_ACCOUNT_EMAIL: 'otro@gmail.com' }).gcp).toBeNull();
    expect(leerConfigGcp({}).faltantes).toEqual([]);
  });
  it('audiencia opcional (Default audience del proveedor)', () => {
    const aud = 'https://iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel/providers/vercel-findream';
    expect(leerConfigGcp({ ...GCP_ENV, GCP_OIDC_AUDIENCE: aud }).gcp?.audiencia).toBe(aud);
  });
  it('audiencia del proveedor y URL de suplantación con el formato de Google', () => {
    const g = leerConfigGcp(GCP_ENV).gcp!;
    expect(audienciaProveedor(g)).toBe('//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel/providers/vercel-findream');
    expect(urlSuplantacion(g.cuentaServicioEmail)).toBe(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${GCP_ENV.GCP_SERVICE_ACCOUNT_EMAIL}:generateAccessToken`);
  });
  it('el cliente de cuenta externa pide el token OIDC de Vercel y lo cambia en STS + suplantación', async () => {
    const g = leerConfigGcp({ ...GCP_ENV, GCP_OIDC_AUDIENCE: 'https://aud.example' }).gcp!;
    const tokenOidc = vi.fn(async (_aud: string | null) => 'jwt-de-vercel');
    const llamadas: Array<{ url: string; body: string }> = [];
    const transporter: any = { interceptors: { request: { add() {} }, response: { add() {} } }, defaults: {} };
    transporter.request = vi.fn(async (opts: any) => {
      const u = String(opts.url);
      llamadas.push({ url: u, body: typeof opts.data === 'string' ? opts.data : opts.data instanceof URLSearchParams ? opts.data.toString() : JSON.stringify(opts.data ?? opts.body ?? '') });
      const data = u.startsWith('https://sts.googleapis.com')
        ? { access_token: 'sts-token', token_type: 'Bearer', expires_in: 3600, issued_token_type: 'urn:ietf:params:oauth:token-type:access_token' }
        : { accessToken: 'token-cuenta-servicio', expireTime: new Date(Date.now() + 3600_000).toISOString() };
      return { data, status: 200, headers: new Headers(), config: opts };
    });
    const cliente: any = await crearClienteGcp(g, tokenOidc, transporter);
    cliente.stsCredential.transporter = transporter; // la librería no le pasa el transporte al intercambio STS
    const t = await cliente.getAccessToken();
    expect(t.token).toBe('token-cuenta-servicio');
    expect(tokenOidc).toHaveBeenCalledWith('https://aud.example');
    const sts = llamadas.find(l => l.url.startsWith('https://sts.googleapis.com'))!;
    expect(sts.body).toContain('jwt-de-vercel');
    expect(decodeURIComponent(sts.body)).toContain('//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel/providers/vercel-findream');
    const imp = llamadas.find(l => l.url.includes('generateAccessToken'))!;
    expect(imp.url).toContain(encodeURI(GCP_ENV.GCP_SERVICE_ACCOUNT_EMAIL));
  });
  it('firestoreServidor crea Firestore con el cliente de cuenta externa (authClient), sin llaves', async () => {
    const { firestoreServidor } = await import('../../api/_lib/push/servicios');
    const { Firestore } = await import('@google-cloud/firestore');
    const config = leerConfigPush({ ...BASE_ENV, ...GCP_ENV });
    const db: any = await firestoreServidor(config, 'project-08353d86-fe8c-46ce-957');
    expect(db).toBeInstanceOf(Firestore);
    expect(db._settings.projectId).toBe('project-08353d86-fe8c-46ce-957');
    expect(db._settings.authClient).toBeDefined();
    expect(db._settings.credentials).toBeUndefined();
    expect(await firestoreServidor(config, 'project-08353d86-fe8c-46ce-957')).toBe(db); // se reutiliza
  });
  it('firestoreServidor con llave JSON usa credentials; sin nada lanza un error claro', async () => {
    const { firestoreServidor } = await import('../../api/_lib/push/servicios');
    const db: any = await firestoreServidor(leerConfigPush({ ...BASE_ENV, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(SA) }), 'p2');
    expect(db._settings.credentials.client_email).toBe(SA.client_email);
    await expect(firestoreServidor(leerConfigPush({}), 'p')).rejects.toThrow(/sin credenciales/);
  });
});

  it('webPushDeModulo acepta el módulo ESM (sin default) y el default de CJS', () => {
    const setVapidDetails = () => {};
    const sendNotification = async () => {};
    expect(webPushDeModulo({ setVapidDetails, sendNotification }).setVapidDetails).toBe(setVapidDetails);
    const cjs = { setVapidDetails, sendNotification };
    expect(webPushDeModulo({ default: cjs, setVapidDetails: undefined }).setVapidDetails).toBe(setVapidDetails);
  });

describe('secretoValido (cron)', () => {
  const s = 'z'.repeat(32);
  it('acepta solo Bearer <CRON_SECRET>', () => {
    expect(secretoValido(`Bearer ${s}`, s)).toBe(true);
    expect(secretoValido(`Bearer ${s}x`, s)).toBe(false);
    expect(secretoValido(s, s)).toBe(false);
    expect(secretoValido(undefined, s)).toBe(false);
    expect(secretoValido(`Bearer ${s}`, null)).toBe(false);
  });
});

describe('validarSuscripcion', () => {
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: PUB, auth: 'abcdefghijklmnop' } };
  it('acepta una suscripción válida; idioma y ocultar montos con valores por defecto seguros', () => {
    const r = validarSuscripcion({ subscription: sub });
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.idioma).toBe('ES'); expect(r.ocultarMontos).toBe(true); }
    const en = validarSuscripcion({ subscription: sub, idioma: 'EN', ocultarMontos: false });
    if (en.ok) { expect(en.idioma).toBe('EN'); expect(en.ocultarMontos).toBe(false); }
  });
  it('rechaza endpoints no https, llaves inválidas o cuerpo vacío', () => {
    expect(validarSuscripcion({}).ok).toBe(false);
    expect(validarSuscripcion({ subscription: { ...sub, endpoint: 'http://x.com' } }).ok).toBe(false);
    expect(validarSuscripcion({ subscription: { ...sub, endpoint: 'nada' } }).ok).toBe(false);
    expect(validarSuscripcion({ subscription: { ...sub, keys: { p256dh: 'x', auth: 'abcdefghij' } } }).ok).toBe(false);
    expect(validarSuscripcion({ subscription: { ...sub, keys: { p256dh: PUB, auth: '<script>' } } }).ok).toBe(false);
  });
  it('el id es estable por endpoint y no lo expone', () => {
    expect(idSuscripcion(sub.endpoint)).toBe(idSuscripcion(sub.endpoint));
    expect(idSuscripcion(sub.endpoint)).not.toContain('fcm');
    expect(idSuscripcion(sub.endpoint)).not.toBe(idSuscripcion(sub.endpoint + 'x'));
  });
});

// ---------------------------------------------------------------------------
describe('planificarDocumento (qué manda el cron y cómo deja el documento)', () => {
  const lista = [pre('Alimentación', 1_000_000)];

  it('sin documento o sin presupuestos: nada que hacer', () => {
    expect(planificarDocumento(undefined, HOY)).toEqual({ alertas: [], actualizacion: null });
    expect(planificarDocumento({ transacciones: [gasto(5_000_000)] }, HOY)).toEqual({ alertas: [], actualizacion: null });
  });

  it('alerta ya registrada por la app (mostrada en pantalla o como notificación local): no se repite', () => {
    const data = { presupuestos: lista, transacciones: [gasto(850_000)], [CAMPO_ALERTAS]: [k('Alimentación', 80)] };
    expect(planificarDocumento(data, HOY)).toEqual({ alertas: [], actualizacion: null });
  });

  it('cruce que la app nunca registró: se envía y queda registrado', () => {
    const plan = planificarDocumento({ presupuestos: lista, transacciones: [gasto(850_000)], [CAMPO_ALERTAS]: [] }, HOY);
    expect(plan.alertas.map(a => a.clave)).toEqual([k('Alimentación', 80)]);
    expect(plan.actualizacion?.[CAMPO_ALERTAS]).toEqual([k('Alimentación', 80)]);
    // Correrlo otra vez sobre el documento actualizado no envía nada.
    const data2 = { presupuestos: lista, transacciones: [gasto(850_000)], ...plan.actualizacion };
    expect(planificarDocumento(data2, HOY).alertas).toEqual([]);
  });

  it('salto directo al 100%: una sola alerta (excedido) y se registran ambos umbrales', () => {
    const plan = planificarDocumento({ presupuestos: lista, transacciones: [gasto(1_300_000)] }, HOY);
    expect(plan.alertas.map(a => a.nivel)).toEqual(['excedido']);
    expect(plan.actualizacion?.[CAMPO_ALERTAS]).toEqual([k('Alimentación', 80), k('Alimentación', 100)]);
  });

  it('pendiente (la app no la pudo mostrar): se entrega y se limpia la lista de pendientes', () => {
    const data = {
      presupuestos: lista,
      transacciones: [gasto(850_000)],
      [CAMPO_ALERTAS]: [k('Alimentación', 80)],
      [CAMPO_PENDIENTES]: [k('Alimentación', 80)],
    };
    const plan = planificarDocumento(data, HOY);
    expect(plan.alertas.map(a => a.clave)).toEqual([k('Alimentación', 80)]);
    expect(plan.actualizacion).toEqual({ [CAMPO_ALERTAS]: [k('Alimentación', 80)], [CAMPO_PENDIENTES]: [] });
    expect(planificarDocumento({ ...data, ...plan.actualizacion }, HOY).alertas).toEqual([]);
  });

  it('pendiente vencida: presupuesto borrado, gasto borrado o mes anterior -> no se envía, solo se limpia', () => {
    const base = { [CAMPO_ALERTAS]: [k('Alimentación', 80)], [CAMPO_PENDIENTES]: [k('Alimentación', 80)] };
    const sinPresupuesto = planificarDocumento({ ...base, presupuestos: [pre('Transporte', 1)], transacciones: [] }, HOY);
    expect(sinPresupuesto.alertas).toEqual([]);
    expect(sinPresupuesto.actualizacion?.[CAMPO_PENDIENTES]).toEqual([]);
    const bajo = planificarDocumento({ ...base, presupuestos: lista, transacciones: [gasto(100_000)] }, HOY);
    expect(bajo.alertas).toEqual([]);
    const viejo = { [CAMPO_ALERTAS]: [k('Alimentación', 80, 'COP', '2026-11')], [CAMPO_PENDIENTES]: [k('Alimentación', 80, 'COP', '2026-11')] };
    const plan = planificarDocumento({ ...viejo, presupuestos: lista, transacciones: [gasto(100_000)] }, HOY);
    expect(plan.alertas).toEqual([]);
    expect(plan.actualizacion?.[CAMPO_PENDIENTES]).toEqual([]);
  });

  it('pendiente de 80% pero la app ya mostró el 100%: no manda el 80% atrasado', () => {
    const data = {
      presupuestos: lista,
      transacciones: [gasto(1_200_000)],
      [CAMPO_ALERTAS]: [k('Alimentación', 80), k('Alimentación', 100)],
      [CAMPO_PENDIENTES]: [k('Alimentación', 80)],
    };
    expect(planificarDocumento(data, HOY).alertas).toEqual([]);
  });

  it('presupuestos creados ya pasados (sembrados por la app) no generan push', () => {
    const txs = [gasto(1_500_000)];
    const sembradas = sembrarAlertas([], lista, txs, 'COP', HOY);
    expect(planificarDocumento({ presupuestos: lista, transacciones: txs, [CAMPO_ALERTAS]: sembradas }, HOY).alertas).toEqual([]);
  });

  it('coordina con el ciclo de la app (avanzarAlertas): lo que la app mostró no vuelve por push', () => {
    const base = avanzarAlertas(false, lista, [], 'COP', [], HOY).guardadas;
    const paso = avanzarAlertas(true, lista, [gasto(900_000)], 'COP', base, HOY);
    expect(paso.mostrar).toHaveLength(1);
    expect(planificarDocumento({ presupuestos: lista, transacciones: [gasto(900_000)], [CAMPO_ALERTAS]: paso.guardadas }, HOY).alertas).toEqual([]);
  });

  it('documento único con presupuestos en COP y CLP: evalúa cada moneda', () => {
    const data = {
      presupuestos: [pre('Alimentación', 1_000_000, 'COP'), pre(null, 100_000, 'CLP')],
      transacciones: [gasto(850_000), { ...gasto(120_000, 'Transporte'), id: 'cl', paisMoneda: 'CLP' }],
    };
    const plan = planificarDocumento(data, HOY);
    expect(plan.alertas.map(a => a.estado.presupuesto.moneda).sort()).toEqual(['CLP', 'COP']);
  });

  it('montos guardados como texto o negativos se interpretan como en la app', () => {
    const plan = planificarDocumento({ presupuestos: lista, transacciones: [{ ...gasto(0), monto: '-850000' as any }] }, HOY);
    expect(plan.alertas).toHaveLength(1);
  });
});

describe('payloadDeAlerta', () => {
  const a = planificarDocumento({ presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [gasto(850_000)] }, HOY).alertas[0];
  it('mismo texto y etiqueta que la notificación local; oculta montos si se pide', () => {
    const p = payloadDeAlerta(a, 'ES', false);
    expect(p.titulo).toBe('Presupuesto al 85%');
    expect(p.cuerpo).toMatch(/850\.000/);
    expect(p.tag).toBe(`findream-presupuesto-${a.clave}`);
    expect(p.url).toBe('/?abrir=balance');
    expect(payloadDeAlerta(a, 'ES', true).cuerpo).not.toMatch(/\d{3}\.\d{3}/);
    expect(payloadDeAlerta(a, 'EN', false).lang).toBe('en');
  });
});

// ---------------------------------------------------------------------------
// Cron con un Firestore falso que imita transacciones (lectura + escritura atómica).
const crearMundo = () => {
  const docs = new Map<string, Record<string, any>>();
  const subs = new Map<string, DocSuscripcion>();
  const enviados: Array<{ endpoint: string; clave: string; titulo: string; cuerpo: string }> = [];
  const resultados = new Map<string, 'ok' | 'expirada' | 'error'>();
  let cola = Promise.resolve();
  const deps = (hoy = HOY): DepsCron => ({
    hoy,
    listarSuscripciones: async () => [...subs].map(([id, data]) => ({ id, data })),
    documentosDeUsuario: async uid =>
      [`users/${uid}`, `users/${uid}/paises/CO`, `users/${uid}/paises/CL`].filter(r => (docs.get(r)?.presupuestos ?? []).length > 0),
    enTransaccion: (ruta, planificar) => {
      // serializa como lo haría Firestore (una transacción a la vez sobre el mismo documento)
      const p = cola.then(async () => {
        const plan = planificar(docs.get(ruta) ? structuredClone(docs.get(ruta)) : undefined);
        if (plan.actualizacion) docs.set(ruta, { ...docs.get(ruta), ...plan.actualizacion });
        return plan.alertas;
      });
      cola = p.then(() => undefined, () => undefined);
      return p;
    },
    enviar: async (sub, payload) => {
      const r = resultados.get(sub.endpoint) ?? 'ok';
      if (r === 'ok') enviados.push({ endpoint: sub.endpoint, clave: payload.clave, titulo: payload.titulo, cuerpo: payload.cuerpo });
      return r;
    },
    borrarSuscripcion: async id => { subs.delete(id); },
  });
  const sub = (uid: string, endpoint: string, extra: Partial<DocSuscripcion> = {}) =>
    subs.set(idSuscripcion(endpoint), { uid, endpoint, keys: { p256dh: PUB, auth: 'abcdefghijklmnop' }, idioma: 'ES', ocultarMontos: false, creadaEn: '', actualizadaEn: '', ...extra });
  return { docs, subs, enviados, resultados, deps, sub };
};

describe('ejecutarCron', () => {
  it('envía a todos los dispositivos del usuario y no repite en la siguiente ejecución', async () => {
    const m = crearMundo();
    m.sub('u1', 'https://push.example/a');
    m.sub('u1', 'https://push.example/b', { idioma: 'EN', ocultarMontos: true });
    m.docs.set('users/u1', { presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [gasto(850_000)], [CAMPO_ALERTAS]: [k('Alimentación', 80)], [CAMPO_PENDIENTES]: [k('Alimentación', 80)] });
    const r1 = await ejecutarCron(m.deps());
    expect(r1).toMatchObject({ usuarios: 1, documentos: 1, alertas: 1, enviadas: 2, fallidas: 0 });
    expect(m.enviados.map(e => e.titulo)).toEqual(['Presupuesto al 85%', 'Budget at 85%']);
    expect(m.enviados[1].cuerpo).toContain('******');
    const r2 = await ejecutarCron(m.deps());
    expect(r2.enviadas).toBe(0);
    expect(m.docs.get('users/u1')?.[CAMPO_PENDIENTES]).toEqual([]);
  });

  it('dos ejecuciones simultáneas no envían la misma alerta dos veces (transacción)', async () => {
    const m = crearMundo();
    m.sub('u1', 'https://push.example/a');
    m.docs.set('users/u1', { presupuestos: [pre('Alimentación', 1_000_000)], transacciones: [gasto(1_100_000)] });
    const [a, b] = await Promise.all([ejecutarCron(m.deps()), ejecutarCron(m.deps())]);
    expect(a.enviadas + b.enviadas).toBe(1);
    expect(m.enviados).toHaveLength(1);
  });

  it('solo revisa usuarios con suscripción y documentos con presupuestos (también paises/CO|CL)', async () => {
    const m = crearMundo();
    m.sub('admin', 'https://push.example/admin');
    m.docs.set('users/admin', { transacciones: [gasto(9_000_000)] }); // legacy sin presupuestos
    m.docs.set('users/admin/paises/CL', { presupuestos: [pre(null, 100_000, 'CLP')], transacciones: [{ ...gasto(150_000), paisMoneda: 'CLP' }] });
    m.docs.set('users/otro', { presupuestos: [pre('Alimentación', 1)], transacciones: [gasto(5)] });
    const r = await ejecutarCron(m.deps());
    expect(r).toMatchObject({ usuarios: 1, documentos: 1, enviadas: 1 });
    expect(m.docs.get('users/otro')?.[CAMPO_ALERTAS]).toBeUndefined();
  });

  it('borra suscripciones expiradas (404/410) y sigue con las demás; los errores no frenan el cron', async () => {
    const m = crearMundo();
    m.sub('u1', 'https://push.example/vieja');
    m.sub('u1', 'https://push.example/caida');
    m.sub('u1', 'https://push.example/buena');
    m.resultados.set('https://push.example/vieja', 'expirada');
    m.resultados.set('https://push.example/caida', 'error');
    m.docs.set('users/u1', { presupuestos: [pre('Alimentación', 1_000_000), pre('Transporte', 100)], transacciones: [gasto(850_000), gasto(500, 'Transporte')] });
    const r = await ejecutarCron(m.deps());
    expect(r.expiradas).toBe(1);
    expect(r.fallidas).toBe(2); // la caída falla en las 2 alertas
    expect(r.enviadas).toBe(2);
    expect([...m.subs.values()].map(s => s.endpoint)).not.toContain('https://push.example/vieja');
  });

  it('si falla la transacción de un documento sigue con el resto', async () => {
    const m = crearMundo();
    m.sub('u1', 'https://push.example/a');
    m.sub('u2', 'https://push.example/b');
    m.docs.set('users/u1', { presupuestos: [pre('Alimentación', 1)], transacciones: [gasto(5)] });
    m.docs.set('users/u2', { presupuestos: [pre('Alimentación', 1)], transacciones: [gasto(5)] });
    const d = m.deps();
    const original = d.enTransaccion;
    d.enTransaccion = (ruta, p) => (ruta === 'users/u1' ? Promise.reject(new Error('contención')) : original(ruta, p));
    const r = await ejecutarCron(d);
    expect(r.enviadas).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe('cliente: suscripción push (src/pushServidor.ts)', () => {
  const crearPm = (existente: any = null) => {
    const sub = { endpoint: 'https://push.example/x', toJSON: () => ({ endpoint: 'https://push.example/x', keys: { p256dh: PUB, auth: 'abcdefghijklmnop' } }), unsubscribe: vi.fn(async () => true) };
    return { sub, pm: { getSubscription: vi.fn(async () => existente), subscribe: vi.fn(async () => sub) } };
  };
  const deps = (o: Partial<DepsPush> = {}): DepsPush => {
    const { pm } = crearPm();
    return { clavePublica: PUB, pushManager: async () => pm, api: vi.fn(async () => ({ status: 200, json: async () => ({ ok: true }) })), ...o };
  };
  it('llave VAPID: valida formato y convierte a 65 bytes', () => {
    expect(clavePublicaValida(PUB)).toBe(true);
    expect(base64UrlABytes(PUB)).toHaveLength(65);
    expect(clavePublicaValida(undefined)).toBe(false);
    expect(clavePublicaValida('abc')).toBe(false);
  });
  it('sin llave pública: queda solo local (no pide nada al navegador)', async () => {
    const pushManager = vi.fn();
    expect(await sincronizarPush(deps({ clavePublica: undefined, pushManager }), { idioma: 'ES', ocultarMontos: true })).toBe('sin-llave');
    expect(pushManager).not.toHaveBeenCalled();
  });
  it('sin PushManager (p. ej. Safari sin instalar): no soportado', async () => {
    expect(await sincronizarPush(deps({ pushManager: async () => null }), { idioma: 'ES', ocultarMontos: true })).toBe('no-soportado');
  });
  it('se suscribe con la llave y registra en el servidor con idioma y ocultar montos', async () => {
    const { pm } = crearPm();
    const api = vi.fn(async () => ({ status: 200, json: async () => ({ ok: true }) }));
    expect(await sincronizarPush(deps({ pushManager: async () => pm, api }), { idioma: 'EN', ocultarMontos: false })).toBe('activo');
    expect(pm.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(api).toHaveBeenCalledWith('/api/push/subscribe', expect.objectContaining({ idioma: 'EN', ocultarMontos: false }));
  });
  it('reutiliza la suscripción existente', async () => {
    const { pm, sub } = crearPm();
    pm.getSubscription = vi.fn(async () => sub) as any;
    await sincronizarPush(deps({ pushManager: async () => pm }), { idioma: 'ES', ocultarMontos: true });
    expect(pm.subscribe).not.toHaveBeenCalled();
  });
  it('servidor sin configurar (503) o error: degrada sin lanzar', async () => {
    expect(await sincronizarPush(deps({ api: async () => ({ status: 503, json: async () => ({}) }) }), { idioma: 'ES', ocultarMontos: true })).toBe('servidor-no-configurado');
    expect(await sincronizarPush(deps({ api: async () => { throw new Error('red'); } }), { idioma: 'ES', ocultarMontos: true })).toBe('error');
    // 200 sin {ok:true} ya no cuenta como activo (QA #24)
    expect(await sincronizarPush(deps({ api: async () => ({ status: 200, json: async () => ({}) }) }), { idioma: 'ES', ocultarMontos: true })).toBe('error');
    expect(await sincronizarPush(deps({ api: async () => ({ status: 200, json: async () => { throw new Error('no json'); } }) }), { idioma: 'ES', ocultarMontos: true })).toBe('error');
    expect(await sincronizarPush(deps({ api: async () => ({ status: 500, json: async () => ({}) }) }), { idioma: 'ES', ocultarMontos: true })).toBe('error');
  });
  it('dar de baja: avisa al servidor y desuscribe el navegador', async () => {
    const { pm, sub } = crearPm();
    pm.getSubscription = vi.fn(async () => sub) as any;
    const api = vi.fn(async () => ({ status: 200, json: async () => ({}) }));
    await darDeBajaPush({ pushManager: async () => pm, api });
    expect(api).toHaveBeenCalledWith('/api/push/unsubscribe', { endpoint: sub.endpoint });
    expect(sub.unsubscribe).toHaveBeenCalled();
    await expect(darDeBajaPush({ pushManager: async () => { throw new Error('x'); }, api })).resolves.toBeUndefined();
  });
});

describe('service worker: evento push', () => {
  const sw = readFileSync(join(raiz, 'public', 'sw.js'), 'utf8');
  const disparar = async (data: any) => {
    const handlers: Record<string, (ev: any) => void> = {};
    const showNotification = vi.fn(async () => {});
    const self = { addEventListener: (n: string, f: any) => { handlers[n] = f; }, registration: { showNotification }, clients: {}, skipWaiting: () => {} };
    vm.runInNewContext(sw, { self, caches: {}, fetch: async () => ({}) });
    let p: Promise<unknown> = Promise.resolve();
    handlers.push({ data: data === undefined ? null : { json: () => (typeof data === 'string' ? JSON.parse(data) : data) }, waitUntil: (x: Promise<unknown>) => { p = x; } });
    await p;
    return showNotification;
  };
  it('muestra la notificación del servidor con su etiqueta y el enlace a Balance', async () => {
    const s = await disparar({ titulo: 'Presupuesto excedido', cuerpo: 'Te pasaste', tag: 'findream-presupuesto-x', url: '/?abrir=balance', clave: 'x', lang: 'es' });
    expect(s).toHaveBeenCalledWith('Presupuesto excedido', expect.objectContaining({ body: 'Te pasaste', tag: 'findream-presupuesto-x', data: { url: '/?abrir=balance', clave: 'x' } }));
  });
  it('datos vacíos o inválidos: notificación genérica; nunca enlaces externos', async () => {
    expect(await disparar(undefined)).toHaveBeenCalledWith('FinDream', expect.objectContaining({ data: expect.objectContaining({ url: '/?abrir=balance' }) }));
    expect(await disparar('no json')).toHaveBeenCalled();
    expect(await disparar({ titulo: 'x', url: 'https://evil.example' })).toHaveBeenCalledWith('x', expect.objectContaining({ data: expect.objectContaining({ url: '/?abrir=balance' }) }));
  });
});

describe('configuración de Vercel', () => {
  const cfg = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8'));
  it('cron diario (compatible con el plan Hobby) hacia /api/push/cron', () => {
    expect(cfg.crons).toEqual([{ path: '/api/push/cron', schedule: '0 23 * * *' }]);
  });
  it('todos los imports de valor en el grafo de /api llevan extensión .js (ESM en Node/Vercel)', () => {
    // Reproducción de ERR_MODULE_NOT_FOUND en /api/push/subscribe y /unsubscribe:
    // presupuestosTextos importaba ./formatoMoneda sin .js y Node no lo resolvía.
    const { readdirSync, statSync, existsSync } = require('node:fs') as typeof import('node:fs');
    const valueImport = /^import (?!type\s)[^;]*from ['"](\.[^'"]+)['"]/gm;
    const archivos = (dir: string): string[] =>
      readdirSync(dir).flatMap((f: string) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? archivos(p) : p.endsWith('.ts') ? [p] : [];
      });
    const resolver = (desde: string, spec: string): string => {
      const base = join(desde, '..', spec);
      const candidatos = spec.endsWith('.js')
        ? [base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx'), base]
        : [base + '.ts', base + '.tsx', base];
      return candidatos.find(c => existsSync(c)) || base;
    };
    const pendientes = archivos(join(raiz, 'api'));
    const vistos = new Set<string>();
    const faltantes: string[] = [];
    while (pendientes.length) {
      const f = pendientes.pop()!;
      if (vistos.has(f)) continue;
      vistos.add(f);
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(valueImport)) {
        const spec = m[1];
        if (!/\.(js|json|css)$/.test(spec)) faltantes.push(`${f}: ${spec}`);
        const dest = resolver(f, spec);
        if (existsSync(dest) && (dest.includes('/api/') || dest.includes('/src/')) && dest.endsWith('.ts')) {
          pendientes.push(dest);
        }
      }
    }
    expect(faltantes, faltantes.join('\n')).toEqual([]);
    expect([...vistos].some(f => f.endsWith('formatoMoneda.ts')), 'el grafo debe incluir formatoMoneda').toBe(true);
    expect([...vistos].some(f => f.endsWith('presupuestosTextos.ts'))).toBe(true);
  });
});
