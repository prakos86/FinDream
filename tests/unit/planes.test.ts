import { describe, it, expect } from 'vitest';
import {
  CAMPOS_PLAN,
  agregarMeses,
  aFecha,
  estadoDelPlan,
  formatearPrecio,
  normalizarCodigo,
  ofertasDePais,
  planValido,
  pruebaInicial,
  validarCanje,
  type PlanValido,
} from '../../src/planes';

const f = (iso: string) => new Date(iso);

describe('precios de lista', () => {
  it('Colombia: 11.900 / 29.900 / 99.900 COP con equivalente por mes y ahorro exactos', () => {
    const [m, t, a] = ofertasDePais('CO');
    expect([m.precio, t.precio, a.precio]).toEqual([11900, 29900, 99900]);
    expect(m.moneda).toBe('COP');
    expect([m.meses, t.meses, a.meses]).toEqual([1, 3, 12]);
    // por mes: 29.900 / 3 = 9.966,67 y 99.900 / 12 = 8.325
    expect([m.porMes, t.porMes, a.porMes]).toEqual([11900, 9967, 8325]);
    // ahorro: 3 × 11.900 = 35.700 y 12 × 11.900 = 142.800
    expect([t.ahorroMonto, a.ahorroMonto]).toEqual([5800, 42900]);
    expect([m.ahorroPct, t.ahorroPct, a.ahorroPct]).toEqual([0, 16, 30]);
  });

  it('Chile: 3.490 / 8.990 / 29.990 CLP con equivalente por mes y ahorro exactos', () => {
    const [m, t, a] = ofertasDePais('CL');
    expect([m.precio, t.precio, a.precio]).toEqual([3490, 8990, 29990]);
    expect(m.moneda).toBe('CLP');
    // por mes: 8.990 / 3 = 2.996,67 y 29.990 / 12 = 2.499,17
    expect([m.porMes, t.porMes, a.porMes]).toEqual([3490, 2997, 2499]);
    // ahorro: 3 × 3.490 = 10.470 y 12 × 3.490 = 41.880
    expect([t.ahorroMonto, a.ahorroMonto]).toEqual([1480, 11890]);
    expect([m.ahorroPct, t.ahorroPct, a.ahorroPct]).toEqual([0, 14, 28]);
  });

  it('formatea con punto de miles', () => {
    expect(formatearPrecio('COP', 99900)).toBe('COP 99.900');
    expect(formatearPrecio('CLP', 3490)).toBe('CLP 3.490');
  });
});

describe('fechas del plan', () => {
  it('suma meses de calendario y recorta al último día del mes', () => {
    expect(agregarMeses(f('2026-12-13T15:00:00Z'), 1).toISOString()).toBe('2027-01-13T15:00:00.000Z');
    expect(agregarMeses(f('2026-12-13T15:00:00Z'), 3).toISOString()).toBe('2027-03-13T15:00:00.000Z');
    expect(agregarMeses(f('2027-01-31T10:00:00Z'), 1).toISOString()).toBe('2027-02-28T10:00:00.000Z');
    expect(agregarMeses(f('2028-01-31T10:00:00Z'), 1).toISOString()).toBe('2028-02-29T10:00:00.000Z');
    expect(agregarMeses(f('2026-11-30T10:00:00Z'), 3).toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });

  it('aFecha entiende Timestamp, segundos, ISO y rechaza basura', () => {
    expect(aFecha({ toDate: () => f('2027-01-01T00:00:00Z') })?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(aFecha({ seconds: 1798761600 })?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(aFecha('2027-01-01T00:00:00Z')?.getTime()).toBe(1798761600000);
    expect(aFecha('nada')).toBeNull();
    expect(aFecha(null)).toBeNull();
    expect(aFecha({})).toBeNull();
  });
});

describe('estado del plan', () => {
  const ahora = f('2026-12-13T12:00:00Z');

  it('sin campos o mal formados: no hay plan y nunca se bloquea', () => {
    for (const c of [undefined, null, {}, { plan: 'otro', planHasta: '2027-01-01' }, { plan: 'prueba' }, { plan: 'prueba', planHasta: 'x' }]) {
      const e = estadoDelPlan(c as any, ahora, true);
      expect(e.conPlan).toBe(false);
      expect(e.bloqueaEscritura).toBe(false);
    }
  });

  it('los días que quedan son días de calendario en Bogotá y no dependen de la hora (QA PR #52: 32 → 31)', () => {
    const fin = '2027-01-14T02:00:00Z'; // 13 ene 2027, 21:00 en Bogotá
    // justo tras registrarse (13 dic, 20:30 Bogotá) y horas después, el mismo día
    expect(estadoDelPlan({ plan: 'prueba', planHasta: fin }, f('2026-12-14T01:30:00Z')).diasRestantes).toBe(31);
    expect(estadoDelPlan({ plan: 'prueba', planHasta: fin }, f('2026-12-13T13:00:00Z')).diasRestantes).toBe(31);
    // al día siguiente (Bogotá) baja a 30
    expect(estadoDelPlan({ plan: 'prueba', planHasta: fin }, f('2026-12-14T05:00:00Z')).diasRestantes).toBe(30);
    // el cambio de día es a medianoche de Bogotá (05:00 UTC), no a medianoche UTC
    expect(estadoDelPlan({ plan: 'prueba', planHasta: fin }, f('2026-12-14T04:59:00Z')).diasRestantes).toBe(31);
    // el mismo día del fin, antes de la hora de fin: 1 día
    expect(estadoDelPlan({ plan: 'prueba', planHasta: fin }, f('2027-01-13T15:00:00Z')).diasRestantes).toBe(1);
    // fin pasada la medianoche UTC pero el mismo día en Bogotá: cuenta el día de Bogotá
    expect(estadoDelPlan({ plan: 'prueba', planHasta: '2027-01-13T03:00:00Z' }, f('2026-12-13T15:00:00Z')).diasRestantes).toBe(30);
  });

  it('cuenta los días que quedan y avisa en la última semana', () => {
    const e = estadoDelPlan({ plan: 'prueba', planHasta: '2027-01-13T12:00:00Z' }, ahora);
    expect(e.diasRestantes).toBe(31);
    expect(e.porVencer).toBe(false);
    const casi = estadoDelPlan({ plan: 'prueba', planHasta: '2026-12-20T11:00:00Z' }, ahora);
    expect(casi.diasRestantes).toBe(7);
    expect(casi.porVencer).toBe(true);
    const ultimo = estadoDelPlan({ plan: 'familia', planHasta: '2026-12-13T12:00:01Z' }, ahora);
    expect(ultimo.diasRestantes).toBe(1);
  });

  it('vencido: 0 días; solo bloquea escritura con el interruptor encendido', () => {
    const c = { plan: 'prueba', planHasta: '2026-12-13T11:59:59Z' };
    const apagado = estadoDelPlan(c, ahora, false);
    expect(apagado.vencido).toBe(true);
    expect(apagado.diasRestantes).toBe(0);
    expect(apagado.bloqueaEscritura).toBe(false);
    expect(estadoDelPlan(c, ahora, true).bloqueaEscritura).toBe(true);
    // el plan vigente nunca bloquea, aunque el interruptor esté encendido
    expect(estadoDelPlan({ plan: 'anual', planHasta: '2027-12-13T12:00:00Z' }, ahora, true).bloqueaEscritura).toBe(false);
  });

  it('planValido normaliza el código canjeado', () => {
    expect(planValido({ plan: 'familia', planHasta: '2027-03-13T00:00:00Z', codigoCanjeado: ' FAMILIA3 ' })?.codigoCanjeado).toBe('FAMILIA3');
    expect(planValido({ plan: 'familia', planHasta: '2027-03-13T00:00:00Z', codigoCanjeado: '' })?.codigoCanjeado).toBeNull();
  });

  it('los campos protegidos son exactamente plan, planHasta y codigoCanjeado', () => {
    expect([...CAMPOS_PLAN]).toEqual(['plan', 'planHasta', 'codigoCanjeado']);
  });
});

describe('mes de prueba', () => {
  const ahora = f('2026-12-13T12:00:00Z');

  it('cuenta nueva: un mes desde su creación', () => {
    const r = pruebaInicial(f('2026-12-13T09:30:00Z'), ahora);
    expect(r.plan).toBe('prueba');
    expect(r.planHasta.toISOString()).toBe('2027-01-13T09:30:00.000Z');
  });

  it('cuenta existente (documento creado hace más de 24 h): un mes desde ahora', () => {
    expect(pruebaInicial(f('2026-05-26T14:00:00Z'), ahora).planHasta.toISOString()).toBe('2027-01-13T12:00:00.000Z');
  });

  it('sin fecha de creación o con una fecha en el futuro: desde ahora', () => {
    expect(pruebaInicial(null, ahora).planHasta.toISOString()).toBe('2027-01-13T12:00:00.000Z');
    expect(pruebaInicial(f('2027-06-01T00:00:00Z'), ahora).planHasta.toISOString()).toBe('2027-01-13T12:00:00.000Z');
  });
});

describe('validación del canje', () => {
  const ahora = f('2026-12-13T12:00:00Z');
  const buena = { activo: true, meses: 3, cupoMax: 50, usos: 10, venceEl: f('2027-06-01T00:00:00Z') };
  const prueba: PlanValido = { plan: 'prueba', planHasta: f('2027-01-01T00:00:00Z'), codigoCanjeado: null };

  it('normaliza el código: mayúsculas y sin espacios', () => {
    expect(normalizarCodigo(' familia3 ')).toBe('FAMILIA3');
    expect(normalizarCodigo('fam ilia-3')).toBe('FAMILIA-3');
    for (const malo of ['', 'ab', 'a'.repeat(33), 'FAM/ILIA', 'FAMILIA3;', null, undefined, 7, {}]) {
      expect(normalizarCodigo(malo as any)).toBeNull();
    }
  });

  it('código bueno: 3 meses que se suman al fin de la prueba vigente (desde planHasta) y un uso más', () => {
    const r = validarCanje({ codigo: buena, actual: prueba, ahora });
    expect(r).toEqual({ ok: true, meses: 3, planHasta: f('2027-04-01T00:00:00Z'), usos: 11 });
  });

  it('el mes de registro y FAMILIA3 se acumulan: 4 meses en total', () => {
    const registro = f('2026-12-13T12:00:00Z');
    const finPrueba = agregarMeses(registro, 1); // 13 ene 2027
    const r = validarCanje({ codigo: { ...buena, meses: 3 }, actual: { plan: 'prueba', planHasta: finPrueba, codigoCanjeado: null }, ahora: f('2026-12-20T12:00:00Z') });
    expect(r).toMatchObject({ ok: true, planHasta: f('2027-04-13T12:00:00Z') });
    expect((r as { planHasta: Date }).planHasta.toISOString()).toBe(agregarMeses(registro, 4).toISOString());
  });

  it('si el plan ya venció, los meses cuentan desde el momento del canje', () => {
    const vencida: PlanValido = { plan: 'prueba', planHasta: f('2026-12-01T12:00:00Z'), codigoCanjeado: null };
    expect(validarCanje({ codigo: buena, actual: vencida, ahora })).toMatchObject({ ok: true, planHasta: f('2027-03-13T12:00:00Z') });
    expect(validarCanje({ codigo: buena, actual: null, ahora })).toMatchObject({ ok: true, planHasta: f('2027-03-13T12:00:00Z') });
  });

  it('sin documento o inactivo: no válido', () => {
    expect(validarCanje({ codigo: null, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    expect(validarCanje({ codigo: { ...buena, activo: false }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    expect(validarCanje({ codigo: { ...buena, activo: 'true' }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
  });

  it('meses mal configurados: no válido', () => {
    for (const meses of [0, -1, 2.5, 25, '3', undefined]) {
      expect(validarCanje({ codigo: { ...buena, meses }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_NO_VALIDO' });
    }
  });

  it('vencido: venceEl igual o anterior a ahora; sin venceEl no vence', () => {
    expect(validarCanje({ codigo: { ...buena, venceEl: ahora }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_VENCIDO' });
    expect(validarCanje({ codigo: { ...buena, venceEl: f('2026-12-01T00:00:00Z') }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_VENCIDO' });
    expect(validarCanje({ codigo: { ...buena, venceEl: 'raro' }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CODIGO_VENCIDO' });
    expect(validarCanje({ codigo: { ...buena, venceEl: null }, actual: prueba, ahora }).ok).toBe(true);
    // Timestamp de Firestore
    expect(validarCanje({ codigo: { ...buena, venceEl: { toDate: () => f('2027-06-01T00:00:00Z') } }, actual: prueba, ahora }).ok).toBe(true);
  });

  it('cupo: se agota cuando usos alcanza cupoMax; sin cupoMax es ilimitado', () => {
    expect(validarCanje({ codigo: { ...buena, cupoMax: 10, usos: 10 }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CUPO_AGOTADO' });
    expect(validarCanje({ codigo: { ...buena, cupoMax: 10, usos: 99 }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CUPO_AGOTADO' });
    expect(validarCanje({ codigo: { ...buena, cupoMax: 11, usos: 10 }, actual: prueba, ahora }).ok).toBe(true);
    expect(validarCanje({ codigo: { ...buena, cupoMax: null, usos: 100000 }, actual: prueba, ahora }).ok).toBe(true);
    expect(validarCanje({ codigo: { ...buena, cupoMax: 'x' }, actual: prueba, ahora })).toEqual({ ok: false, error: 'CUPO_AGOTADO' });
    expect(validarCanje({ codigo: { activo: true, meses: 3, cupoMax: 1 }, actual: prueba, ahora })).toMatchObject({ ok: true, usos: 1 });
  });

  it('una cuenta no puede canjear dos veces, ni el mismo código ni otro', () => {
    const yaUso: PlanValido = { plan: 'familia', planHasta: f('2027-02-01T00:00:00Z'), codigoCanjeado: 'OTRO' };
    expect(validarCanje({ codigo: buena, actual: yaUso, ahora })).toEqual({ ok: false, error: 'YA_USO_CODIGO' });
  });

  it('un plan vigente siempre se alarga (nunca se acorta) y un plan de pago vigente no se puede canjear', () => {
    const larga: PlanValido = { plan: 'prueba', planHasta: f('2027-09-01T00:00:00Z'), codigoCanjeado: null };
    expect(validarCanje({ codigo: buena, actual: larga, ahora })).toMatchObject({ ok: true, planHasta: f('2027-12-01T00:00:00Z') });
    const pago: PlanValido = { plan: 'mensual', planHasta: f('2027-01-01T00:00:00Z'), codigoCanjeado: null };
    expect(validarCanje({ codigo: buena, actual: pago, ahora })).toEqual({ ok: false, error: 'PLAN_PAGO_ACTIVO' });
    // un plan de pago ya vencido sí puede canjear
    const vencido: PlanValido = { plan: 'mensual', planHasta: f('2026-11-01T00:00:00Z'), codigoCanjeado: null };
    expect(validarCanje({ codigo: buena, actual: vencido, ahora }).ok).toBe(true);
  });

  it('sin plan previo también se puede validar', () => {
    expect(validarCanje({ codigo: buena, actual: null, ahora }).ok).toBe(true);
  });
});
