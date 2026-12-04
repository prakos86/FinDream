import { describe, it, expect, vi, beforeEach } from 'vitest';

// Firestore simulado: getDoc/setDoc de users/{uid} sobre un "servidor" en memoria
const servidor: Record<string, any> = {};
const fallosGetDoc: { n: number } = { n: 0 };
const escrituras: { ruta: string; datos: any }[] = [];
vi.mock('../../src/firebase', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...partes: string[]) => ({ ruta: partes.join('/') }),
  getDoc: async (ref: { ruta: string }) => {
    if (fallosGetDoc.n > 0) { fallosGetDoc.n -= 1; throw Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' }); }
    const d = servidor[ref.ruta];
    return { exists: () => d !== undefined, data: () => d };
  },
  setDoc: async (ref: { ruta: string }, datos: any, opts?: { merge?: boolean }) => {
    escrituras.push({ ruta: ref.ruta, datos });
    servidor[ref.ruta] = opts?.merge ? { ...(servidor[ref.ruta] || {}), ...datos } : datos;
  },
}));

import { crearCargadorPais, leerPerfilCuenta, guardarPaisCuenta, type PaisApp } from '../../src/paisCuenta';

/**
 * Orden de carga del #28 (5t7kw4g0a) con r21: origen nuevo (sin caché por uid), dispositivo en CO,
 * perfil users/{r21} con paisPreferido=CL y un sueño en CLP.
 * 1) monta la app con el país del dispositivo (CO) y Auth avisa «sin sesión»;
 * 2) Auth restaura r21 → se lee el perfil (el primer getDoc puede fallar justo al iniciar sesión);
 * 3) llega el snapshot de users/{r21} desde useFirestore.
 */
function montar(opts: { dispositivo: PaisApp; cache?: Record<string, PaisApp>; esperar?: (ms: number) => Promise<void> }) {
  let pantalla: PaisApp = opts.dispositivo; // useState inicial: caché de la cuenta o dispositivo
  const cache: Record<string, PaisApp> = { ...(opts.cache || {}) };
  let dispositivo = opts.dispositivo;
  const historial: PaisApp[] = [pantalla];
  const cargador = crearCargadorPais({
    aplicar: (p) => { pantalla = p; historial.push(p); },
    leerPerfil: (uid) => leerPerfilCuenta(uid, { esperar: opts.esperar ?? (async () => {}) }),
    guardarCuenta: guardarPaisCuenta,
    leerCache: (uid) => cache[uid] ?? null,
    escribirCache: (uid, p) => { cache[uid] = p; },
    leerDispositivo: () => dispositivo,
    guardarDispositivo: (p) => { dispositivo = p; },
  });
  return { cargador, pantalla: () => pantalla, historial, cache, dispositivo: () => dispositivo };
}

const r21 = { nombre: 'QA R21', paisPreferido: 'CL', suenos: [{ id: 's1', nombre: 'Viaje a Puerto Varas', meta: 2000000, paisMoneda: 'CLP' }] };

beforeEach(() => {
  for (const k of Object.keys(servidor)) delete servidor[k];
  escrituras.length = 0;
  fallosGetDoc.n = 0;
});

describe('país de la cuenta en el orden de carga del #28 (QA: r21 abría en COP)', () => {
  it('perfil con paisPreferido=CL y dispositivo CO: abre en CL y no escribe nada', async () => {
    servidor['users/r21'] = { ...r21 };
    const app = montar({ dispositivo: 'CO' });
    await app.cargador.alCambiarSesion(null);
    await app.cargador.alCambiarSesion('r21');
    expect(app.pantalla()).toBe('CL');
    expect(escrituras).toEqual([]);
    expect(servidor['users/r21'].paisPreferido).toBe('CL');
  });

  it('si el primer getDoc falla al iniciar sesión, reintenta y abre en CL (antes quedaba en CO)', async () => {
    servidor['users/r21'] = { ...r21 };
    fallosGetDoc.n = 1;
    const app = montar({ dispositivo: 'CO' });
    await app.cargador.alCambiarSesion('r21');
    expect(app.pantalla()).toBe('CL');
    expect(escrituras).toEqual([]);
  });

  it('si todas las lecturas fallan, no escribe el CO del dispositivo y el snapshot del perfil lo corrige', async () => {
    servidor['users/r21'] = { ...r21 };
    fallosGetDoc.n = 99;
    const app = montar({ dispositivo: 'CO' });
    await app.cargador.alCambiarSesion('r21');
    expect(app.cargador.estado().cargado).toBe(false);
    expect(escrituras).toEqual([]);
    // useFirestore entrega users/{r21} por onSnapshot
    app.cargador.alLeerPerfil('r21', servidor['users/r21']);
    expect(app.pantalla()).toBe('CL');
    expect(escrituras).toEqual([]);
    expect(servidor['users/r21'].paisPreferido).toBe('CL');
  });

  it('nunca escribe el país del dispositivo en la cuenta (cuenta nueva sin documento ni datos)', async () => {
    const app = montar({ dispositivo: 'CO' });
    await app.cargador.alCambiarSesion('nueva');
    expect(app.pantalla()).toBe('CO');
    expect(escrituras).toEqual([]);
    expect(servidor['users/nueva']).toBeUndefined(); // no crea el documento antes del perfil ni de la migración
    // El primer uso elige Chile: eso sí se guarda
    app.cargador.elegir('CL');
    await Promise.resolve();
    expect(escrituras).toEqual([{ ruta: 'users/nueva', datos: { paisPreferido: 'CL' } }]);
  });

  it('una elección antes de leer el perfil espera a la lectura y entonces gana', async () => {
    servidor['users/r21'] = { ...r21, paisPreferido: 'CO' };
    fallosGetDoc.n = 99;
    const app = montar({ dispositivo: 'CO' });
    await app.cargador.alCambiarSesion('r21');
    app.cargador.elegir('CL');
    expect(escrituras).toEqual([]); // aún no se leyó el perfil
    app.cargador.alLeerPerfil('r21', servidor['users/r21']);
    await Promise.resolve();
    expect(app.pantalla()).toBe('CL');
    expect(escrituras).toEqual([{ ruta: 'users/r21', datos: { paisPreferido: 'CL' } }]);
  });

  it('cambio de cuenta en la misma pestaña (r16 en CO → salir → r21): r21 abre en CL', async () => {
    servidor['users/r16'] = { nombre: 'QA R16', paisPreferido: 'CO' };
    servidor['users/r21'] = { ...r21 };
    const app = montar({ dispositivo: 'CO' });
    await app.cargador.alCambiarSesion('r16');
    app.cargador.elegir('CL');
    app.cargador.elegir('CO');
    await Promise.resolve();
    escrituras.length = 0;
    await app.cargador.alCambiarSesion(null);
    await app.cargador.alCambiarSesion('r21');
    expect(app.pantalla()).toBe('CL');
    expect(escrituras).toEqual([]);
    // Un snapshot tardío de r16 no toca a r21
    app.cargador.alLeerPerfil('r16', servidor['users/r16']);
    expect(app.pantalla()).toBe('CL');
  });

  it('la respuesta lenta de la cuenta anterior se ignora', async () => {
    servidor['users/r16'] = { paisPreferido: 'CO' };
    servidor['users/r21'] = { ...r21 };
    const app = montar({ dispositivo: 'CO' });
    const lenta = app.cargador.alCambiarSesion('r16');
    await app.cargador.alCambiarSesion('r21');
    await lenta;
    expect(app.pantalla()).toBe('CL');
  });
});
