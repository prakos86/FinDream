import { describe, it, expect } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { TERMINOS_VERSION, PRIVACIDAD_VERSION } from '../../src/legal/versiones';
import { textoTerminos } from '../../src/legal/terminos';
import { textoPrivacidad } from '../../src/legal/privacidad';
import { TEXTOS_LEGALES_UI } from '../../src/legal/uiTextos';
import { consentimientoLegalVigente, iaFinnPermitida } from '../../src/legal/consentimiento';
import { esRutaLegal, documentoDeRuta, rutaTerminos, rutaPrivacidad } from '../../src/legal/rutas';
import { markdownLegalAHtml } from '../../src/legal/markdownLegal';
import { CasillaLegal } from '../../src/components/CasillaLegal';
import { PantallaAceptacionLegal } from '../../src/components/PantallaAceptacionLegal';
import { PaginaLegal } from '../../src/components/PaginaLegal';
import { bloqueoLegalActivo } from '../../src/legal/bloqueoLegal';
import { idiomaDeRutaLegal } from '../../src/legal/rutas';

const raiz = join(__dirname, '..', '..');

describe('textos legales v1.0', () => {
  it('las versiones vigentes son v1.0', () => {
    expect(TERMINOS_VERSION).toBe('v1.0');
    expect(PRIVACIDAD_VERSION).toBe('v1.0');
  });

  it('términos ES/EN incluyen titular, 18 años, Finn asistente y cesión', () => {
    for (const idioma of ['ES', 'EN'] as const) {
      const t = textoTerminos(idioma);
      expect(t).toContain('Prakash Dowlani');
      expect(t).toContain('privacidad@findream.app');
      expect(t).toContain('v1.0');
      expect(t).toMatch(idioma === 'ES' ? /18 años/ : /18 or older/);
      expect(t).toMatch(idioma === 'ES' ? /asistente con inteligencia artificial/ : /artificial intelligence assistant/);
      expect(t).toMatch(idioma === 'ES' ? /Cesión o cambio de titularidad/ : /Assignment or change of ownership/);
    }
  });

  it('privacidad ES/EN incluye Gemini de pago, correo, plazos y derechos', () => {
    expect(textoPrivacidad('ES')).toContain('entorno de pago');
    expect(textoPrivacidad('EN')).toContain('paid environment');
    expect(textoPrivacidad('ES')).toContain('últimos 4 dígitos');
    expect(textoPrivacidad('EN')).toContain('last 4 digits');
    expect(textoPrivacidad('ES')).toContain('diez (10) días hábiles');
    expect(textoPrivacidad('EN')).toContain('ten (10) business days');
    expect(textoPrivacidad('ES')).toContain('Ley 21.719');
  });

  it('los textos de interfaz coinciden con la especificación', () => {
    expect(TEXTOS_LEGALES_UI.ES.faltaCasilla).toBe('Para crear tu cuenta, acepta los Términos y Condiciones y la Política de Privacidad.');
    expect(TEXTOS_LEGALES_UI.EN.faltaCasilla).toBe('To create your account, please accept the Terms and Conditions and the Privacy Policy.');
    expect(TEXTOS_LEGALES_UI.ES.iaLinea).toBe('Finn es un asistente con IA y puede cometer errores. No es asesoría financiera. Revisa la información importante.');
    expect(TEXTOS_LEGALES_UI.EN.iaContinuar).toBe('Got it, continue');
    expect(TEXTOS_LEGALES_UI.ES.antesTitulo).toBe('Antes de continuar');
  });
});

describe('rutas y consentimiento', () => {
  it('reconoce las cuatro rutas públicas', () => {
    expect(esRutaLegal('/terminos')).toBe(true);
    expect(esRutaLegal('/privacidad')).toBe(true);
    expect(esRutaLegal('/terms')).toBe(true);
    expect(esRutaLegal('/privacy')).toBe(true);
    expect(esRutaLegal('/')).toBe(false);
    expect(documentoDeRuta('/privacy')).toBe('privacidad');
    expect(rutaTerminos('EN')).toBe('/terms');
    expect(rutaPrivacidad('ES')).toBe('/privacidad');
    expect(idiomaDeRutaLegal('/terms')).toBe('EN');
    expect(idiomaDeRutaLegal('/privacy')).toBe('EN');
    expect(idiomaDeRutaLegal('/terminos')).toBe('ES');
    expect(idiomaDeRutaLegal('/privacidad')).toBe('ES');
  });

  it('solo acepta legalConsent vigente con mayoría de edad', () => {
    expect(consentimientoLegalVigente(null)).toBe(false);
    expect(consentimientoLegalVigente({ termsVersion: 'v1.0', privacyVersion: 'v1.0', declaredAdult: true, method: 'registro_email' })).toBe(true);
    expect(consentimientoLegalVigente({ termsVersion: 'v0.9', privacyVersion: 'v1.0', declaredAdult: true, method: 'registro_email' })).toBe(false);
    expect(iaFinnPermitida({ iaFinn: { granted: true, version: 'v1.0' } })).toBe(true);
    expect(iaFinnPermitida({ iaFinn: { granted: false, version: 'v1.0' } })).toBe(false);
  });

  it('el markdown legal escapa HTML y arma tablas', () => {
    const html = markdownLegalAHtml('# Hola\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n- **x**');
    expect(html).toContain('<h1>Hola</h1>');
    expect(html).toContain('<table>');
    expect(html).toContain('<strong>x</strong>');
    expect(markdownLegalAHtml('<script>alert(1)</script>')).not.toContain('<script>');
  });
});

describe('UI legal', () => {
  it('la casilla nunca viene marcada y enlaza términos y privacidad', () => {
    const html = renderToStaticMarkup(React.createElement(CasillaLegal, { idioma: 'ES', marcada: false, onChange: () => {} }));
    expect(html).toContain('data-testid="casilla-legal"');
    expect(html).not.toMatch(/checked/);
    expect(html).toContain('href="/terminos"');
    expect(html).toContain('href="/privacidad"');
    expect(html).toContain('18 años o más');
  });

  it('la pantalla de usuarios existentes muestra aceptar y eliminar cuenta', () => {
    const html = renderToStaticMarkup(React.createElement(PantallaAceptacionLegal, {
      idioma: 'EN', onAceptar: () => {}, onEliminarCuenta: () => {}, onCerrarSesion: () => {},
    }));
    expect(html).toContain('Before you continue');
    expect(html).toContain('Accept and continue');
    expect(html).toContain('Delete my account');
    expect(html).toContain('Sign out');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="aceptacion-legal-titulo"');
    expect(html).toContain('min-h-[44px]');
  });

  it('Antes de continuar usa el mensaje de seguimiento, no el de registro', () => {
    expect(TEXTOS_LEGALES_UI.ES.faltaCasillaContinuar).toBe('Para seguir, marca la casilla y acepta los Términos y Condiciones y la Política de Privacidad.');
    expect(TEXTOS_LEGALES_UI.EN.faltaCasillaContinuar).toBe('To continue, check the box and accept the Terms and Conditions and the Privacy Policy.');
    const src = readFileSync(join(raiz, 'src/components/PantallaAceptacionLegal.tsx'), 'utf8');
    expect(src).toContain('faltaCasillaContinuar');
    expect(src).not.toContain('t.faltaCasilla)');
  });

  it('cerrar Mi Cuenta sin aceptar mantiene el bloqueo legal', () => {
    expect(bloqueoLegalActivo({ pideAceptacion: true, aceptado: false })).toBe(true);
    expect(bloqueoLegalActivo({ pideAceptacion: true, aceptado: true })).toBe(false);
    const app = readFileSync(join(raiz, 'src/App.tsx'), 'utf8');
    expect(app).toContain('onEliminarCuenta={() => { setIsCuentaOpen(true); }}');
    expect(app).not.toContain('setPideAceptacionLegal(false); setIsCuentaOpen(true)');
    expect(app).toContain('onCerrarSesion');
    expect(app).toContain('leerIdiomaGuardado');
    expect(app).toContain('bloqueoLegalActivo');
    expect(app).toContain('cuentaAbierta={isCuentaOpen}');
    const pantalla = readFileSync(join(raiz, 'src/components/PantallaAceptacionLegal.tsx'), 'utf8');
    expect(pantalla).toContain('inert={cuentaAbierta');
    expect(pantalla).toContain('aria-hidden={cuentaAbierta');
    expect(pantalla).toContain('aceptacion-eliminar-cuenta');
    const bandeja = readFileSync(join(raiz, 'src/components/CargaCorreo.tsx'), 'utf8');
    expect(bandeja).toContain('z-[195]');
    expect(bandeja).not.toContain('z-[120]');
  });

  it('la página legal renderiza el texto y el enlace de volver', () => {
    const html = renderToStaticMarkup(React.createElement(PaginaLegal));
    expect(html).toContain('data-testid="pagina-legal"');
    expect(html).toContain('Volver a FinDream');
    expect(html).toContain('Términos y Condiciones de uso de FinDream');
  });

  it('vercel.json reescribe las rutas legales a index.html', () => {
    const conf = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8'));
    const fuentes = (conf.rewrites || []).map((r: any) => r.source);
    for (const r of ['/terminos', '/privacidad', '/terms', '/privacy']) expect(fuentes).toContain(r);
  });

  it('el registro incluye la casilla y Finn ya no se presenta como asesor', () => {
    const splash = readFileSync(join(raiz, 'src/components/SplashIntro.tsx'), 'utf8');
    expect(splash).toContain('CasillaLegal');
    expect(splash).toContain('faltaCasilla');
    const chat = readFileSync(join(raiz, 'src/components/ChatPanel.tsx'), 'utf8');
    expect(chat).toContain('Tu asistente de FinDream');
    expect(chat).not.toContain('Tu asesor de FinDream');
    expect(chat).toContain('finn-aviso-ia');
    const app = readFileSync(join(raiz, 'src/App.tsx'), 'utf8');
    expect(app).toContain('¿Cómo voy este mes?');
    expect(app).not.toContain('Bancos de mi país');
  });
});
