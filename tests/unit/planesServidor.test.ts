import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { asegurarPlan, canjearCodigo, type AlmacenPlanes } from '../../api/_lib/planes/logica';

// Almacén en memoria con la misma semántica de transacción que Firestore: las escrituras se aplican al terminar
// y las lecturas ven el estado previo.
const crearAlmacen = (inicial: {
  usuarios?: Record<string, { creadoEn: Date | null }>;
  registros?: Record<string, any>;
  codigos?: Record<string, any>;
  soloLectura?: boolean;
  activos?: boolean;
} = {}) => {
  const usuarios = new Map<string, any>(Object.entries(inicial.usuarios ?? {}).map(([k, v]) => [k, { ...v }]));
  const registros = new Map<string, any>(Object.entries(inicial.registros ?? {}));
  const codigos = new Map<string, any>(Object.entries(inicial.codigos ?? {}).map(([k, v]) => [k, { ...v }]));
  const almacen: AlmacenPlanes = {
    activos: async () => inicial.activos ?? true,
    soloLectura: async () => inicial.soloLectura ?? false,
    transaccion: async f => {
      const pendientes: Array<() => void> = [];
      const r = await f({
        usuario: async uid => ({ existe: usuarios.has(uid), creadoEn: usuarios.get(uid)?.creadoEn ?? null }),
        registro: async uid => registros.get(uid) ?? null,
        codigo: async id => (codigos.has(id) ? { ...codigos.get(id) } : null),
        guardarPlan: (uid, p) => pendientes.push(() => {
          registros.set(uid, { ...p });
          usuarios.set(uid, { ...usuarios.get(uid), plan: p.plan, planHasta: p.planHasta, codigoCanjeado: p.codigoCanjeado });
        }),
        guardarUsos: (id, usos) => pendientes.push(() => { codigos.get(id).usos = usos; }),
      });
      pendientes.forEach(p => p());
      return r;
    },
  };
  return { almacen, usuarios, registros, codigos };
};

const ahora = new Date('2026-12-13T12:00:00Z');
const FAMILIA3 = { activo: true, meses: 3, cupoMax: 2, usos: 0, venceEl: new Date('2027-06-01T00:00:00Z') };

describe('asegurarPlan (mes de prueba perezoso)', () => {
  it('cuenta nueva: prueba de un mes desde su creación, guardada en el registro y en users/{uid}', async () => {
    const s = crearAlmacen({ usuarios: { u1: { creadoEn: new Date('2026-12-13T10:00:00Z') } } });
    const r = await asegurarPlan(s.almacen, 'u1', ahora);
    expect(r).toMatchObject({ estado: 'ok', plan: 'prueba', planHasta: '2027-01-13T10:00:00.000Z', codigoCanjeado: null, soloLectura: false });
    expect(s.registros.get('u1')).toMatchObject({ plan: 'prueba' });
    expect(s.usuarios.get('u1').plan).toBe('prueba');
  });

  it('cuenta existente: el mes empieza ahora, no en su fecha de creación', async () => {
    const s = crearAlmacen({ usuarios: { u1: { creadoEn: new Date('2026-05-26T00:00:00Z') } } });
    const r = await asegurarPlan(s.almacen, 'u1', ahora);
    expect(r.planHasta).toBe('2027-01-13T12:00:00.000Z');
  });

  it('es idempotente: una segunda llamada, aunque pase el tiempo, no reinicia ni extiende la prueba', async () => {
    const s = crearAlmacen({ usuarios: { u1: { creadoEn: null } } });
    const a = await asegurarPlan(s.almacen, 'u1', ahora);
    const b = await asegurarPlan(s.almacen, 'u1', new Date('2027-03-01T00:00:00Z'));
    expect(b.planHasta).toBe(a.planHasta);
  });

  it('sin documento users/{uid}: no escribe nada y responde sin_perfil', async () => {
    const s = crearAlmacen();
    const r = await asegurarPlan(s.almacen, 'u1', ahora);
    expect(r).toMatchObject({ estado: 'sin_perfil', plan: null, planHasta: null });
    expect(s.registros.size).toBe(0);
    expect(s.usuarios.size).toBe(0);
  });

  it('el registro del servidor manda: restaura el plan si users/{uid} se borró o se alteró', async () => {
    const s = crearAlmacen({
      usuarios: { u1: { creadoEn: new Date('2026-12-13T11:00:00Z') } },
      registros: { u1: { plan: 'familia', planHasta: new Date('2027-03-01T00:00:00Z'), codigoCanjeado: 'FAMILIA3' } },
    });
    // alguien pone un plan anual falso en su documento
    s.usuarios.set('u1', { creadoEn: null, plan: 'anual', planHasta: new Date('2099-01-01T00:00:00Z') });
    const r = await asegurarPlan(s.almacen, 'u1', ahora);
    expect(r).toMatchObject({ plan: 'familia', planHasta: '2027-03-01T00:00:00.000Z', codigoCanjeado: 'FAMILIA3' });
    expect(s.usuarios.get('u1')).toMatchObject({ plan: 'familia', codigoCanjeado: 'FAMILIA3' });
  });

  it('un plan escrito en users/{uid} sin registro del servidor no se acepta: se inicia la prueba normal', async () => {
    const s = crearAlmacen({ usuarios: { u1: { creadoEn: new Date('2026-05-01T00:00:00Z') } } });
    s.usuarios.set('u1', { creadoEn: new Date('2026-05-01T00:00:00Z'), plan: 'anual', planHasta: new Date('2099-01-01T00:00:00Z') });
    const r = await asegurarPlan(s.almacen, 'u1', ahora);
    expect(r).toMatchObject({ plan: 'prueba', planHasta: '2027-01-13T12:00:00.000Z' });
  });

  it('informa el interruptor de solo lectura', async () => {
    const s = crearAlmacen({ usuarios: { u1: { creadoEn: null } }, soloLectura: true });
    expect((await asegurarPlan(s.almacen, 'u1', ahora)).soloLectura).toBe(true);
  });
});

describe('canjearCodigo', () => {
  const nuevo = () => crearAlmacen({
    usuarios: { u1: { creadoEn: new Date('2026-12-13T10:00:00Z') }, u2: { creadoEn: new Date('2026-12-13T10:00:00Z') }, u3: { creadoEn: null } },
    codigos: { FAMILIA3: FAMILIA3 },
  });

  it('canje correcto: plan familia, 3 meses sumados al fin de la prueba, uso sumado y código guardado', async () => {
    const s = nuevo();
    const r = await canjearCodigo(s.almacen, 'u1', ' familia3 ', ahora);
    expect(r).toMatchObject({ ok: true, meses: 3, estado: { plan: 'familia', planHasta: '2027-04-13T10:00:00.000Z', codigoCanjeado: 'FAMILIA3' } });
    expect(s.codigos.get('FAMILIA3').usos).toBe(1);
    expect(s.registros.get('u1')).toMatchObject({ plan: 'familia', codigoCanjeado: 'FAMILIA3' });
    expect(s.usuarios.get('u1')).toMatchObject({ plan: 'familia', codigoCanjeado: 'FAMILIA3' });
  });

  it('una cuenta no puede canjear dos veces: el segundo intento no suma usos', async () => {
    const s = nuevo();
    await canjearCodigo(s.almacen, 'u1', 'FAMILIA3', ahora);
    const otra = await canjearCodigo(s.almacen, 'u1', 'FAMILIA3', new Date('2026-12-14T12:00:00Z'));
    expect(otra).toEqual({ ok: false, error: 'YA_USO_CODIGO' });
    expect(s.codigos.get('FAMILIA3').usos).toBe(1);
  });

  it('respeta el cupo: la tercera cuenta con cupoMax 2 es rechazada', async () => {
    const s = nuevo();
    expect((await canjearCodigo(s.almacen, 'u1', 'FAMILIA3', ahora)).ok).toBe(true);
    expect((await canjearCodigo(s.almacen, 'u2', 'FAMILIA3', ahora)).ok).toBe(true);
    expect(await canjearCodigo(s.almacen, 'u3', 'FAMILIA3', ahora)).toEqual({ ok: false, error: 'CUPO_AGOTADO' });
    expect(s.codigos.get('FAMILIA3').usos).toBe(2);
    expect(s.registros.has('u3')).toBe(false);
  });

  it('código inexistente, inactivo, vencido o con formato malo: no cambia nada', async () => {
    const s = crearAlmacen({
      usuarios: { u1: { creadoEn: null } },
      codigos: { APAGADO: { ...FAMILIA3, activo: false }, VIEJO: { ...FAMILIA3, venceEl: new Date('2026-12-01T00:00:00Z') } },
    });
    expect(await canjearCodigo(s.almacen, 'u1', 'NOEXISTE', ahora)).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    expect(await canjearCodigo(s.almacen, 'u1', 'APAGADO', ahora)).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    expect(await canjearCodigo(s.almacen, 'u1', 'VIEJO', ahora)).toEqual({ ok: false, error: 'CODIGO_VENCIDO' });
    expect(await canjearCodigo(s.almacen, 'u1', '', ahora)).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    expect(await canjearCodigo(s.almacen, 'u1', { $gt: '' }, ahora)).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    expect(s.registros.size).toBe(0);
  });

  it('sin perfil (users/{uid} aún no existe): SIN_PERFIL y no escribe', async () => {
    const s = crearAlmacen({ codigos: { FAMILIA3 } });
    expect(await canjearCodigo(s.almacen, 'nuevo', 'FAMILIA3', ahora)).toEqual({ ok: false, error: 'SIN_PERFIL' });
    expect(s.codigos.get('FAMILIA3').usos).toBe(0);
  });

  it('si la cuenta aún no tenía plan, se inicia la prueba y los 3 meses del canje se suman a ella (4 meses)', async () => {
    const s = crearAlmacen({ usuarios: { u1: { creadoEn: null } }, codigos: { FAMILIA3 } });
    const r = await canjearCodigo(s.almacen, 'u1', 'FAMILIA3', ahora);
    expect(r).toMatchObject({ ok: true, estado: { plan: 'familia', planHasta: '2027-04-13T12:00:00.000Z' } });
  });

  it('un código sin cupoMax es ilimitado', async () => {
    const s = crearAlmacen({
      usuarios: { u1: { creadoEn: null }, u2: { creadoEn: null } },
      codigos: { LIBRE: { activo: true, meses: 2, usos: 500 } },
    });
    expect((await canjearCodigo(s.almacen, 'u1', 'LIBRE', ahora)).ok).toBe(true);
    expect(await canjearCodigo(s.almacen, 'u2', 'LIBRE', ahora)).toMatchObject({ ok: true, meses: 2 });
    expect(s.codigos.get('LIBRE').usos).toBe(502);
  });
});

// ---- Rutas HTTP: la guardia (token) y el entorno sin credenciales ----
const h = vi.hoisted(() => ({ usuario: { uid: 'u1' } as { uid: string } | null, entorno: { almacen: null, motivo: 'sin credenciales' } as any }));
vi.mock('../../api/_lib/security.js', () => ({
  guardRequest: async (_req: any, res: any, opts: any) => {
    (h as any).guardOpts = opts;
    if (!h.usuario) { res.status(401).json({ error: 'Autenticacion requerida' }); return null; }
    return h.usuario;
  },
  getFirebaseProjectId: () => 'p',
}));
vi.mock('../../api/_lib/push/servicios.js', () => ({ recordarTokenOidc: () => {}, firestoreServidor: async () => ({}) }));
vi.mock('../../api/_lib/planes/servicios.js', () => ({ almacenDeEntorno: async () => h.entorno }));

const resFalsa = () => {
  const r: any = { code: 0, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = () => r;
  r.end = () => r;
  return r;
};

describe('rutas /api/planes/*', () => {
  const ENV = ['FIREBASE_SERVICE_ACCOUNT', 'GCP_PROJECT_NUMBER', 'GCP_WORKLOAD_IDENTITY_POOL_ID', 'GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID', 'GCP_SERVICE_ACCOUNT_EMAIL'];
  const guardado: Record<string, string | undefined> = {};
  beforeEach(() => { h.usuario = { uid: 'u1' }; h.entorno = { almacen: null, motivo: 'sin credenciales' }; for (const k of ENV) { guardado[k] = process.env[k]; delete process.env[k]; } });
  afterEach(() => { for (const k of ENV) { if (guardado[k] === undefined) delete process.env[k]; else process.env[k] = guardado[k]; } });

  it('sin token válido responden 401 y no tocan Firestore', async () => {
    h.usuario = null;
    const estado = (await import('../../api/planes/estado')).default;
    const canjear = (await import('../../api/planes/canjear')).default;
    const a = resFalsa(); await estado({ method: 'POST', headers: {}, body: {} } as any, a);
    const b = resFalsa(); await canjear({ method: 'POST', headers: {}, body: { codigo: 'FAMILIA3' } } as any, b);
    expect(a.code).toBe(401);
    expect(b.code).toBe(401);
  });

  const llamar = async (ruta: 'estado' | 'canjear', body: any = {}) => {
    const f = (await import('../../api/planes/' + ruta)).default;
    const r = resFalsa();
    await f({ method: 'POST', headers: {}, body } as any, r);
    return r;
  };
  const conAlmacen = (inicial: Parameters<typeof crearAlmacen>[0]) => {
    const s = crearAlmacen(inicial);
    h.entorno = { almacen: s.almacen };
    return s;
  };
  const sembrado = (activos: boolean) => conAlmacen({
    usuarios: { u1: { creadoEn: new Date('2026-12-13T10:00:00Z') } },
    codigos: { FAMILIA3: { ...FAMILIA3, venceEl: new Date('2099-01-01T00:00:00Z') } },
    activos,
  });

  it('PLANES APAGADOS (sin credenciales de Google): estado responde activos:false y el canje no hace nada', async () => {
    const a = await llamar('estado');
    expect(a.code).toBe(200);
    expect(a.body).toEqual({ ok: true, activos: false });
    const b = await llamar('canjear', { codigo: 'FAMILIA3' });
    expect(b.code).toBe(200);
    expect(b.body).toMatchObject({ ok: false, codigo: 'PLANES_APAGADOS' });
    expect(b.body.error).toContain('Los códigos de descuento se activarán más adelante');
  });

  it('PLANES APAGADOS (interruptor config/planes.activos en falso): no inicia prueba, no otorga plan y no consume usos', async () => {
    const s = sembrado(false);
    const a = await llamar('estado');
    expect(a.body).toEqual({ ok: true, activos: false });
    const b = await llamar('canjear', { codigo: 'FAMILIA3' });
    expect(b.body).toMatchObject({ ok: false, codigo: 'PLANES_APAGADOS' });
    // un código inexistente o ya usado responde igual: no se toca nada
    const c = await llamar('canjear', { codigo: 'NOEXISTE' });
    expect(c.body).toMatchObject({ ok: false, codigo: 'PLANES_APAGADOS' });
    expect(s.codigos.get('FAMILIA3').usos).toBe(0);
    expect(s.registros.size).toBe(0);
    expect(s.usuarios.get('u1').plan).toBeUndefined();
  });

  it('apagado: se valida el formato antes (código vacío o con símbolos -> 400 FORMATO)', async () => {
    sembrado(false);
    for (const codigo of ['', ' ', 'AB', 'A'.repeat(40), 'FAM ILIA!', { $gt: '' }, undefined]) {
      const r = await llamar('canjear', { codigo });
      expect(r.code, JSON.stringify(codigo)).toBe(400);
      expect(r.body.codigo).toBe('FORMATO');
    }
  });

  it('si no se puede leer el interruptor o falla el almacén: apagado, sin error para el usuario', async () => {
    h.entorno = { almacen: { activos: async () => { throw new Error('boom'); } } };
    const a = await llamar('estado');
    expect(a.code).toBe(200);
    expect(a.body).toEqual({ ok: true, activos: false });
    const b = await llamar('canjear', { codigo: 'FAMILIA3' });
    expect(b.code).toBe(500);
  });

  it('ENCENDIDO (config/planes.activos = true): estado inicia la prueba y el canje suma el uso (código bien escrito)', async () => {
    const s = sembrado(true);
    const a = await llamar('estado');
    expect(a.body).toMatchObject({ ok: true, activos: true, plan: 'prueba' });
    const b = await llamar('canjear', { codigo: ' familia3 ' });
    expect(b.code).toBe(200);
    expect(b.body).toMatchObject({ ok: true, meses: 3, plan: 'familia', codigoCanjeado: 'FAMILIA3' });
    expect(s.codigos.get('FAMILIA3').usos).toBe(1);
  });

  it('el canje tiene un límite bajo por cuenta (frena la adivinación de códigos)', async () => {
    const canjear = (await import('../../api/planes/canjear')).default;
    await canjear({ method: 'POST', headers: {}, body: {} } as any, resFalsa());
    expect((h as any).guardOpts).toMatchObject({ route: 'planes-canjear', limit: 10 });
  });
});
