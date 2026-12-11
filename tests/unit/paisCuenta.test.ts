import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('../../src/firebase', () => ({ auth: { currentUser: null }, db: {} }));
import { resolverPais, esPais, clavePaisCuenta } from '../../src/paisCuenta';
import { TEXTOS_PRIMER_USO } from '../../src/primerUso';

const leer = (...p: string[]) => readFileSync(join(__dirname, '../../src', ...p), 'utf8');

describe('país por cuenta (ronda UX 1, #26 F1)', () => {
  it('con sesión manda el país de la cuenta y nunca el del dispositivo', () => {
    expect(resolverPais({ conSesion: true, paisCuenta: 'CO', paisDispositivo: 'CL' })).toBe('CO');
    expect(resolverPais({ conSesion: true, paisCuenta: null, paisDispositivo: 'CL' })).toBe('CO');
    expect(resolverPais({ conSesion: true, paisCuenta: 'CL', paisDispositivo: 'CO' })).toBe('CL');
  });
  it('sin sesión (invitado) se usa el del dispositivo', () => {
    expect(resolverPais({ conSesion: false, paisDispositivo: 'CL' })).toBe('CL');
    expect(resolverPais({ conSesion: false, paisDispositivo: 'XX' })).toBe('CO');
  });
  it('valida el país y separa la caché por uid', () => {
    expect(esPais('CL')).toBe(true);
    expect(esPais('US')).toBe(false);
    expect(clavePaisCuenta('a')).not.toBe(clavePaisCuenta('b'));
  });
  it('App carga el país con el cargador por cuenta y solo guarda elecciones explícitas', () => {
    const app = leer('App.tsx');
    expect(app).toContain('cargadorPais.alCambiarSesion(currentUser && !currentUser.isAnonymous ? currentUser.uid : null)');
    expect(app).toContain('(uid, perfil) => cargadorPais.alLeerPerfil(uid, perfil)');
    expect(app).toContain('onElegirPais={(p) => { handleTap(); elegirPais(p); }}');
    // Ya no hay un efecto que guarde en la cuenta cualquier cambio de selectedCountry
    expect(app).not.toContain('guardarPaisCuenta(uid, selectedCountry)');
    expect(app).not.toContain("localStorage.setItem('findream_selected_country', selectedCountry)");
    expect(leer('paisCuenta.ts')).toContain("{ paisPreferido: pais }, { merge: true }");
  });
});

describe('primer uso, bajas de la ronda UX 1', () => {
  it('un solo verbo para saltar y botón Volver', () => {
    expect(TEXTOS_PRIMER_USO.ES.saltarPaso).toBe('Saltar este paso');
    expect(TEXTOS_PRIMER_USO.ES.saltar).toBe('Saltar el tutorial');
    expect(TEXTOS_PRIMER_USO.EN.volver).toBe('Back');
    const pu = leer('components', 'PrimerUso.tsx');
    expect(pu).toContain("setPaso('pais')}>← {tx.volver}");
    expect(pu).toContain("setPaso('sueno')}>← {tx.volver}");
  });
  it('en Chile el ejemplo del sueño no dice Cartagena', () => {
    expect(TEXTOS_PRIMER_USO.ES.suenoNombreEjCL).not.toContain('Cartagena');
    expect(leer('components', 'PrimerUso.tsx')).toContain("pais === 'CL' ? tx.suenoNombreEjCL : tx.suenoNombreEj");
  });
  it('Esc cierra el asistente', () => {
    expect(leer('components', 'PrimerUso.tsx')).toContain("e.key !== 'Escape'");
  });
});

import { paisPorDatos, elegirPaisCuenta } from '../../src/paisCuenta';
import { debeMostrarAvisoLocal } from '../../src/avisoLocal';

describe('cuentas antiguas sin paisPreferido (ronda QA #26, r17)', () => {
  // Caso real de r17: todo en users/{uid} (no en paises/CL), con paisMoneda CLP; sin paisPreferido.
  // La regla anterior miraba solo users/{uid}/paises/{CO,CL}, que los usuarios normales no tienen,
  // así que availableCountries quedaba vacío y la cuenta abría en COP con $0.
  const r17 = {
    nombre: 'QA r17',
    transacciones: [{ id: 't1', tipo: 'Gasto', monto: 8500, fecha: '2026-12-03', paisMoneda: 'CLP' }],
    suenos: [{ id: 's1', nombre: 'Viaje', meta: 2000000, ahorroManual: 150000, paisMoneda: 'CLP' }],
  };
  it('detecta Chile por los datos y pide guardarlo', () => {
    expect(paisPorDatos(r17)).toBe('CL');
    expect(elegirPaisCuenta(r17, 'CO')).toEqual({ pais: 'CL', guardar: true, origen: 'datos' });
  });
  it('respeta paisPreferido si ya existe', () => {
    expect(elegirPaisCuenta({ ...r17, paisPreferido: 'CO' }, null)).toEqual({ pais: 'CO', guardar: false, origen: 'perfil' });
  });
  it('datos sin paisMoneda cuentan como Colombia; con ambos gana el más reciente y luego el mayor', () => {
    expect(paisPorDatos({ transacciones: [{ fecha: '2026-01-01' }] })).toBe('CO');
    expect(paisPorDatos({
      transacciones: [{ fecha: '2026-11-01', paisMoneda: 'COP' }, { fecha: '2026-12-02', paisMoneda: 'CLP' }],
    })).toBe('CL');
    expect(paisPorDatos({
      presupuestos: [{ moneda: 'CLP', creadoEn: '2026-12-01T10:00:00Z' }, { moneda: 'COP', creadoEn: '2026-12-01T09:00:00Z' }, { moneda: 'COP', creadoEn: '2026-12-01T08:00:00Z' }],
    })).toBe('CO');
    expect(paisPorDatos({ suscripciones: [{ moneda: 'USD' }] })).toBeNull();
    expect(paisPorDatos({ suscripciones: [{ moneda: 'CLP' }] })).toBe('CL');
  });
  it('sin datos usa la preferencia antigua del dispositivo y después Colombia, sin guardarlas en la cuenta', () => {
    expect(elegirPaisCuenta({ nombre: 'x' }, 'CL')).toEqual({ pais: 'CL', guardar: false, origen: 'dispositivo' });
    expect(elegirPaisCuenta(null, null)).toEqual({ pais: 'CO', guardar: false, origen: 'defecto' });
  });
});

describe('aviso «Modo Local Activo» (ronda QA #26)', () => {
  it('solo sin sesión y con la portada cerrada', () => {
    expect(debeMostrarAvisoLocal({ usuario: null, splashVisible: false })).toBe(true);
    expect(debeMostrarAvisoLocal({ usuario: { isAnonymous: false }, splashVisible: false })).toBe(false);
    expect(debeMostrarAvisoLocal({ usuario: null, splashVisible: true })).toBe(false);
    expect(debeMostrarAvisoLocal({ usuario: { isAnonymous: true }, splashVisible: false })).toBe(true);
  });
  it('el temporizador del aviso se cancela al entrar con sesión o al volver a la portada', () => {
    const hook = readFileSync(join(__dirname, '../../src/hooks/useFirestore.ts'), 'utf8');
    expect(hook).toContain('debeMostrarAvisoLocal({ usuario: auth.currentUser, splashVisible: showSplashRef.current })');
    expect(hook.match(/cancelarAvisoLocal\(\)/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
