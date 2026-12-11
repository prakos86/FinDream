import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const leer = (...p: string[]) => readFileSync(join(__dirname, '../../src', ...p), 'utf8');

describe('revisión UX de los PRs #25–#28 (ronda 1)', () => {
  const app = leer('App.tsx');
  it('el banner de modo local está entero en inglés', () => {
    expect(app).toContain('FinDream is saving data locally on this device.');
    expect(app).toContain("Can't sign in? Open the help guide");
  });
  it('el formulario del sueño ya no recomienda «Deudas»', () => {
    const dc = leer('components', 'DreamComplianceChart.tsx');
    expect(dc).not.toMatch(/Deudas" es muy recomendado|Pagar mis Deudas|"Debts" is a great/);
    expect(dc).toContain('Por ejemplo: Viaje a Cartagena, mi primer carro o una maestría.');
    expect(dc).toContain("For example: a trip to Cartagena, my first car, or a master's degree.");
  });
  it('los chips de Prako son cortos y se ajustan en dos líneas', () => {
    expect(app).toContain('chat_suggest_2: "Reach my dream sooner"');
    expect(app).toContain('chat_suggest_1: "Review my finances"');
    expect(leer('components', 'ChatPanel.tsx')).toContain('whitespace-normal break-words');
  });
  it('«sueño» en vez de «meta» en Mi Ruta y en el saludo de Prako', () => {
    // Mi Ruta y Asesor salieron de App.tsx a RutaFinanciera e InsightsPanel (#35–#40)
    const ruta = leer('components', 'RutaFinanciera.tsx');
    expect(ruta).toContain('Define sueños concretos');
    expect(app).toContain('Puedo analizar tus gastos, tus ingresos y tus sueños.');
    expect(app).not.toContain('tu meta de ahorro');
    expect(app).not.toContain('Prako IA');
    expect(leer('components', 'InsightsPanel.tsx')).not.toContain('Prako IA');
    expect(ruta).toContain("'✦ Prako dice' : '✦ Prako says'");
  });
});
