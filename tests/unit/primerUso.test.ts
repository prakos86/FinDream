import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ejemploMonto, accionBotonSueno, debeMostrarPrimerUso, esCuentaNueva, movimientoPrimerUso, clavePrimerUso, TEXTOS_PRIMER_USO } from '../../src/primerUso';
import { PrimerUso } from '../../src/components/PrimerUso';

// Revisión UX 1, A3: primer uso guiado solo para cuentas nuevas, una vez por usuario.
const ahora = new Date('2026-12-03T20:00:00-08:00');
const base = {
  conSesion: true, datosCargados: true, yaCompletado: false,
  creationTime: '2026-12-03T10:00:00Z', cantidadMovimientos: 0, cantidadSuenos: 0,
};

describe('primer uso guiado', () => {
  it('se muestra a una cuenta nueva y vacía', () => {
    expect(debeMostrarPrimerUso(base, ahora)).toBe(true);
  });

  it('no se muestra a cuentas existentes, con datos, sin sesión, antes de cargar o ya completado', () => {
    expect(debeMostrarPrimerUso({ ...base, creationTime: '2026-01-10T10:00:00Z' }, ahora)).toBe(false);
    expect(debeMostrarPrimerUso({ ...base, cantidadMovimientos: 3 }, ahora)).toBe(false);
    expect(debeMostrarPrimerUso({ ...base, cantidadSuenos: 1 }, ahora)).toBe(false);
    expect(debeMostrarPrimerUso({ ...base, conSesion: false }, ahora)).toBe(false);
    expect(debeMostrarPrimerUso({ ...base, datosCargados: false }, ahora)).toBe(false);
    expect(debeMostrarPrimerUso({ ...base, yaCompletado: true }, ahora)).toBe(false);
    expect(debeMostrarPrimerUso({ ...base, creationTime: null }, ahora)).toBe(false);
  });

  it('cuenta nueva = creada hace menos de 7 días', () => {
    expect(esCuentaNueva('2026-11-28T10:00:00Z', ahora)).toBe(true);
    expect(esCuentaNueva('2026-11-20T10:00:00Z', ahora)).toBe(false);
    expect(esCuentaNueva('no-es-fecha', ahora)).toBe(false);
  });

  it('el ejemplo de monto usa el prefijo del idioma y el formato de pesos de la app', () => {
    expect(ejemploMonto(25000, 'ES')).toBe('Ej. 25.000');
    expect(ejemploMonto(25000, 'EN')).toBe('e.g. 25.000');
    expect(TEXTOS_PRIMER_USO.EN.movTitulo).toBe('Log your first expense or income');
  });

  it('la marca es por usuario', () => {
    expect(clavePrimerUso('abc')).not.toBe(clavePrimerUso('xyz'));
  });

  it('el movimiento lleva país, categoría solo en gastos y descripción por defecto', () => {
    const g = movimientoPrimerUso({ tipo: 'Gasto', monto: 7000.4, categoria: 'Transporte', fecha: '2026-12-03' }, 'CL', 't1');
    expect(g).toMatchObject({ id: 't1', tipo: 'Gasto', monto: 7000, categoria: 'Transporte', paisMoneda: 'CLP', formaPago: 'Efectivo', fecha: '2026-12-03' });
    expect(g.descripcion.length).toBeGreaterThan(0);
    const i = movimientoPrimerUso({ tipo: 'Ingreso', monto: 2_000_000, categoria: 'Transporte', fecha: '2026-12-03' }, 'CO', 't2');
    expect(i.categoria).toBeUndefined();
    expect(i.paisMoneda).toBe('COP');
  });

  it('ES y EN tienen las mismas claves', () => {
    expect(Object.keys(TEXTOS_PRIMER_USO.EN).sort()).toEqual(Object.keys(TEXTOS_PRIMER_USO.ES).sort());
  });

  for (const idioma of ['ES', 'EN'] as const) {
    it(`arranca por el país, con paso 1 de 3 y opción de saltar (${idioma})`, () => {
      const html = renderToStaticMarkup(React.createElement(PrimerUso, {
        idioma, pais: 'CO', datosCargados: true, categorias: [],
        onElegirPais: () => {}, onCrearSueno: () => {}, onCrearMovimiento: () => {}, onTerminar: () => {},
      }));
      const tx = TEXTOS_PRIMER_USO[idioma];
      expect(html).toContain(tx.paisTitulo);
      expect(html).toContain(tx.progreso(1, 3));
      expect(html).toContain(tx.saltar);
      expect(html).toContain('role="dialog"');
      expect(html).toContain(`aria-label="${tx.dialogo}"`);
      expect(html).not.toMatch(/extracto|cuotas|statement|installment/i);
    });
  }

  it('el tutorial viejo de extractos y cuotas ya no está en App', () => {
    const app = readFileSync(join(__dirname, '..', '..', 'src', 'App.tsx'), 'utf8');
    expect(app).not.toContain('Controla tus cuotas sin estrés');
    expect(app).not.toContain('Toma una foto de tu extracto bancario');
    expect(app).toContain('<PrimerUso');
  });

  it('el paso 1 dice dónde se cambia el país: encabezado o Mi Cuenta › Preferencias (QA dic 11, UX PR #58 B4)', () => {
    expect(TEXTOS_PRIMER_USO.ES.paisTexto).toContain('Mi Cuenta › Preferencias');
    expect(TEXTOS_PRIMER_USO.EN.paisTexto).toContain('My Account › Preferences');
    // JAR-31 / UX PR #58 B4: el país también se cambia desde el selector del encabezado
    expect(TEXTOS_PRIMER_USO.ES.paisTexto).toContain('desde el encabezado o en Mi Cuenta › Preferencias');
    expect(TEXTOS_PRIMER_USO.EN.paisTexto).toContain('from the header or in My Account › Preferences');
    const html = renderToStaticMarkup(React.createElement(PrimerUso, {
      idioma: 'ES', pais: 'CO', datosCargados: true, categorias: [],
      onElegirPais: () => {}, onCrearSueno: () => {}, onCrearMovimiento: () => {}, onTerminar: () => {},
    }));
    expect(html).toContain('Mi Cuenta › Preferencias');
  });

  it('«Volver» del paso 3 no permite crear un sueño duplicado (QA dic 11)', () => {
    expect(accionBotonSueno(false)).toBe('crear');
    expect(accionBotonSueno(true)).toBe('continuar');
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'PrimerUso.tsx'), 'utf8');
    // El sueño se marca como guardado al crearlo, y el botón solo crea si todavía no lo está
    expect(src).toContain('onCrearSueno(nombre.trim(), meta, mensual);\n    setSuenoGuardado(true);');
    const guardar = src.slice(src.indexOf('const guardarSueno = () => {'), src.indexOf('onCrearSueno('));
    expect(guardar).toContain("if (accionBotonSueno(suenoGuardado) === 'continuar') { setPaso('movimiento'); return; }");
    // Con el sueño guardado, los campos quedan bloqueados y el botón dice «Continuar»
    expect(src).toContain('disabled={suenoGuardado} value={nombre}');
    expect(src).toContain('{suenoGuardado ? tx.continuar :');
    expect(src).toContain('tx.suenoGuardado');
  });
});

describe('Mi Cuenta › Preferencias (UX dic 11)', () => {
  it('País e Idioma van en una columna por debajo de 420 px para que «Colombia (COP)» no se corte', () => {
    const perfil = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'ProfileModal.tsx'), 'utf8');
    expect(perfil).toContain('grid grid-cols-1 min-[420px]:grid-cols-2 gap-3');
    expect(perfil).not.toContain('grid grid-cols-2 gap-3');
    expect(perfil).toContain('🇨🇴 Colombia (COP)');
  });
});
