import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PESTANAS_PRINCIPALES, SECCIONES_MOVIMIENTOS, PESTANA_INICIO, pestanaActivaPrincipal, esSeccionDeMovimientos, TEXTOS_NAV } from '../../src/navegacion';

// Revisión UX 1, A5/M1/M4: 4 pestañas y el «+», Mi Ruta como inicio, «+» directo y un solo Prako.
const leer = (...r: string[]) => readFileSync(join(__dirname, '..', '..', 'src', ...r), 'utf8');
const app = leer('App.tsx');

describe('navegación (UX 1 A5)', () => {
  it('hay 4 pestañas principales y Movimientos es el inicio (antes Mi Ruta, UX 1 A5)', () => {
    expect(PESTANAS_PRINCIPALES.map(p => p.id)).toEqual(['ruta', 'finance', 'cloud', 'insights']);
    expect(PESTANA_INICIO).toBe('finance');
    expect(app).toContain('useState<Pestana>(PESTANA_INICIO)');
  });

  it('ninguna pantalla se pierde: todas caen en una pestaña principal', () => {
    for (const tab of ['finance', 'cloud', 'productos', 'portafolios', 'insights', 'suscripciones', 'recurrentes', 'ruta'] as const) {
      expect(PESTANAS_PRINCIPALES.some(p => p.incluye.includes(tab)), tab).toBe(true);
    }
    expect(pestanaActivaPrincipal('suscripciones')).toBe('finance');
    expect(pestanaActivaPrincipal('productos')).toBe('finance');
    expect(pestanaActivaPrincipal('portafolios')).toBe('finance');
    expect(esSeccionDeMovimientos('portafolios')).toBe(true);
    expect(esSeccionDeMovimientos('cloud')).toBe(false);
    expect(SECCIONES_MOVIMIENTOS.map(s => s.tab)).toEqual(['finance', 'suscripciones', 'productos', 'portafolios']);
  });

  it('etiquetas en ES y EN', () => {
    for (const p of [...PESTANAS_PRINCIPALES, ...SECCIONES_MOVIMIENTOS]) {
      expect(p.etiqueta.ES.length).toBeGreaterThan(0);
      expect(p.etiqueta.EN.length).toBeGreaterThan(0);
    }
    expect(Object.keys(TEXTOS_NAV.EN).sort()).toEqual(Object.keys(TEXTOS_NAV.ES).sort());
  });

  it('la barra inferior es un <nav> de 5 columnas con aria-current', () => {
    expect(app).toContain('<nav id="bottom-nav-scroll" aria-label={tn.navPrincipal}');
    expect(app).toContain("aria-current={isActive ? 'page' : undefined}");
    expect(app).not.toContain('findream_tab_order_v1');
  });
});

describe('«+» directo (UX 1 M1)', () => {
  it('el «+» abre el formulario y las demás formas quedan plegadas', () => {
    const i = app.indexOf("El «+» abre directo el formulario");
    expect(i).toBeGreaterThan(0);
    expect(app.slice(i, i + 200)).toContain("setPopupInitialChoice('form')");
    expect(app).toContain('id="btn-mas-formas"');
    expect(app).toContain('id="btn-choice-volver"');
  });

  it('el formulario dice Gasto | Ingreso, sin Pasivo/Activo', () => {
    const form = leer('components', 'TransactionForm.tsx');
    expect(form).not.toMatch(/Gasto \(Pasivo\)|Ingreso \(Activo\)|Expense \(Liability\)|Income \(Asset\)/);
    expect(form).toContain("aria-pressed={popupTipo === 'Gasto'}");
  });

  it('el formulario del «+» se parece al del primer uso: categorías en chips y cuotas en «Más opciones»', () => {
    const form = leer('components', 'TransactionForm.tsx');
    expect(form).not.toContain('grid grid-cols-3 gap-1.5 max-h-44');
    expect(form).toContain('aria-pressed={isSel}');
    // en modo local la lista llega vacía: se muestran las categorías por defecto
    expect(form).toContain('categorias.length > 0 ? categorias : CATEGORIAS_POR_DEFECTO');
    const mas = form.indexOf('id="btn-mas-opciones"');
    expect(mas).toBeGreaterThan(0);
    expect(form.indexOf('id="select-forma-pago"')).toBeGreaterThan(mas);
    expect(form.indexOf("'Cuotas totales (Opcional)'")).toBeGreaterThan(mas);
    // el monto va antes que el nombre
    expect(form.indexOf('id="input-monto"')).toBeLessThan(form.indexOf('id="input-descripcion"'));
  });

  it('activos y pasivos siguen accesibles (Activos e inversiones dentro de Movimientos)', () => {
    expect(app).toContain("activeTab === 'portafolios' ? (");
    expect(SECCIONES_MOVIMIENTOS.find(s => s.tab === 'portafolios')?.etiqueta.ES).toBe('Activos');
    expect(SECCIONES_MOVIMIENTOS.find(s => s.tab === 'productos')?.etiqueta.EN).toBe('Cards');
  });
});

describe('un solo Prako (UX 1 M4)', () => {
  it('Mi Cuenta ya no ofrece un segundo chat de soporte con IA', () => {
    const perfil = leer('components', 'ProfileModal.tsx');
    expect(perfil).not.toMatch(/Chatear con Soporte IA|Asistente de Soporte con IA/);
    expect(perfil).toContain('tn.soporteBoton');
  });

  it('Prako se abre desde el sueño y desde el Balance con una pregunta sugerida', () => {
    // Tras dividir App.tsx en paneles (#35–#40): App arma los atajos y los paneles los muestran
    expect(app).toContain('abrirPrako(tn.preguntaSuenoTexto(');
    expect(app).toContain('abrirPrako(tn.preguntaBalanceTexto)');
    expect(app).toContain('preguntaPrako={preguntaPrako}');
    expect(leer('components', 'SuenosPanel.tsx')).toContain('preguntarPrako.onClick(activo.nombre)');
    expect(leer('components', 'ResumenPanel.tsx')).toContain('onClick={preguntarPrako.onClick}');
    expect(leer('components', 'InsightsPanel.tsx')).toContain('preguntaInicial={preguntaPrako}');
  });

  it('el chat no muestra el nombre del modelo', () => {
    const chat = leer('components', 'ChatPanel.tsx');
    expect(chat).not.toContain('Gemini 2.5\n');
    expect(chat).not.toContain('✦ Gemini 2.5');
    expect(chat).not.toContain('FinDream / Gemini AI');
  });
});
