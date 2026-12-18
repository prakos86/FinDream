import { describe, it, expect } from 'vitest';
import { fechaCorreoVisible } from '../../src/components/CargaCorreo';
describe('fechaCorreoVisible', () => {
  it('instante ISO con hora en día local', () => {
    const iso = '2026-12-18T03:25:00.000Z';
    const esperado = new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
    expect(fechaCorreoVisible(iso, 'ES')).toBe(esperado);
    if (process.env.TZ === 'America/Bogota') expect(fechaCorreoVisible(iso, 'ES')).toContain('17');
  });
  it('fecha sola no se corre', () => {
    expect(fechaCorreoVisible('2026-12-04', 'ES')).toMatch(/^4 dic/);
    expect(fechaCorreoVisible('2026-12-04', 'EN')).toMatch(/^Dec 4/);
  });
});
