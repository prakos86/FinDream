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
  it('App carga el país al cambiar de cuenta y lo guarda en users/{uid}', () => {
    const app = leer('App.tsx');
    expect(app).toContain('leerPaisCuenta(uid)');
    expect(app).toContain('guardarPaisCuenta(uid, selectedCountry)');
    expect(app).toContain('setSelectedCountry(paisDispositivo())');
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
