import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { stripSecrets, scrubStoredProfiles } from '../../src/security';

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

  it('devuelve tal cual null, undefined, primitivos y arreglos', () => {
    expect(stripSecrets(null)).toBeNull();
    expect(stripSecrets(undefined)).toBeUndefined();
    expect(stripSecrets('texto')).toBe('texto');
    expect(stripSecrets(5)).toBe(5);
    const arr = [{ pin: '1' }];
    expect(stripSecrets(arr)).toBe(arr);
  });

  it('solo limpia el primer nivel (los secretos anidados no se tocan)', () => {
    // Documenta el comportamiento actual: no es recursivo.
    expect(stripSecrets({ perfil: { pin: '1234' } })).toEqual({ perfil: { pin: '1234' } });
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
