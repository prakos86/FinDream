import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEXTOS_NAV } from '../../src/navegacion';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', '..', ...p), 'utf8');

describe('ronda UX 1 sobre #27', () => {
  const app = leer('src', 'App.tsx');
  it('el toque corto del «+» (táctil) abre directo el formulario', () => {
    const fin = app.slice(app.indexOf('const endPressLong'), app.indexOf('const cancelPressLong'));
    expect(fin).toContain("setPopupInitialChoice('form')");
    expect(fin).not.toContain("setPopupInitialChoice('choice')");
  });
  it('«Importar extracto» se encuentra en «Más formas de registrar»', () => {
    expect(TEXTOS_NAV.ES.masFormasDetalle).toContain('Importar extracto');
    expect(TEXTOS_NAV.EN.masFormasDetalle).toContain('Import statement');
    expect(app).toContain("'Importar extracto o documento (PDF, Excel, foto o video)'");
  });
  it('el «+» queda por debajo de los modales y el de suscripciones va dentro del marco', () => {
    // Desde lg (escritorio, JAR-29) el «+» flotante se oculta: lo reemplaza la barra lateral
    expect(app).toContain('className="absolute left-1/2 -translate-x-1/2 z-40 lg:hidden"');
    const sus = leer('src', 'components', 'SuscripcionesPanel.tsx');
    expect(sus).toContain('{showModal && enMarco(');
    expect(sus).toContain('z-[60]');
  });
  it('Finn recibe el plan mensual con un nombre que no se confunde con ahorro asignado', () => {
    expect(leer('src', 'components', 'ChatPanel.tsx')).toContain('planAhorroMensual: s.ahorroManual || 0');
    expect(leer('api', 'gemini', 'chat.ts')).toContain('planAhorroMensual = lo que PLANEA ahorrar cada mes');
  });
});
