import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fechaCampo } from '../../src/fechas';
import { textoCambioPais } from '../../src/textos';
import { TEXTOS_PRESUPUESTO as TEXTOS } from '../../src/presupuestosTextos';

// PR D: hallazgos medios de la revisión UX 1 y pendientes de QA (ronda 2 y producción).
const leer = (...r: string[]) => readFileSync(join(__dirname, '..', '..', 'src', ...r), 'utf8');

describe('fechas legibles (UX 1 M2)', () => {
  it('muestra día y mes en palabras, no MM/DD', () => {
    expect(fechaCampo('2026-12-03', 'ES', '2026-12-03')).toMatch(/^Hoy · 3 dic/);
    expect(fechaCampo('2026-12-02', 'ES', '2026-12-03')).toMatch(/^Ayer · 2 dic/);
    expect(fechaCampo('2026-12-04', 'ES', '2026-12-10')).toMatch(/4 dic/);
    expect(fechaCampo('2026-12-04', 'ES', '2026-12-10')).not.toMatch(/12\/04/);
    expect(fechaCampo('2026-12-03', 'EN', '2026-12-03')).toMatch(/^Today · Dec 3/);
    expect(fechaCampo('', 'ES')).toBe('Elige una fecha');
  });
  it('los formularios de movimiento usan InputFecha', () => {
    expect(leer('components', 'TransactionForm.tsx')).toContain('<InputFecha');
    expect(leer('App.tsx')).toContain('<InputFecha');
  });
});

describe('cambio de país (UX 1 M3)', () => {
  it('avisa que los datos del otro país siguen guardados, en ES y EN', () => {
    const cl = textoCambioPais('CL', 'ES');
    expect(cl.titulo).toContain('Chile');
    expect(cl.texto).toContain('CLP');
    expect(cl.texto).toContain('Colombia');
    expect(textoCambioPais('CO', 'EN').texto).toMatch(/COP.*Chile/);
  });
  it('el selector del encabezado usa el aviso y las opciones se ven (no blanco sobre blanco)', () => {
    // Desde #34 (main) el selector está en Mi Cuenta > Preferencias: App le pasa el cambio con aviso
    const app = leer('App.tsx');
    expect(app).toContain('setSelectedCountry={cambiarPaisConAviso}');
    const perfil = leer('components', 'ProfileModal.tsx');
    expect(perfil).toContain("{selectedLanguage === 'ES' ? 'País' : 'Country'}");
    expect(perfil.match(/selector-claro/g)?.length).toBeGreaterThanOrEqual(2);
    expect(leer('index.css')).toMatch(/\.selector-claro option \{ color: #0f172a; background-color: #ffffff;/);
  });
});

describe('pendientes de QA', () => {
  it('el saludo de Prako se traduce aunque ya haya conversación', () => {
    const chat = leer('components', 'ChatPanel.tsx');
    expect(chat).toContain("chatMessages[0]?.id === 'chat-init-0' && chatMessages[0].text !== texto");
  });
  it('«Modo Local Activo» usa el idioma actual, no el del momento en que se creó el listener', () => {
    const hook = leer('hooks', 'useFirestore.ts');
    expect(hook).toContain('idiomaRef.current = selectedLanguage');
    expect(hook).toContain("es ? 'Modo Local Activo' : 'Local Mode Active'");
  });
  it('el aviso «Procesando» de importación sale en inglés en EN', () => {
    const app = leer('App.tsx');
    expect(app).not.toContain('triggerDynamicIsland("Procesando"');
    expect(app).toContain('"Procesando" : "Processing"');
  });
  it('las recomendaciones de IA se descartan al cambiar de idioma', () => {
    expect(leer('App.tsx')).toContain('idiomaRecomendacionesRef.current = selectedLanguage');
  });
  it('la moneda por defecto de una suscripción es la del país', () => {
    const subs = leer('components', 'SuscripcionesPanel.tsx');
    expect(subs).toContain("useState<'USD' | 'CLP' | 'COP'>(monedaPais)");
    expect(subs).not.toContain("setMoneda('USD')");
  });
  it('el monto del gasto tiene un ejemplo con puntos, no «0»', () => {
    const form = leer('components', 'TransactionForm.tsx');
    expect(form).not.toContain('placeholder="0"');
    expect(form).toContain("ejemploMonto(selectedCountry === 'CL' ? 8500 : 25000");
  });
  it('el formulario de recurrentes se pinta dentro del marco de la app', () => {
    const rec = leer('components', 'GastosRecurrentes.tsx');
    expect(rec).toContain('createPortal(nodo, marco)');
    expect(rec).toContain("document.getElementById('ios-app-container')");
  });
  it('el error de push tiene texto en ES y EN', () => {
    expect(TEXTOS.ES.notifPushError.length).toBeGreaterThan(10);
    expect(TEXTOS.EN.notifPushError.length).toBeGreaterThan(10);
    expect(leer('components', 'Presupuestos.tsx')).toContain("push === 'error'");
  });
});

describe('detalles medios baratos (UX 1 M4/M6)', () => {
  it('los ejemplos de sueño son aspiracionales, sin deudas', () => {
    expect(leer('components', 'DreamComplianceChart.tsx')).not.toContain('Ej: Deudas');
  });
  it('los chips de preguntas rápidas de Prako se ajustan en dos columnas', () => {
    expect(leer('components', 'ChatPanel.tsx')).toContain('grid grid-cols-2 gap-2 shrink-0');
  });
});
