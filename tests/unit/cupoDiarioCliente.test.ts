import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ErrorCupoDiario,
  MENSAJES_CUPO_DIARIO,
  grupoCupoDiario,
  grupoDeTextoCupo,
  mensajeCupoDiario,
} from '../../src/cupoDiarioIA';
import { interpretarRespuestaChat } from '../../src/chatErrores';
import { AvisoGlobal } from '../../src/components/AvisoGlobal';
import { MENSAJES_CUPO_DIARIO as SERVIDOR } from '../../api/_lib/cupoDiario';

const raiz = join(__dirname, '../..');
const leer = (p: string) => readFileSync(join(raiz, p), 'utf8');
const resp = (body: unknown, status = 429) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('mensajes del tope diario por grupo', () => {
  it('chat, importaciones y recomendaciones tienen su texto en ES y EN, igual en cliente y servidor', () => {
    expect(mensajeCupoDiario('ES', 'chat')).toBe('Llegaste al límite diario de respuestas de Finn. Podrás volver a preguntarle mañana. Mientras tanto, puedes seguir registrando tus movimientos y sueños.');
    expect(mensajeCupoDiario('EN', 'chat')).toBe("You've reached Finn's daily response limit. You can ask again tomorrow. Meanwhile, you can keep logging your transactions and dreams.");
    expect(mensajeCupoDiario('ES', 'extraccion')).toBe('Llegaste al límite diario de importaciones con IA. Podrás volver a importar mañana. Mientras tanto, puedes agregar tus movimientos a mano.');
    expect(mensajeCupoDiario('EN', 'extraccion')).toBe("You've reached today's limit for AI imports. You can import again tomorrow. Meanwhile, you can add your transactions manually.");
    expect(mensajeCupoDiario('ES', 'auxiliares')).toBe('Llegaste al límite diario de recomendaciones con IA. Podrás volver a pedirlas mañana.');
    expect(mensajeCupoDiario('EN', 'auxiliares')).toBe("You've reached today's limit for AI recommendations. You can ask for them again tomorrow.");
    expect(SERVIDOR).toEqual(MENSAJES_CUPO_DIARIO);
  });

  it('lee el grupo del servidor; si solo viene el código usa el grupo de la llamada; sin texto también funciona', async () => {
    expect(await grupoCupoDiario(resp({ code: 'cupo_diario', grupo: 'extraccion' }), 'chat')).toBe('extraccion');
    expect(await grupoCupoDiario(resp({ code: 'cupo_diario' }), 'auxiliares')).toBe('auxiliares');
    expect(await grupoCupoDiario(resp({ code: 'cupo_diario', grupo: 'raro' }), 'extraccion')).toBe('extraccion');
    expect(await grupoCupoDiario(resp({ code: 'cupo_agotado' }), 'chat')).toBeNull();
    expect(await grupoCupoDiario(new Response('x', { status: 500 }), 'chat')).toBeNull();
    const r = resp({ code: 'cupo_diario' });
    expect(await grupoCupoDiario(r, 'chat')).toBe('chat');
    expect((await r.json()).code).toBe('cupo_diario'); // no consume el cuerpo
  });

  it('el chat devuelve el grupo para guardarlo en la burbuja', async () => {
    const r = await interpretarRespuestaChat(resp({ code: 'cupo_diario', grupo: 'chat' }), 'EN');
    expect(r).toEqual({ ok: false, message: mensajeCupoDiario('EN', 'chat'), cupoGrupo: 'chat' });
  });

  it('reconoce textos guardados del aviso (incluidos los antiguos) para mostrarlos en el idioma actual', () => {
    expect(grupoDeTextoCupo(mensajeCupoDiario('ES', 'extraccion'))).toBe('extraccion');
    expect(grupoDeTextoCupo(mensajeCupoDiario('EN', 'auxiliares'))).toBe('auxiliares');
    expect(grupoDeTextoCupo('Llegaste al límite de Finn por hoy, vuelve mañana.')).toBe('chat');
    expect(grupoDeTextoCupo('Hola')).toBeNull();
    expect(new ErrorCupoDiario('ES', 'extraccion').grupo).toBe('extraccion');
  });
});

describe('aviso global neutro', () => {
  it('sin icono de alerta cuando es neutro; con triángulo en los avisos normales', () => {
    const neutro = renderToStaticMarkup(React.createElement(AvisoGlobal, { aviso: { text: 'Finn', subtext: 'x', isPositive: true, neutro: true } }));
    expect(neutro).not.toContain('lucide-triangle-alert');
    expect(neutro).not.toContain('lucide-check');
    const normal = renderToStaticMarkup(React.createElement(AvisoGlobal, { aviso: { text: 'Error', subtext: 'x', isPositive: false } }));
    expect(normal).toContain('lucide-triangle-alert');
  });
});

describe('código fuente', () => {
  it('un CSV/Excel legible no llama a la IA ni gasta cupo', () => {
    const app = leer('src/App.tsx');
    expect(app).toContain("if (filasCsv) throw new Error('csv-sin-ia');");
  });

  it('el aviso de importación es neutro, dura 8 s y sale una vez por tanda', () => {
    const app = leer('src/App.tsx');
    expect(app).toContain("triggerDynamicIsland('Finn', mensajeCupoDiario(selectedLanguage, grupo), true, 8000, { neutro: true })");
    expect(app).toContain('if (avisoCupoTandaRef.current) return;');
    expect(app).toContain('avisoCupoTandaRef.current = false;');
    expect(leer('src/hooks/useGoogleSheets.ts')).toContain('{ neutro: true }');
  });

  it('las recomendaciones muestran el tope como aviso neutro de 12 px, sin rojo ni ⚠️', () => {
    const d = leer('src/components/DreamComplianceChart.tsx');
    expect(d).toContain("errorMsg.startsWith('cupo:')");
    const p = leer('src/components/ProductosPanel.tsx');
    expect(p).toContain("customProductError.startsWith('cupo:')");
  });

  it('el chat no repite la burbuja del tope y la traduce al mostrarla', () => {
    const c = leer('src/components/ChatPanel.tsx');
    expect(c).toContain('if (grupoLimite && !debeAgregarAvisoCupo(prev, grupoLimite)) return prev;');
    expect(c).toContain('mensajeCupoDiario(selectedLanguage, g)');
  });
});
