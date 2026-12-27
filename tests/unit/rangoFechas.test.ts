import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  alElegirDia,
  aniosSelector,
  celdasCalendario,
  diaEnMes,
  enRangoPersonalizado,
  fechaEnRango,
  filasCalendario,
  formatearRangoVisible,
  nombresDiasSemana,
  normalizarRango,
  primerDiaSemana,
  textosSelectorRango,
} from '../../src/rangoFechas';
import { SelectorRangoFechas } from '../../src/components/SelectorRangoFechas';

const leer = (...p: string[]) => readFileSync(join(__dirname, '..', '..', ...p), 'utf8');
const h = React.createElement;

describe('selección de rango en un solo calendario', () => {
  it('el primer clic fija el inicio y el segundo el fin', () => {
    const a = alElegirDia({ inicio: '', fin: '', esperandoFin: false }, '2026-03-04');
    expect(a).toEqual({ inicio: '2026-03-04', fin: '', esperandoFin: true });
    const b = alElegirDia(a, '2026-03-12');
    expect(b).toEqual({ inicio: '2026-03-04', fin: '2026-03-12', esperandoFin: false });
  });

  it('si el segundo día es anterior, invierte el orden', () => {
    const a = alElegirDia({ inicio: '', fin: '', esperandoFin: false }, '2026-03-12');
    expect(alElegirDia(a, '2026-03-04')).toEqual({ inicio: '2026-03-04', fin: '2026-03-12', esperandoFin: false });
  });

  it('dos clics en el mismo día dejan un rango de un solo día', () => {
    const a = alElegirDia({ inicio: '', fin: '', esperandoFin: false }, '2026-03-04');
    expect(alElegirDia(a, '2026-03-04')).toEqual({ inicio: '2026-03-04', fin: '2026-03-04', esperandoFin: false });
  });

  it('con un rango ya elegido, el siguiente clic empieza uno nuevo', () => {
    const previo = { inicio: '2026-03-04', fin: '2026-03-12', esperandoFin: false };
    expect(alElegirDia(previo, '2026-04-01')).toEqual({ inicio: '2026-04-01', fin: '', esperandoFin: true });
  });

  it('normalizarRango y fechaEnRango cubren extremos e interiores', () => {
    expect(normalizarRango('2026-03-12', '2026-03-04')).toEqual({ inicio: '2026-03-04', fin: '2026-03-12' });
    expect(fechaEnRango('2026-03-04', '2026-03-04', '2026-03-12')).toBe(true);
    expect(fechaEnRango('2026-03-08', '2026-03-04', '2026-03-12')).toBe(true);
    expect(fechaEnRango('2026-03-12', '2026-03-04', '2026-03-12')).toBe(true);
    expect(fechaEnRango('2026-03-13', '2026-03-04', '2026-03-12')).toBe(false);
    expect(fechaEnRango('2026-03-04', '2026-03-04', '')).toBe(true);
    expect(fechaEnRango('2026-03-05', '2026-03-04', '')).toBe(false);
  });
});

describe('filtrado de movimientos por rango personalizado', () => {
  it('sin inicio o sin fin muestra todos, como antes', () => {
    expect(enRangoPersonalizado('2026-03-08', '', '')).toBe(true);
    expect(enRangoPersonalizado('2026-03-08', '2026-03-04', '')).toBe(true);
    expect(enRangoPersonalizado('2026-03-08', '', '2026-03-12')).toBe(true);
  });

  it('incluye el día de inicio, el de fin y los intermedios; excluye fuera', () => {
    expect(enRangoPersonalizado('2026-03-04', '2026-03-04', '2026-03-12')).toBe(true);
    expect(enRangoPersonalizado('2026-03-08', '2026-03-04', '2026-03-12')).toBe(true);
    expect(enRangoPersonalizado('2026-03-12', '2026-03-04', '2026-03-12')).toBe(true);
    expect(enRangoPersonalizado('2026-03-03', '2026-03-04', '2026-03-12')).toBe(false);
    expect(enRangoPersonalizado('2026-03-13', '2026-03-04', '2026-03-12')).toBe(false);
  });

  it('un rango de un solo día solo deja ese día', () => {
    expect(enRangoPersonalizado('2026-03-04', '2026-03-04', '2026-03-04')).toBe(true);
    expect(enRangoPersonalizado('2026-03-05', '2026-03-04', '2026-03-04')).toBe(false);
  });

  it('acepta fechas con hora ISO sin correr el día', () => {
    expect(enRangoPersonalizado('2026-03-12T23:10:00', '2026-03-04', '2026-03-12')).toBe(true);
  });
});

describe('calendario y textos del selector', () => {
  it('marzo 2026: lunes primero en español (1 mar cae domingo) y domingo primero en inglés', () => {
    expect(primerDiaSemana('ES')).toBe(1);
    expect(primerDiaSemana('EN')).toBe(0);
    const es = celdasCalendario(2026, 2, 1);
    expect(es.length % 7).toBe(0);
    expect(es.slice(0, 6).every((c) => c === null)).toBe(true);
    expect(es[6]).toBe('2026-03-01');
    expect(es.filter(Boolean)).toHaveLength(31);
    const en = celdasCalendario(2026, 2, 0);
    expect(en[0]).toBe('2026-03-01');
    expect(nombresDiasSemana('ES')).toHaveLength(7);
    expect(nombresDiasSemana('EN')).toHaveLength(7);
    expect(filasCalendario(es).every((f) => f.length === 7)).toBe(true);
  });

  it('el cuadro muestra el rango en el idioma activo', () => {
    expect(formatearRangoVisible('', '', 'ES')).toBe('Elige un rango de fechas');
    expect(formatearRangoVisible('', '', 'EN')).toBe('Pick a date range');
    expect(formatearRangoVisible('2026-03-04', '', 'ES', true)).toMatch(/elige la fecha de fin/);
    expect(formatearRangoVisible('2026-03-04', '', 'EN', true)).toMatch(/choose the end date/);
    expect(formatearRangoVisible('2026-03-04', '2026-03-04', 'ES')).toMatch(/2026/);
    expect(formatearRangoVisible('2026-03-04', '2026-03-12', 'ES')).toMatch(/4 – /);
    expect(formatearRangoVisible('2026-03-04', '2026-03-12', 'EN')).toMatch(/Mar/);
    expect(formatearRangoVisible('2026-03-28', '2026-04-03', 'ES')).toMatch(/–/);
    expect(textosSelectorRango('ES').mesAnterior).toBe('Mes anterior');
    expect(textosSelectorRango('EN').mesAnterior).toBe('Previous month');
    expect(textosSelectorRango('ES').ayudaInicio).toBe('Elige la fecha de inicio');
    expect(textosSelectorRango('ES').ayudaFin).toBe('Ahora elige la fecha de fin');
    expect(textosSelectorRango('EN').ayudaInicio).toBe('Choose the start date');
    expect(textosSelectorRango('EN').ayudaFin).toBe('Now choose the end date');
    expect(textosSelectorRango('ES').limpiar).toBe('Limpiar');
    expect(textosSelectorRango('EN').limpiar).toBe('Clear');
  });

  it('B10: el cuadro cerrado con solo inicio no pide la fecha de fin', () => {
    expect(formatearRangoVisible('2026-03-04', '', 'ES')).not.toMatch(/elige la fecha de fin/);
    expect(formatearRangoVisible('2026-03-04', '', 'ES')).toMatch(/2026/);
    expect(formatearRangoVisible('2026-03-04', '', 'EN')).not.toMatch(/choose the end date/);
    const html = renderToStaticMarkup(h(SelectorRangoFechas, {
      inicio: '2026-03-04', fin: '', idioma: 'ES', onCambio: () => {},
    }));
    expect(html).not.toContain('elige la fecha de fin');
    expect(html).toMatch(/2026/);
  });

  it('M2: el año visible siempre entra en el selector, aunque quede fuera de 2011–2027', () => {
    const base = aniosSelector('2026-12-26');
    expect(base[0]).toBe(2011);
    expect(base[base.length - 1]).toBe(2027);
    expect(aniosSelector('2026-12-26', undefined, undefined, 2028)).toContain(2028);
    expect(aniosSelector('2026-12-26', undefined, undefined, 2009)).toContain(2009);
    expect(diaEnMes(2026, 1, 31)).toBe('2026-02-28');
  });

  it('M4: el botón principal anuncia la etiqueta y el rango visible', () => {
    const html = renderToStaticMarkup(h(SelectorRangoFechas, {
      inicio: '2026-03-04', fin: '2026-03-12', idioma: 'ES', onCambio: () => {},
    }));
    expect(html).toContain('selector-rango-fechas');
    expect(html).toContain('Rango de fechas');
    expect(html).toContain('4 – ');
    expect(html).toMatch(/aria-labelledby="[^"]+-etiqueta [^"]+-valor"/);
    expect(html).not.toContain('aria-label="Elegir rango de fechas"');
    expect(html).not.toMatch(/<label[^>]*for=/);
    expect(html).not.toContain('type="date"');
    expect(html).not.toContain('>Desde<');
    expect(html).not.toContain('>Hasta<');
    const en = renderToStaticMarkup(h(SelectorRangoFechas, {
      inicio: '', fin: '', idioma: 'EN', onCambio: () => {},
    }));
    expect(en).toContain('Date range');
    expect(en).toContain('Pick a date range');
    expect(en).toMatch(/aria-labelledby="[^"]+-etiqueta [^"]+-valor"/);
    expect(en).not.toContain('aria-label="Choose date range"');
    expect(en).not.toContain('>From<');
    expect(en).not.toContain('>To<');
  });
});

describe('Movimientos usa el selector único y conserva el filtro', () => {
  it('ResumenPanel ya no pinta dos inputs de fecha y monta SelectorRangoFechas', () => {
    const panel = leer('src', 'components', 'ResumenPanel.tsx');
    expect(panel).toContain('<SelectorRangoFechas');
    expect(panel).not.toMatch(/type="date"/);
    expect(panel).not.toContain("{selectedLanguage === 'ES' ? 'Desde' : 'From'}");
    expect(panel).not.toContain("{selectedLanguage === 'ES' ? 'Hasta' : 'To'}");
    expect(panel).toContain("filtroSeleccionado === 'Personalizado'");
    expect(panel).toContain("['Día', 'Semana', 'Mes', 'Año', 'Personalizado']");
  });

  it('App y cuotas filtran el rango con enRangoPersonalizado', () => {
    expect(leer('src', 'App.tsx')).toContain('enRangoPersonalizado(item.fecha, rangoInicio, rangoFin)');
    expect(leer('src', 'components', 'ResumenPanel.tsx')).toContain('enRangoPersonalizado(fecha, rangoInicio, rangoFin)');
  });

  it('el selector cierra con Escape, clic fuera y permite cambiar mes y año', () => {
    const src = leer('src', 'components', 'SelectorRangoFechas.tsx');
    expect(src).toContain("e.key === 'Escape'");
    expect(src).toContain('mousedown');
    expect(src).toContain('t.mesAnterior');
    expect(src).toContain('t.mesSiguiente');
    expect(src).toContain('aria-label={t.mes}');
    expect(src).toContain('aria-label={t.anio}');
    expect(src).toContain('role="dialog"');
    expect(src).toContain('ArrowLeft');
    expect(src).toContain('if (siguiente.esperandoFin) return;');
  });

  it('cubre los ajustes UX M1–M4 y los bajos B1–B10', () => {
    const src = leer('src', 'components', 'SelectorRangoFechas.tsx');
    expect(src).toContain('createPortal');
    expect(src).toContain('z-50');
    expect(src).toContain('bg-black/40');
    expect(src).toContain("e.key !== 'Tab'");
    expect(src).toContain('irAMes');
    expect(src).toContain('aniosSelector(hoyLocal(), inicio, fin, vista.anio)');
    expect(src).not.toContain('aria-label={t.abrir}');
    expect(src).toContain('aria-labelledby={`${idBase}-etiqueta ${idBase}-valor`}');
    expect(src).toContain("document.body.style.overflow = 'hidden'");
    expect(src).toContain('document.body.style.overflow = previo');
    expect(src).toContain('role="row"');
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain('ChevronDown');
    expect(src).toContain('t.limpiar');
    expect(src).toContain('min-h-[44px]');
    expect(src).toContain('ring-2 ring-indigo-600');
    expect(src).toContain('focus-visible:ring-indigo-600');
    expect(src).toContain('pendienteFin');
  });
});
