import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decidirPestanaEntrada, documentoTieneDatos, claveMiRutaVista, CAMPO_MI_RUTA_VISTA } from '../../src/pestanaEntrada';
import { errorTelefono, limpiarTelefono } from '../../src/telefono';

const leer = (...r: string[]) => readFileSync(join(__dirname, '..', '..', ...r), 'utf8');

describe('pestaña de entrada según la visita', () => {
  it('la primera entrada sin datos abre Mi Ruta', () => {
    expect(decidirPestanaEntrada({ yaVista: false, tieneDatos: false })).toBe('ruta');
  });
  it('desde la entrada siguiente abre Movimientos', () => {
    expect(decidirPestanaEntrada({ yaVista: true, tieneDatos: false })).toBe('finance');
    expect(decidirPestanaEntrada({ yaVista: true, tieneDatos: true })).toBe('finance');
  });
  it('una cuenta existente con datos va directo a Movimientos aunque no tenga la marca', () => {
    expect(decidirPestanaEntrada({ yaVista: false, tieneDatos: true })).toBe('finance');
  });
  it('detecta datos en el documento de usuario o de país', () => {
    expect(documentoTieneDatos(null)).toBe(false);
    expect(documentoTieneDatos({ nombre: 'Ana', transacciones: [], suenos: [] })).toBe(false);
    expect(documentoTieneDatos({ transacciones: [{ id: '1' }] })).toBe(true);
    expect(documentoTieneDatos({ suenos: [{ id: 's' }] })).toBe(true);
    expect(documentoTieneDatos({ gastosRecurrentes: [{}] })).toBe(true);
  });
  it('la marca se guarda por usuario en la cuenta y en localStorage', () => {
    expect(CAMPO_MI_RUTA_VISTA).toBe('miRutaVista');
    expect(claveMiRutaVista('abc')).toBe('findream_mi_ruta_vista_v1_abc');
    const app = leer('src', 'App.tsx');
    expect(app).toContain('{ [CAMPO_MI_RUTA_VISTA]: true }');
    expect(app).toContain("doc(db, 'users', uid)");
  });
  it('el primer uso sigue terminando en Mi Ruta', () => {
    expect(leer('src', 'App.tsx')).toContain("if (irARuta) setActiveTab('ruta');");
  });
});

describe('celular del perfil', () => {
  it('limpia espacios, guiones y paréntesis', () => {
    expect(limpiarTelefono('+57 (321) 456-7890')).toBe('+573214567890');
  });
  it('acepta números válidos de Colombia y Chile, y vacío', () => {
    expect(errorTelefono('', 'CO')).toBeNull();
    expect(errorTelefono('321 456 7890', 'CO')).toBeNull();
    expect(errorTelefono('+57 321 456 7890', 'CO')).toBeNull();
    expect(errorTelefono('+56 9 1234 5678', 'CL')).toBeNull();
    expect(errorTelefono('912345678', 'CL')).toBeNull();
  });
  it('rechaza números incompletos o con otro prefijo', () => {
    expect(errorTelefono('12345', 'CO')).toBeTruthy();
    expect(errorTelefono('+56 9 1234 5678', 'CO')).toBeTruthy();
    expect(errorTelefono('1234', 'CL')).toBeTruthy();
  });
  it('el campo es type=tel con estado local y guarda al salir', () => {
    const p = leer('src', 'components', 'ProfileModal.tsx');
    expect(p).toContain('id="perfil-celular"');
    expect(p).toContain('type="tel"');
    expect(p).toContain('inputMode="tel"');
    expect(p).toContain('value={celularLocal}');
    expect(p).not.toContain('saveUserProfileData({ ...userProfile, celular: e.target.value })');
    expect(p).toContain('guardarCelular();');
  });
});

describe('ajustes de UX del PR #49', () => {
  it('Movimientos vacío muestra la guía para importar o agregar arriba', () => {
    expect(leer('src', 'components', 'ResumenPanel.tsx')).toContain('id="primer-movimiento-vacio"');
  });
  it('el comentario de navegación ya no dice «con Mi Ruta como inicio»', () => {
    expect(leer('src', 'navegacion.ts')).not.toContain('con Mi Ruta como inicio');
  });
});
