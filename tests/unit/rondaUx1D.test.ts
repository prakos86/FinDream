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
    const app = leer('src', 'App.tsx');
    expect(app).not.toContain('cursor-pointer text-[10px] selector-claro');
    expect(app).toContain("<span className=\"text-sm font-black text-slate-700\">");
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
    expect(app).toContain('initialDimension={{ width: 300, height: 220 }}');
    expect(leer('src', 'components', 'TendenciaMensual.tsx')).toContain('initialDimension');
  });
});
