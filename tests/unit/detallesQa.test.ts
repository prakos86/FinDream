import { describe, it, expect } from 'vitest';
import { correoValido } from '../../src/validacionesAuth';
import { CATEGORIA_POR_DEFECTO, descripcionPorDefecto, etiquetaNombreMovimiento } from '../../src/formularioMovimiento';
import { formatearMilesEntrada, leerMontoEntero } from '../../src/montoEntero';

describe('QA B1: correo antes de "¿Olvidaste tu contraseña?"', () => {
  it('acepta correos normales', () => {
    expect(correoValido('ana@gmail.com')).toBe(true);
    expect(correoValido('  ana.perez+fd@empresa.cl ')).toBe(true);
  });
  it('rechaza correos mal escritos sin llamar al servidor', () => {
    for (const c of ['', 'ana', 'ana@', 'ana@gmail', 'ana @gmail.com', '@gmail.com', 'ana@gmail.c']) {
      expect(correoValido(c)).toBe(false);
    }
  });
});

describe('QA B5/B6: formulario de movimiento', () => {
  it('un gasto nuevo arranca en "Otros", no en Vivienda', () => {
    expect(CATEGORIA_POR_DEFECTO).toBe('Otros');
  });
  it('sin nombre no inventa "Gasto en Vivienda"', () => {
    expect(descripcionPorDefecto('Gasto', 'Otros')).toBe('Gasto sin nombre');
    expect(descripcionPorDefecto('Gasto', undefined)).toBe('Gasto sin nombre');
    expect(descripcionPorDefecto('Gasto', 'Transporte')).toBe('Gasto en Transporte');
    expect(descripcionPorDefecto('Ingreso', 'Otros')).toBe('Ingreso manual');
  });
  it('la etiqueta del nombre depende del tipo', () => {
    expect(etiquetaNombreMovimiento('Ingreso', 'ES')).toBe('Nombre del ingreso');
    expect(etiquetaNombreMovimiento('Gasto', 'ES')).toBe('Nombre del gasto');
    expect(etiquetaNombreMovimiento('Ingreso', 'EN')).toBe('Income name');
  });
});

describe('QA B7: montos del sueño con separador de miles', () => {
  it('formatea con puntos y deja vacío el 0', () => {
    expect(formatearMilesEntrada(1500000)).toBe('1.500.000');
    expect(formatearMilesEntrada(800)).toBe('800');
    expect(formatearMilesEntrada(0)).toBe('');
    expect(formatearMilesEntrada(undefined)).toBe('');
  });
  it('lee lo escrito o pegado, y es estable al re-formatear', () => {
    expect(leerMontoEntero('1.500.000')).toBe(1500000);
    expect(leerMontoEntero('$ 2.000.000')).toBe(2000000);
    expect(leerMontoEntero('1.5000')).toBe(15000);
    expect(leerMontoEntero('')).toBe(0);
    expect(leerMontoEntero(formatearMilesEntrada(123456789))).toBe(123456789);
  });
});
