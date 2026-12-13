import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { debeAgregarAvisoCupo, MENSAJES_CUPO_DIARIO } from '../../src/cupoDiarioIA';
import { categoriaPorPalabras } from '../../src/categoriasPalabras';

type M = { sender: string; text: string; cupoGrupo?: 'chat' | 'extraccion' | 'auxiliares'; timestamp: string };
const ahora = new Date('2026-12-13T20:00:00Z'); // 15:00 Bogotá
const ts = (iso: string) => iso;
const usuario = (text: string): M => ({ sender: 'user', text, timestamp: ts('2026-12-13T19:00:00Z') });
const finn = (text: string): M => ({ sender: 'model', text, timestamp: ts('2026-12-13T19:00:00Z') });
const limite = (g: 'chat' | 'extraccion' | 'auxiliares' = 'chat', when = '2026-12-13T19:05:00Z'): M =>
  ({ sender: 'model', text: MENSAJES_CUPO_DIARIO[g].ES, cupoGrupo: g, timestamp: ts(when) });

describe('burbuja del tope diario en el chat (flujo real)', () => {
  it('reproduce la secuencia real: el mensaje del usuario queda entre los avisos', () => {
    // Historial antes de llegar al tope
    const msgs: M[] = [finn('¡Hola!'), usuario('hola'), finn('respuesta')];
    // Llega al tope: se agrega el mensaje del usuario y luego el aviso
    msgs.push(usuario('¿cuánto gasté?'));
    expect(debeAgregarAvisoCupo(msgs, 'chat', ahora)).toBe(true);
    msgs.push(limite());
    // Dos mensajes más: cada uno inserta la burbuja del usuario antes de la respuesta
    for (const texto of ['otra pregunta', 'y otra más']) {
      msgs.push(usuario(texto));
      expect(msgs[msgs.length - 1].sender).toBe('user'); // la última burbuja NO es el aviso
      if (debeAgregarAvisoCupo(msgs, 'chat', ahora)) msgs.push(limite());
    }
    const avisos = msgs.filter(m => m.sender === 'model' && m.cupoGrupo === 'chat');
    expect(avisos).toHaveLength(1);
    expect(msgs.filter(m => m.sender === 'user')).toHaveLength(4); // los mensajes del usuario sí se muestran
  });

  it('reconoce avisos guardados sin cupoGrupo (por el texto) y avisos en inglés', () => {
    const msgs: M[] = [
      { sender: 'model', text: MENSAJES_CUPO_DIARIO.chat.EN, timestamp: ts('2026-12-13T19:05:00Z') },
      usuario('again'),
    ];
    expect(debeAgregarAvisoCupo(msgs, 'chat', ahora)).toBe(false);
  });

  it('un aviso de ayer no impide mostrar el de hoy', () => {
    const msgs: M[] = [limite('chat', '2026-12-12T19:05:00Z'), usuario('hola')];
    expect(debeAgregarAvisoCupo(msgs, 'chat', ahora)).toBe(true);
  });

  it('un aviso de otro grupo no cuenta', () => {
    const msgs: M[] = [limite('extraccion'), usuario('hola')];
    expect(debeAgregarAvisoCupo(msgs, 'chat', ahora)).toBe(true);
  });

  it('ChatPanel usa la revisión de todo el historial, no solo la última burbuja', () => {
    const c = readFileSync(join(__dirname, '../../src/components/ChatPanel.tsx'), 'utf8');
    expect(c).toContain('if (grupoLimite && !debeAgregarAvisoCupo(prev, grupoLimite)) return prev;');
  });
});

describe('categorías locales para CSV leído en el dispositivo', () => {
  const casos: Array<[string, string]> = [
    ['Mercado Éxito CSV1', 'Alimentación'], ['Mercado', 'Alimentación'], ['Jumbo', 'Alimentación'], ['Lider', 'Alimentación'],
    ['D1', 'Alimentación'], ['Ara', 'Alimentación'], ['Restaurante El Corral', 'Alimentación'], ['Rappi', 'Alimentación'],
    ['Uber CSV1', 'Transporte'], ['Didi', 'Transporte'], ['Cabify', 'Transporte'], ['Taxi', 'Transporte'], ['Terpel gasolina', 'Transporte'], ['Copec', 'Transporte'],
    ['Netflix', 'Cuidado Personal y Entretenimiento'], ['Spotify', 'Cuidado Personal y Entretenimiento'],
    ['Arriendo apartamento', 'Vivienda'], ['Enel energía', 'Servicios'], ['Aguas Andinas', 'Servicios'],
    ['Farmacia Cruz Verde', 'Salud'], ['Salcobrand', 'Salud'],
    ['Salario CSV1', 'Otros'],
  ];
  it.each(casos)('%s → %s', (desc, cat) => {
    expect(categoriaPorPalabras(desc)).toBe(cat);
  });
  it('respeta palabras completas', () => {
    expect(categoriaPorPalabras('Paradero')).toBe('Otros');
  });
});

describe('textos', () => {
  const app = readFileSync(join(__dirname, '../../src/App.tsx'), 'utf8');
  it('el aviso de CSV/Excel dice que se lee el archivo, sin IA', () => {
    expect(app).toContain('Leyendo archivo: ');
    expect(app).toContain('Reading file: ');
  });
  it('la interfaz en español dice IA, no AI', () => {
    expect(app).toContain('recomendaciones_ai: "Recomendaciones IA"');
    expect(app).not.toContain('recomendaciones_ai: "Recomendaciones AI"');
    const p = readFileSync(join(__dirname, '../../src/components/ProductosPanel.tsx'), 'utf8');
    expect(p).not.toContain('<strong>AI Insights:</strong>');
    expect(p).toContain("'Ideas de IA:'");
  });
});
