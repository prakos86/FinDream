import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { stripSecrets, hasSecrets, scrubStoredProfiles } from '../../src/security';

describe('stripSecrets', () => {
  it('elimina pin, password, contraseña y contrasena sin tocar el resto', () => {
    const original = { nombre: 'Ana', pin: '1234', password: 'x', contraseña: 'y', contrasena: 'z', edad: 30 };
    expect(stripSecrets(original)).toEqual({ nombre: 'Ana', edad: 30 });
  });

  it('no muta el objeto original', () => {
    const original = { pin: '1234', a: 1 };
    stripSecrets(original);
    expect(original).toEqual({ pin: '1234', a: 1 });
  });

  it('devuelve tal cual null, undefined y primitivos', () => {
    expect(stripSecrets(null)).toBeNull();
    expect(stripSecrets(undefined)).toBeUndefined();
    expect(stripSecrets('texto')).toBe('texto');
    expect(stripSecrets(5)).toBe(5);
  });

  it('es recursivo: limpia secretos en objetos anidados', () => {
    const original = { perfil: { nombre: 'Ana', pin: '1234', ajustes: { password: 'x', tema: 'oscuro' } } };
    expect(stripSecrets(original)).toEqual({ perfil: { nombre: 'Ana', ajustes: { tema: 'oscuro' } } });
  });

  it('es recursivo: limpia secretos dentro de arreglos (también en la raíz)', () => {
    const original = {
      productos: [{ banco: 'A', pin: '1' }, { banco: 'B', detalle: [{ contraseña: 'z', ok: true }] }],
    };
    expect(stripSecrets(original)).toEqual({
      productos: [{ banco: 'A' }, { banco: 'B', detalle: [{ ok: true }] }],
    });
    expect(stripSecrets([{ pin: '1', a: 1 }, 'x', 3])).toEqual([{ a: 1 }, 'x', 3]);
  });

  it('no distingue mayúsculas en las claves secretas', () => {
    expect(stripSecrets({ PIN: '1', Password: 'x', Contraseña: 'y', ok: 1 })).toEqual({ ok: 1 });
  });

  it('no toca claves parecidas que no son secretos (mapping, pinned, spinner)', () => {
    const original = { mapping: 1, pinned: true, spinner: 'x', anidado: { pinned: false } };
    expect(stripSecrets(original)).toEqual(original);
  });

  it('no muta el original anidado', () => {
    const original = { a: { pin: '1', b: [{ password: 'x' }] } };
    const copia = stripSecrets(original);
    expect(original).toEqual({ a: { pin: '1', b: [{ password: 'x' }] } });
    expect(copia).not.toBe(original);
    expect(copia.a).not.toBe(original.a);
  });

  it('conserva fechas y otros objetos no planos', () => {
    const fecha = new Date('2026-01-01T00:00:00Z');
    class Marca {
      pin = '1';
    }
    const marca = new Marca();
    const res = stripSecrets({ fecha, marca, lista: [fecha] });
    expect(res.fecha).toBe(fecha);
    expect(res.marca).toBe(marca);
    expect(res.lista[0]).toBe(fecha);
  });

  it('no se cae con referencias circulares', () => {
    const a: any = { nombre: 'x', pin: '1' };
    a.yo = a;
    const res: any = stripSecrets(a);
    expect(res.nombre).toBe('x');
    expect(res).not.toHaveProperty('pin');
  });
});

describe('hasSecrets', () => {
  it('detecta secretos en cualquier nivel', () => {
    expect(hasSecrets({ a: 1 })).toBe(false);
    expect(hasSecrets({ pin: '1' })).toBe(true);
    expect(hasSecrets({ a: { b: [{ Password: 'x' }] } })).toBe(true);
    expect(hasSecrets(null)).toBe(false);
  });
});

describe('scrubStoredProfiles', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('quita el PIN de los perfiles guardados por versiones anteriores', () => {
    store['finanza_user_profile_v2'] = JSON.stringify({ nombre: 'Ana', pin: '1234' });
    store['finanza_user_profile_v2_CO'] = JSON.stringify({ nombre: 'Ana', password: 'abc' });
    scrubStoredProfiles();
    expect(JSON.parse(store['finanza_user_profile_v2'])).toEqual({ nombre: 'Ana' });
    expect(JSON.parse(store['finanza_user_profile_v2_CO'])).toEqual({ nombre: 'Ana' });
  });

  it('no escribe nada si el perfil no tiene secretos', () => {
    const raw = JSON.stringify({ nombre: 'Ana' });
    store['finanza_user_profile_v2_CL'] = raw;
    scrubStoredProfiles();
    expect(store['finanza_user_profile_v2_CL']).toBe(raw);
  });

  it('quita también los secretos anidados de los perfiles guardados', () => {
    store['finanza_user_profile_v2'] = JSON.stringify({ nombre: 'Ana', seguridad: { pin: '1234', otro: 1 } });
    scrubStoredProfiles();
    expect(JSON.parse(store['finanza_user_profile_v2'])).toEqual({ nombre: 'Ana', seguridad: { otro: 1 } });
  });

  it('ignora valores corruptos y claves ausentes', () => {
    store['finanza_user_profile_v6_temp'] = '{no es json';
    expect(() => scrubStoredProfiles()).not.toThrow();
    expect(store['finanza_user_profile_v6_temp']).toBe('{no es json');
  });

  it('no falla si localStorage no esta disponible', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
    });
    expect(() => scrubStoredProfiles()).not.toThrow();
  });
});
