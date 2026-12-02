import { describe, it, expect } from 'vitest';
import {
  UF_API_URL,
  UF_VALOR_RESPALDO,
  clpAUF,
  formatearUF,
  parsearRespuestaUF,
  ufACLP,
  valorUFRespaldo,
} from '../../src/uf';

describe('parsearRespuestaUF (formato real de mindicador.cl)', () => {
  const respuesta = {
    version: '1.7.0',
    autor: 'mindicador.cl',
    codigo: 'uf',
    nombre: 'Unidad de fomento (UF)',
    unidad_medida: 'Pesos',
    serie: [{ fecha: '2026-12-01T03:00:00.000Z', valor: 41446.78 }],
  };

  it('lee valor y fecha', () => {
    expect(parsearRespuestaUF(respuesta)).toEqual({ valor: 41446.78, fecha: '2026-12-01', esRespaldo: false });
  });

  it('formatos inesperados devuelven null', () => {
    expect(parsearRespuestaUF(null)).toBeNull();
    expect(parsearRespuestaUF({})).toBeNull();
    expect(parsearRespuestaUF({ serie: [] })).toBeNull();
    expect(parsearRespuestaUF({ serie: [{ fecha: '2026-12-01', valor: 'abc' }] })).toBeNull();
    expect(parsearRespuestaUF({ serie: [{ fecha: '2026-12-01', valor: 0 }] })).toBeNull();
    expect(parsearRespuestaUF({ serie: [{ fecha: '2026-12-01', valor: -5 }] })).toBeNull();
  });

  it('acepta valor como texto numérico y fecha ausente', () => {
    expect(parsearRespuestaUF({ serie: [{ valor: '39000.5' }] })).toEqual({ valor: 39000.5, fecha: '', esRespaldo: false });
  });
});

describe('conversión UF <-> CLP', () => {
  it('UF a CLP en pesos enteros', () => {
    expect(ufACLP(1, 41446.78)).toBe(41447);
    expect(ufACLP(500, 41446.78)).toBe(20_723_390);
    expect(ufACLP(0.5, 40000)).toBe(20000);
  });

  it('CLP a UF con 2 decimales', () => {
    expect(clpAUF(41446.78 * 100, 41446.78)).toBe(100);
    expect(clpAUF(20_000_000, 40000)).toBe(500);
  });

  it('entradas inválidas dan 0', () => {
    expect(ufACLP(0, 40000)).toBe(0);
    expect(ufACLP(-1, 40000)).toBe(0);
    expect(ufACLP(10, 0)).toBe(0);
    expect(ufACLP(NaN, 40000)).toBe(0);
    expect(clpAUF(0, 40000)).toBe(0);
    expect(clpAUF(1000, 0)).toBe(0);
  });
});

describe('respaldo y formato', () => {
  it('el respaldo se marca como aproximado', () => {
    const r = valorUFRespaldo();
    expect(r.esRespaldo).toBe(true);
    expect(r.valor).toBe(UF_VALOR_RESPALDO);
    expect(r.valor).toBeGreaterThan(30000);
  });

  it('usa la API pública de mindicador.cl', () => {
    expect(UF_API_URL).toBe('https://mindicador.cl/api/uf');
  });

  it('formatea UF en es-CL', () => {
    expect(formatearUF(1500)).toBe('UF 1.500');
    expect(formatearUF(1234.5)).toBe('UF 1.234,5');
  });
});
