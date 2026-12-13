import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { conCantidad, textoLimpiarMovimientos } from '../../src/textos';
import { posicionTrasDigitos, formatearMilesEntrada } from '../../src/montoEntero';
import { conCancelacionRapida, esCancelacionPopup, PopupCanceladoError, mensajeErrorGoogle } from '../../src/popupCancelacion';
import { opcionFormaPago } from '../../src/textos';
import { hoyLocal } from '../../src/fechas';
import { fechaLocalISO } from '../../src/recurrentes';
import { MarkdownSeguro } from '../../src/components/MarkdownSeguro';
import { guardarPreferencia, leerPreferencia } from '../../src/notificacionesPresupuesto';

const src = (...p: string[]) => readFileSync(resolve(__dirname, '../../src', ...p), 'utf8');

describe('plurales (QA #18 «los 1 movimientos»)', () => {
  it('singular y plural', () => {
    expect(conCantidad(1, 'movimiento', 'movimientos')).toBe('1 movimiento');
    expect(conCantidad(3, 'movimiento', 'movimientos')).toBe('3 movimientos');
  });
  it('confirmación de limpiar con 1 movimiento', () => {
    expect(textoLimpiarMovimientos(1, 'Chile', 'ES')).toContain('el único movimiento de Chile');
    expect(textoLimpiarMovimientos(1, 'Chile', 'ES')).not.toContain('los 1');
    expect(textoLimpiarMovimientos(4, 'Colombia', 'ES')).toContain('los 4 movimientos');
    expect(textoLimpiarMovimientos(1, 'Chile', 'EN')).toContain('The only transaction');
  });
});

describe('miles al escribir sin mover el cursor (QA #21)', () => {
  it('ubica el cursor tras el mismo dígito después de reformatear', () => {
    const t = formatearMilesEntrada(1500000); // 1.500.000
    expect(t).toBe('1.500.000');
    expect(posicionTrasDigitos(t, 1)).toBe(1);
    expect(posicionTrasDigitos(t, 2)).toBe(3);
    expect(posicionTrasDigitos(t, 7)).toBe(t.length);
    expect(posicionTrasDigitos(t, 0)).toBe(0);
  });
  it('CLP de 4 cifras con punto', () => {
    expect(formatearMilesEntrada(5000)).toBe('5.000');
  });
});

describe('cancelar la ventana de Google (QA A1 / Sheets)', () => {
  const ventanaFalsa = () => {
    const oyentes: Record<string, () => void> = {};
    return {
      addEventListener: (ev: string, fn: () => void) => { oyentes[ev] = fn; },
      removeEventListener: (ev: string) => { delete oyentes[ev]; },
      disparar: (ev: string) => oyentes[ev]?.(),
      tiene: (ev: string) => !!oyentes[ev],
    };
  };
  it('si vuelve el foco y el popup no responde, se cancela rápido', async () => {
    vi.useFakeTimers();
    const v = ventanaFalsa();
    const p = conCancelacionRapida(new Promise<string>(() => {}), { esperaMs: 3000, ventana: v as any });
    v.disparar('focus');
    vi.advanceTimersByTime(3000);
    await expect(p).rejects.toBeInstanceOf(PopupCanceladoError);
    expect(v.tiene('focus')).toBe(false);
    vi.useRealTimers();
  });
  it('si el popup responde a tiempo, devuelve el resultado', async () => {
    vi.useFakeTimers();
    const v = ventanaFalsa();
    let resolver!: (s: string) => void;
    const p = conCancelacionRapida(new Promise<string>(r => { resolver = r; }), { esperaMs: 3000, ventana: v as any });
    v.disparar('focus');
    resolver('token');
    await expect(p).resolves.toBe('token');
    vi.useRealTimers();
  });
  it('reconoce los códigos de cancelación de Firebase', () => {
    expect(esCancelacionPopup({ code: 'auth/popup-closed-by-user' })).toBe(true);
    expect(esCancelacionPopup({ code: 'auth/network-request-failed' })).toBe(false);
  });
  it('Sheets muestra «Cancelado» en vez del error genérico', () => {
    const hook = src('hooks', 'useGoogleSheets.ts');
    expect(hook).toContain('mensajeErrorGoogle(e');
    expect(hook).toContain('conCancelacionRapida(getGoogleAccessToken(');
  });
});

describe('markdown sin «)» suelto (QA #19)', () => {
  it('un enlace javascript:alert(1) no deja paréntesis ni crea enlace', () => {
    const html = renderToStaticMarkup(h(MarkdownSeguro, { texto: 'negrita [enlace](javascript:alert(1)) fin' }));
    expect(html).toContain('negrita enlace fin');
    expect(html).not.toContain('href');
    expect(html).not.toContain(')');
  });
  it('los enlaces https siguen funcionando', () => {
    const html = renderToStaticMarkup(h(MarkdownSeguro, { texto: '[FinDream](https://fin-dream.vercel.app)' }));
    expect(html).toContain('href="https://fin-dream.vercel.app"');
  });
});

describe('desactivar notificaciones (QA B13)', () => {
  it('la preferencia se borra al desactivar', () => {
    const m = new Map<string, string>();
    const almacen = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
    guardarPreferencia(almacen, 'u1', true);
    expect(leerPreferencia(almacen, 'u1')).toBe(true);
    guardarPreferencia(almacen, 'u1', false);
    expect(leerPreferencia(almacen, 'u1')).toBe(false);
  });
  it('el hook da de baja el push y apaga la preferencia', () => {
    const hook = src('hooks', 'useNotificacionesPresupuesto.ts');
    const desactivar = hook.slice(hook.indexOf('const desactivar'), hook.indexOf('const probar'));
    expect(desactivar).toContain('darDeBajaPush');
    expect(desactivar).toContain('guardarPreferencia(almacenLocal(), uid, false)');
    expect(desactivar).toContain('setPreferencia(false)');
  });
});

describe('detalles de la ronda 1 (código fuente)', () => {
  const app = src('App.tsx');
  const splash = src('components', 'SplashIntro.tsx');
  it('sin texto del PIN heredado', () => {
    expect(splash).not.toContain('Si antes usabas un PIN');
  });
  it('el registro no deja «Invitado» por la carrera con onAuthStateChanged', () => {
    expect(splash).toContain('if (authFormEnCursoRef.current) return;');
  });
  it('aviso de cuenta eliminada visible sobre el splash', () => {
    expect(app).toContain('avisoInicial={avisoPostBorrado}');
    expect(splash).toContain('avisoInicial && avisoVisible');
  });
  it('el popup de Google ya no culpa a Apple ni a bloqueadores', () => {
    expect(splash).not.toContain('Esto ocurre en dispositivos Apple');
  });
  it('efectivo no lleva icono de tarjeta', () => {
    expect(src('components', 'ResumenPanel.tsx')).toContain("/^efectivo/i.test(t.formaPago) ? '💵' : '💳'");
  });
  it('los borrados confirmados usan icono de éxito', () => {
    expect(app).toContain('"Activo eliminado" : "Asset removed", true)');
  });
  it('el gasto no trae «Otros» preseleccionado', () => {
    expect(src('components', 'TransactionForm.tsx')).toContain("useState(initialTransaction?.categoria || '')");
  });
  it('Finn se puede borrar', () => {
    expect(src('components', 'ChatPanel.tsx')).toContain('id="btn-borrar-chat"');
  });
});

describe('ronda 2 de QA sobre #23', () => {
  const app = src('App.tsx');
  it('mensajes específicos de Google en lugar del error genérico', () => {
    expect(mensajeErrorGoogle({ code: 'auth/unauthorized-domain' }, 'ES', 300)?.titulo).toBe('Dominio no autorizado');
    expect(mensajeErrorGoogle({ code: 'auth/popup-blocked' }, 'EN', 300)?.titulo).toBe('Pop-up blocked');
    expect(mensajeErrorGoogle({ code: 'auth/popup-closed-by-user' }, 'ES', 600)?.titulo).toBe('La ventana de Google se cerró');
    expect(mensajeErrorGoogle({ code: 'auth/popup-closed-by-user' }, 'ES', 4000)?.titulo).toBe('Cancelado');
    expect(mensajeErrorGoogle(new Error('otra cosa'), 'ES', 100)).toBeNull();
  });
  it('el toast de gasto registrado usa check y minúscula', () => {
    const f = src('components', 'TransactionForm.tsx');
    expect(f).toContain('"¡Gasto registrado!"');
    expect(f).not.toContain('Gasto Registrado');
    expect(f).toContain('true // éxito');
  });
  it('el efectivo lleva 💵 en la lista de formas de pago', () => {
    expect(opcionFormaPago('Efectivo')).toBe('💵 Efectivo');
    expect(opcionFormaPago('Tarjeta de Débito')).toBe('Tarjeta de Débito');
  });
  it('la fecha por defecto del movimiento es la local', () => {
    expect(hoyLocal()).toBe(fechaLocalISO(new Date()));
    expect(src('components', 'TransactionForm.tsx')).not.toContain('toISOString().substring(0, 10)');
    expect(app).not.toContain('toISOString().substring(0, 10)');
  });
  it('un sueño nuevo ya no dice «No útil»', () => {
    expect(src('components', 'DreamSavingsInsights.tsx')).not.toContain('No útil');
  });
  it('Plan: y Avance: se leen sobre la tarjeta oscura', () => {
    const d = src('components', 'DreamComplianceChart.tsx');
    expect(d).toContain('isSelected ? "text-indigo-100" : "text-slate-700"}>{esp ? \'Plan:\'');
    expect(d).toContain('${isSelected ? "text-indigo-100" : "text-slate-700"}`}>');
    expect(d).not.toContain('text-slate-450');
  });
  it('barra inferior: 4 pestañas con nombre accesible (UX 1 A5 reemplaza las etiquetas compactas)', () => {
    expect(app).toContain('aria-label={etiqueta}');
    expect(app).toContain('grid grid-cols-5');
  });
  it('VALOR del activo con separador de miles y placeholders con puntos', () => {
    expect(src('components', 'PortafolioPanel.tsx')).toContain('<InputMiles valor={Number(nuevoPortafolio.valor) || 0}');
    expect(app).not.toContain('placeholder="Ej: 10000000"');
  });
  it('plurales de Mi Ruta', () => {
    // tras unir con #22 los plurales usan los sueños del país activo
    // revisión UX de PRs: «sueño» en vez de «meta»
    // la pestaña Mi Ruta salió de App.tsx a RutaFinanciera.tsx
    const ruta = src('components', 'RutaFinanciera.tsx');
    expect(ruta).toMatch(/'sueño creado' : 'sueños creados'/);
    expect(ruta).toMatch(/'sueño cumplido' : 'sueños cumplidos'/);
  });
});
