import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/firebase', () => ({ auth: { currentUser: null }, db: {} }));
vi.mock('../../src/userDoc', () => ({ loadOrCreateUserProfile: async () => null }));
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { TEXTOS_PORTADA } from '../../src/portadaTextos';
import { SplashIntro } from '../../src/components/SplashIntro';

// Revisión UX 1, A1 y A2: la portada explica la app y el registro no habla de «suscribirse».
const raiz = join(__dirname, '..', '..');
const leer = (...r: string[]) => readFileSync(join(raiz, ...r), 'utf8');

describe('portada (UX 1 A1/A2)', () => {
  it('ES y EN tienen las mismas claves y 3 beneficios', () => {
    expect(Object.keys(TEXTOS_PORTADA.EN).sort()).toEqual(Object.keys(TEXTOS_PORTADA.ES).sort());
    expect(TEXTOS_PORTADA.ES.beneficios).toHaveLength(3);
    expect(TEXTOS_PORTADA.EN.beneficios).toHaveLength(3);
  });

  it('la propuesta de valor menciona gastos, sueños y el asistente con IA', () => {
    const es = JSON.stringify(TEXTOS_PORTADA.ES).toLowerCase();
    expect(es).toMatch(/gastos/);
    expect(es).toMatch(/sueños/);
    expect(es).toMatch(/ia/);
    expect(TEXTOS_PORTADA.ES.crearCuenta).toBe('Crear cuenta gratis');
    expect(TEXTOS_PORTADA.ES.yaTengoCuenta).toBe('Ya tengo cuenta');
  });

  for (const idioma of ['ES', 'EN'] as const) {
    it(`renderiza titular, beneficios y los dos botones en ${idioma}`, () => {
      const html = renderToStaticMarkup(React.createElement(SplashIntro, {
        onComplete: () => {}, isMuted: true, onToggleMute: () => {}, selectedLanguage: idioma,
      }));
      const tx = TEXTOS_PORTADA[idioma];
      expect(html).toContain(tx.titular);
      for (const b of tx.beneficios) expect(html).toContain(b.titulo);
      expect(html).toContain(tx.crearCuenta);
      expect(html).toContain(tx.yaTengoCuenta);
      expect(html).toContain(tx.sello);
      expect(html).not.toMatch(/suscribirse|subscribe/i);
    });
  }

  it('el registro no usa «Suscribirse» ni «Unirse con Google»', () => {
    const src = leer('src', 'components', 'SplashIntro.tsx');
    expect(src).not.toMatch(/'Suscribirse|Confirmar Suscripci|Unirse con Google|Join with Google/);
  });

  it('el logo usa $ y no €', () => {
    const logo = leer('src', 'components', 'FinDreamLogo.tsx');
    expect(logo).not.toMatch(/>\s*€\s*</);
    expect(logo).not.toContain('\n          €\n');
  });
  it('en inglés el lema bajo el logo también está en inglés (revisión UX de PRs)', () => {
    const html = renderToStaticMarkup(React.createElement(SplashIntro, { onComplete: () => {}, isMuted: true, onToggleMute: () => {}, selectedLanguage: 'EN' }));
    expect(html).toContain('MONEY FOR YOUR DREAMS');
    expect(html).not.toContain('FINANZAS PARA TUS SUEÑOS');
  });
});

describe('ronda UX 1 sobre #25', () => {
  const src = readFileSync(join(__dirname, '../../src/components/SplashIntro.tsx'), 'utf8');
  it('el login con correo tiene ojo para mostrar la contraseña', () => {
    expect(src).toContain("type={verContrasenaLogin ? 'text' : 'password'}");
    expect(src).toContain('aria-pressed={verContrasenaLogin}');
  });
  it('el login con correo está traducido', () => {
    for (const en of ["'Choose how you want to sign in:'", "'Forgot your password?'", "L('Volver', 'Back')", "L('Entrar', 'Sign in')", "L('o bien', 'or')"]) expect(src).toContain(en);
    expect(src).not.toMatch(/\n\s+¿Olvidaste tu contraseña\?\n/);
  });
  it('la portada tiene selector ES/EN', () => {
    const html = renderToStaticMarkup(React.createElement(SplashIntro, { onComplete: () => {}, isMuted: true, onToggleMute: () => {}, selectedLanguage: 'EN', onCambiarIdioma: () => {} }));
    expect(html).toContain('aria-label="Language"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>EN</);
  });
  it('el botón «Crear cuenta gratis» no depende de una animación y el registro limpia el formulario', () => {
    expect(src).not.toContain('<motion.button');
    expect(src).toContain("setRegName(''); setRegEmail(''); setRegPhone('');");
  });
});
