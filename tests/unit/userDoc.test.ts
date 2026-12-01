import { describe, it, expect, vi, beforeEach } from 'vitest';

// Firestore en memoria: las rutas se identifican por su texto "users/abc/paises/CO".
const db = new Map<string, any>();
const failingReads = new Set<string>();
vi.mock('../../src/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...segs: string[]) => ({ path: segs.join('/') }),
  getDoc: async (ref: { path: string }) => {
    if (failingReads.has(ref.path)) throw new Error('permission-denied');
    return { exists: () => db.has(ref.path), data: () => db.get(ref.path) };
  },
  setDoc: async (ref: { path: string }, data: any) => {
    db.set(ref.path, data);
  },
}));

import { migrateLegacyEmailDoc, loadOrCreateUserProfile } from '../../src/userDoc';

const user = (o: Partial<{ uid: string; email: string | null; emailVerified: boolean; isAnonymous: boolean }> = {}) =>
  ({ uid: 'uid-1', email: 'Ana@Correo.com', emailVerified: true, isAnonymous: false, ...o }) as any;

beforeEach(() => {
  db.clear();
  failingReads.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('migrateLegacyEmailDoc', () => {
  it.each([
    ['usuario anonimo', { isAnonymous: true }],
    ['sin correo', { email: null }],
    ['correo sin verificar', { emailVerified: false }],
  ])('no migra: %s', async (_n, o) => {
    db.set('users/ana@correo.com', { nombre: 'Ana' });
    expect(await migrateLegacyEmailDoc(user(o))).toBe(false);
    expect(db.has('users/uid-1')).toBe(false);
  });

  it('copia el documento legacy (en minusculas) a users/{uid} sin el PIN', async () => {
    db.set('users/ana@correo.com', { nombre: 'Ana', pin: '1234', password: 'x' });
    expect(await migrateLegacyEmailDoc(user())).toBe(true);
    const migrated = db.get('users/uid-1');
    expect(migrated).toMatchObject({ nombre: 'Ana', migradoDesdeCorreo: true });
    expect(migrated.migradoEn).toEqual(expect.any(String));
    expect(migrated).not.toHaveProperty('pin');
    expect(migrated).not.toHaveProperty('password');
  });

  it('copia tambien paises/CO y paises/CL, sin secretos', async () => {
    db.set('users/ana@correo.com', { nombre: 'Ana' });
    db.set('users/ana@correo.com/paises/CO', { saldo: 1, pin: '1' });
    db.set('users/ana@correo.com/paises/CL', { saldo: 2 });
    await migrateLegacyEmailDoc(user());
    expect(db.get('users/uid-1/paises/CO')).toEqual({ saldo: 1 });
    expect(db.get('users/uid-1/paises/CL')).toEqual({ saldo: 2 });
  });

  it('no sobrescribe un users/{uid} existente', async () => {
    db.set('users/uid-1', { nombre: 'Nuevo' });
    db.set('users/ana@correo.com', { nombre: 'Viejo' });
    expect(await migrateLegacyEmailDoc(user())).toBe(false);
    expect(db.get('users/uid-1')).toEqual({ nombre: 'Nuevo' });
  });

  it('devuelve false si no existe documento legacy', async () => {
    expect(await migrateLegacyEmailDoc(user())).toBe(false);
  });

  it('si falla la lectura del legacy, no migra', async () => {
    db.set('users/ana@correo.com', { nombre: 'Ana' });
    failingReads.add('users/ana@correo.com');
    expect(await migrateLegacyEmailDoc(user())).toBe(false);
    expect(db.has('users/uid-1')).toBe(false);
  });

  it('si falla una subcoleccion, no crea el documento principal (reintenta luego)', async () => {
    db.set('users/ana@correo.com', { nombre: 'Ana' });
    failingReads.add('users/ana@correo.com/paises/CL');
    expect(await migrateLegacyEmailDoc(user())).toBe(false);
    expect(db.has('users/uid-1')).toBe(false);
  });
});

describe('loadOrCreateUserProfile', () => {
  it('crea el perfil con los valores por defecto (sin secretos) si no existe', async () => {
    const prof = await loadOrCreateUserProfile(user({ email: 'otra@x.com' }), { nombre: 'N', pin: '9' });
    expect(prof).toEqual({ nombre: 'N' });
    expect(db.get('users/uid-1')).toEqual({ nombre: 'N' });
  });

  it('devuelve el perfil existente sin secretos', async () => {
    db.set('users/uid-1', { nombre: 'Ana', pin: '1234' });
    expect(await loadOrCreateUserProfile(user(), { nombre: 'defecto' })).toEqual({ nombre: 'Ana' });
  });

  it('migra el documento legacy antes de cargar el perfil', async () => {
    db.set('users/ana@correo.com', { nombre: 'Legacy' });
    const prof = await loadOrCreateUserProfile(user(), { nombre: 'defecto' });
    expect(prof.nombre).toBe('Legacy');
    expect(prof.migradoDesdeCorreo).toBe(true);
  });
});
