import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', '..', ...p), 'utf8');

describe('ronda UX 1 sobre #28', () => {
  it('ALTA: el formulario de recurrentes no es un portal dentro de AnimatePresence (no se abría)', () => {
    const rec = leer('src', 'components', 'GastosRecurrentes.tsx');
    // AnimatePresence descarta hijos que no son elementos; el portal debe envolverla, no al revés
    expect(rec).not.toMatch(/<AnimatePresence>\s*\{showForm && enMarcoApp\(/);
    expect(rec).toMatch(/\{enMarcoApp\(\s*<AnimatePresence>\s*\{showForm && \(/);
    expect(rec).toContain('key="form-recurrente"');
    // dentro del marco de la app y con alto relativo al marco
    expect(rec).toContain("document.getElementById('ios-app-container')");
    expect(rec).toContain('max-h-[92%]');
  });
  it('el selector de país e idioma tiene texto de al menos 14 px', () => {
    // Desde #34 (main) país e idioma viven en Mi Cuenta > Preferencias (ProfileModal), con selects visibles de 14 px
    const app = leer('src', 'App.tsx');
    expect(app).not.toContain('cursor-pointer text-[10px]');
    const perfil = leer('src', 'components', 'ProfileModal.tsx');
    expect(perfil.match(/text-sm font-bold text-slate-800 selector-claro/g)?.length).toBe(2);
    expect(leer('src', 'index.css')).toMatch(/\.selector-claro option \{[^}]*font-size: 16px/);
  });
  it('sin correos ni datos del usuario en la consola', () => {
    const app = leer('src', 'App.tsx');
    expect(app).not.toContain('usuario autenticado:');
    expect(app).not.toMatch(/console\.\w+\([^)]*\.email/);
    expect(leer('src', 'components', 'ChatPanel.tsx')).not.toContain('"acciones:", JSON.stringify(actionsList)');
  });
  it('Suscripciones: un solo botón de agregar y ejemplo en CLP para Chile', () => {
    const sus = leer('src', 'components', 'SuscripcionesPanel.tsx');
    expect(sus).not.toContain('absolute bottom-24 right-5 z-40');
    expect(sus).not.toContain('border-dashed border-teal-300');
    expect(sus).toContain('{suscripciones.length > 0 && (');
    expect(sus).toContain("moneda === 'CLP' ? (isEn ? 'E.g. 6.990' : 'Ej. 6.990')");
    expect(sus).toContain('useState<\'USD\' | \'CLP\' | \'COP\'>(monedaPais)');
  });
  it('«Prako» sin «de FinDream AI» y Recharts sin ancho -1 inicial', () => {
    const app = leer('src', 'App.tsx');
    expect(app).not.toContain('FinDream AI');
    expect(leer('src', 'components', 'ResumenPanel.tsx')).toContain('initialDimension={{ width: 300, height: 220 }}');
    expect(leer('src', 'components', 'TendenciaMensual.tsx')).toContain('initialDimension');
  });
});

import { diasAlCambiarFrecuencia, DIAS_INGRESO_DEFECTO, FRECUENCIA_INGRESO_DEFECTO, factorMensual } from '../../src/recurrentes';

describe('ingreso recurrente: Mensual con un día (ronda QA #28, baja)', () => {
  it('el ingreso nuevo abre en Mensual con un solo día y cuenta 1 vez al mes', () => {
    expect(FRECUENCIA_INGRESO_DEFECTO).toBe('Mensual');
    expect(DIAS_INGRESO_DEFECTO).toHaveLength(1);
    expect(factorMensual(FRECUENCIA_INGRESO_DEFECTO, DIAS_INGRESO_DEFECTO)).toBe(1);
    const comp = readFileSync(join(__dirname, '../../src/components/GastosRecurrentes.tsx'), 'utf8');
    expect(comp).toContain('frecuencia: esIngreso ? FRECUENCIA_INGRESO_DEFECTO');
    expect(comp).toContain('diasAlCambiarFrecuencia(freq, form.diasPago');
    expect(comp).not.toContain("frecuencia: 'Quincenal', diasPago");
  });
  it('al pasar a Mensual se queda un solo día y conserva el elegido (Quincenal 15 y 30 → 30; ver uiPulidoDic12)', () => {
    expect(diasAlCambiarFrecuencia('Mensual', [15, 30])).toEqual([30]);
    expect(factorMensual('Mensual', diasAlCambiarFrecuencia('Mensual', [15, 30]))).toBe(1);
    expect(diasAlCambiarFrecuencia('Mensual', [])).toEqual(DIAS_INGRESO_DEFECTO);
  });
  it('Quincenal sigue sugiriendo 15 y 30 y las demás frecuencias conservan los días', () => {
    expect(diasAlCambiarFrecuencia('Quincenal', [30])).toEqual([15, 30]);
    expect(diasAlCambiarFrecuencia('Quincenal', [10, 25])).toEqual([10, 25]);
    expect(diasAlCambiarFrecuencia('Semanal', [15, 30])).toEqual([15, 30]);
  });
});
