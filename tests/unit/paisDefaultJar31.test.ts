import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { decidirPaisAlAbrir } from '../../src/paisCuenta';

const fuente = (f: string) => fs.readFileSync(path.join(__dirname, '../../src', f), 'utf8');

describe('país por defecto al abrir (JAR-31)', () => {
  const base = { conSesion: true, paisesConDatos: 2, cargado: true, ultimoDispositivo: null as unknown };

  it('con país por defecto en el perfil entra directo, aunque haya datos en CO y CL', () => {
    expect(decidirPaisAlAbrir({ ...base, origen: 'perfil' })).toBe('entrar');
  });
  it('si la persona ya eligió en esta sesión, no se pregunta', () => {
    expect(decidirPaisAlAbrir({ ...base, origen: 'eleccion' })).toBe('entrar');
  });
  it('el país deducido de los datos cuenta como default (ya se guarda)', () => {
    expect(decidirPaisAlAbrir({ ...base, origen: 'datos' })).toBe('entrar');
  });
  it('sin default en la cuenta, usa el último país del dispositivo y lo guarda como default', () => {
    expect(decidirPaisAlAbrir({ ...base, origen: 'dispositivo', ultimoDispositivo: 'CL' })).toBe('usar-ultimo-y-guardar');
  });
  it('sin default ni último país conocido, pregunta', () => {
    expect(decidirPaisAlAbrir({ ...base, origen: 'defecto' })).toBe('preguntar');
  });
  it('espera a que llegue el perfil de la cuenta antes de decidir', () => {
    expect(decidirPaisAlAbrir({ ...base, cargado: false, origen: null })).toBe('esperar');
  });
  it('con datos en un solo país nunca pregunta', () => {
    expect(decidirPaisAlAbrir({ ...base, paisesConDatos: 1, origen: 'defecto' })).toBe('entrar');
    expect(decidirPaisAlAbrir({ ...base, paisesConDatos: 0, cargado: false, origen: null })).toBe('entrar');
  });
  it('sin sesión: entra al último país del dispositivo; si no hay, pregunta', () => {
    expect(decidirPaisAlAbrir({ ...base, conSesion: false, cargado: false, origen: null, ultimoDispositivo: 'CO' })).toBe('entrar');
    expect(decidirPaisAlAbrir({ ...base, conSesion: false, cargado: false, origen: null })).toBe('preguntar');
  });

  it('App usa la decisión y vuelve a evaluar cuando se aplica el país de la cuenta', () => {
    const app = fuente('App.tsx');
    expect(app).toContain('decidirPaisAlAbrir({ conSesion, paisesConDatos: availableCountries.length, cargado, origen, ultimoDispositivo: ultimoPaisDispositivo() })');
    expect(app).toContain("if (decision === 'esperar') return;");
    expect(app).toContain("if (decision === 'preguntar') setShowCountrySelector(true);");
    expect(app).toContain("else if (decision === 'usar-ultimo-y-guardar') elegirPais(selectedCountry);");
    expect(app).toContain('versionPais]');
  });

  it('la cabecera tiene el selector CO/CL accesible, en móvil y escritorio, y cambiar guarda el default', () => {
    const app = fuente('App.tsx');
    const i = app.indexOf('id="selector-pais-cabecera"');
    expect(i).toBeGreaterThan(0);
    const bloque = app.slice(i, app.indexOf('id="btn-mi-cuenta"', i));
    expect(bloque).toContain('role="group"');
    expect(bloque).toContain('aria-pressed={activo}');
    expect(bloque).toContain('aria-label={nombre}');
    expect(bloque).toContain('cambiarPaisConAviso(pais)');
    expect(bloque).toContain('focus-visible:ring-2');
    expect(bloque).not.toContain('lg:hidden');
    // cambiarPaisConAviso guarda la elección en la cuenta (país por defecto)
    expect(app).toMatch(/const cambiarPaisConAviso = [\s\S]{0,200}elegirPais\(pais\);/);
  });

  it('Mi Cuenta indica que el país elegido queda como default, en ES y EN', () => {
    const pm = fuente('components/ProfileModal.tsx');
    expect(pm).toContain('También queda como tu país por defecto al abrir la app.');
    expect(pm).toContain('It also becomes your default country when the app opens.');
  });

  it('B1 (UX PR #58): cada opción del selector de país mide al menos 40 px de alto y ancho', () => {
    const app = fuente('App.tsx');
    const i = app.indexOf('id="selector-pais-cabecera"');
    const bloque = app.slice(i, app.indexOf('</button>', i));
    expect(bloque).toContain('min-h-[40px] min-w-[40px]');
    expect(bloque).not.toContain('min-h-[32px]');
  });

  it('B2 (UX PR #58): los avisos salen debajo del encabezado y no tapan el selector', () => {
    const a = fuente('components/AvisoGlobal.tsx');
    expect(a).toContain('top-[calc(4.75rem+env(safe-area-inset-top,0px))]');
    expect(a).toContain('lg:top-20');
    expect(a).not.toContain('lg:top-6');
  });

  it('B4 (UX PR #58): el primer uso dice que el país se cambia desde el encabezado o en Mi Cuenta', () => {
    const pu = fuente('primerUso.ts');
    expect(pu).toContain('Puedes cambiarlo después desde el encabezado o en Mi Cuenta › Preferencias.');
    expect(pu).toContain('You can change it later from the header or in My Account › Preferences.');
  });
});
