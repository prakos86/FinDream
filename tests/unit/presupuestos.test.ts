import { describe, it, expect } from 'vitest';
import type { Transaccion } from '../../src/types';
import {
  alcanceDe,
  avanzarAlertas,
  claveAlerta,
  claveMesDe,
  diasRestantesMes,
  eliminarPresupuesto,
  estadosPresupuestos,
  evaluarAlertasPresupuesto,
  gastoPorAlcance,
  guardarPresupuesto,
  nivelDe,
  olvidarAlertasDe,
  parsearLimite,
  podarAlertas,
  registrarAlertas,
  resumenPresupuestos,
  sanearAlertas,
  sanearPresupuestos,
  sembrarAlertas,
  sugerenciaDe,
  sugerirPresupuestos,
  type Presupuesto,
} from '../../src/presupuestos';

const HOY = new Date(2026, 11, 15); // 15 de diciembre de 2026 (local)

let n = 0;
const gasto = (monto: number, fecha: string, categoria = 'Alimentación', extra: Partial<Transaccion> = {}): Transaccion => ({
  id: `g${++n}`, tipo: 'Gasto', monto, fecha, categoria, descripcion: 'x', ...extra,
});
const ingreso = (monto: number, fecha: string, extra: Partial<Transaccion> = {}): Transaccion => ({
  id: `i${++n}`, tipo: 'Ingreso', monto, fecha, descripcion: 'sueldo', ...extra,
});
const pre = (categoria: string | null, limite: number, moneda: 'COP' | 'CLP' = 'COP', id?: string): Presupuesto => ({
  id: id || `p-${categoria ?? 'global'}-${moneda}`, moneda, categoria, limite, creadoEn: '2026-12-01T00:00:00.000Z',
});

describe('fechas del mes', () => {
  it('clave de mes y días restantes (cuenta hoy)', () => {
    expect(claveMesDe(HOY)).toBe('2026-12');
    expect(diasRestantesMes(new Date(2026, 11, 1))).toBe(31);
    expect(diasRestantesMes(HOY)).toBe(17);
    expect(diasRestantesMes(new Date(2026, 11, 31))).toBe(1);
    expect(diasRestantesMes(new Date(2026, 1, 28))).toBe(1); // 2026 no es bisiesto
    expect(diasRestantesMes(new Date(2028, 1, 28))).toBe(2); // 2028 sí
  });
});

describe('nivelDe: umbrales 80% y 100%', () => {
  it('verde bajo 80%, ámbar de 80 a 99%, rojo desde 100%', () => {
    expect(nivelDe(0, 1000)).toBe('ok');
    expect(nivelDe(799, 1000)).toBe('ok');
    expect(nivelDe(800, 1000)).toBe('riesgo');
    expect(nivelDe(999, 1000)).toBe('riesgo');
    expect(nivelDe(1000, 1000)).toBe('excedido');
    expect(nivelDe(5000, 1000)).toBe('excedido');
  });
  it('no se rompe con límites inválidos', () => {
    expect(nivelDe(100, 0)).toBe('ok');
    expect(nivelDe(100, -5)).toBe('ok');
  });
  it('exactitud con montos no redondos (sin errores de decimales)', () => {
    expect(nivelDe(80, 100)).toBe('riesgo');
    expect(nivelDe(0.8 * 3, 3)).not.toBe('excedido');
    expect(nivelDe(2_400_000, 3_000_000)).toBe('riesgo');
  });
});

describe('gasto del mes', () => {
  it('solo cuenta gastos del mes (límites de mes inclusivos)', () => {
    const txs = [
      gasto(100, '2026-11-30'),
      gasto(200, '2026-12-01'),
      gasto(300, '2026-12-31'),
      gasto(400, '2027-01-01'),
      gasto(50, '2026-12-15T23:59:59.000Z'),
    ];
    const g = gastoPorAlcance(txs, 'COP', '2026-12');
    expect(g.get('cat:alimentacion')).toBe(550);
    expect(g.get('global')).toBe(550);
  });

  it('los ingresos (incluidos los recurrentes) no cuentan como gasto', () => {
    const txs = [
      ingreso(3_000_000, '2026-12-05'),
      ingreso(3_000_000, '2026-12-15', { esRecurrente: true, idRecurrente: 's1', paisMoneda: 'COP' }),
      gasto(100_000, '2026-12-10'),
    ];
    expect(gastoPorAlcance(txs, 'COP', '2026-12').get('global')).toBe(100_000);
  });

  it('los gastos recurrentes sí cuentan y los montos negativos se toman en valor absoluto', () => {
    const txs = [
      gasto(-600_000, '2026-12-05', 'Vivienda', { esRecurrente: true, idRecurrente: 'r1', paisMoneda: 'COP' }),
      gasto(-50_000, '2026-12-06', 'Vivienda'),
    ];
    expect(gastoPorAlcance(txs, 'COP', '2026-12').get('cat:vivienda')).toBe(650_000);
  });

  it('separa monedas; las transacciones antiguas sin paisMoneda son COP', () => {
    const txs = [
      gasto(100, '2026-12-02'),
      gasto(999, '2026-12-02', 'Alimentación', { paisMoneda: 'CLP' }),
      gasto(1, '2026-12-02', 'Alimentación', { paisMoneda: 'COP' }),
    ];
    expect(gastoPorAlcance(txs, 'COP', '2026-12').get('global')).toBe(101);
    expect(gastoPorAlcance(txs, 'CLP', '2026-12').get('global')).toBe(999);
  });

  it('compara categorías sin tildes ni mayúsculas y cuenta gastos sin categoría solo en el global', () => {
    const txs = [
      gasto(10, '2026-12-02', 'alimentacion'),
      gasto(20, '2026-12-02', 'ALIMENTACIÓN'),
      gasto(5, '2026-12-02', null as any),
    ];
    const g = gastoPorAlcance(txs, 'COP', '2026-12');
    expect(g.get('cat:alimentacion')).toBe(30);
    expect(g.get('global')).toBe(35);
  });

  it('expande las compras en cuotas antiguas al mes que corresponde', () => {
    const txs = [gasto(300_000, '2026-11-20', 'Compras', { cuotasTotal: 3 })];
    expect(gastoPorAlcance(txs, 'COP', '2026-11').get('global')).toBe(100_000);
    expect(gastoPorAlcance(txs, 'COP', '2026-12').get('global')).toBe(100_000);
    expect(gastoPorAlcance(txs, 'COP', '2027-01').get('global')).toBe(100_000);
    expect(gastoPorAlcance(txs, 'COP', '2027-02').get('global')).toBe(0);
  });

  it('ignora montos inválidos', () => {
    const txs = [gasto(NaN, '2026-12-02'), gasto(undefined as any, '2026-12-02'), gasto(10, 'sin fecha')];
    expect(gastoPorAlcance(txs, 'COP', '2026-12').get('global')).toBe(0);
  });
});

describe('estadosPresupuestos', () => {
  const txs = [gasto(850_000, '2026-12-03'), gasto(300_000, '2026-12-04', 'Transporte'), gasto(5_000_000, '2026-11-20')];
  it('calcula gastado, porcentaje, restante, días y nivel', () => {
    const [e] = estadosPresupuestos([pre('Alimentación', 1_000_000)], txs, 'COP', HOY);
    expect(e).toMatchObject({ gastado: 850_000, limite: 1_000_000, porcentaje: 85, restante: 150_000, nivel: 'riesgo', diasRestantes: 17 });
    expect(e.disponiblePorDia).toBe(Math.floor(150_000 / 17));
  });
  it('el porcentaje se redondea hacia abajo para coincidir con el color', () => {
    const [e] = estadosPresupuestos([pre('Alimentación', 1000)], [gasto(799.9, '2026-12-03')], 'COP', HOY);
    expect(e.porcentaje).toBe(79);
    expect(e.nivel).toBe('ok');
  });
  it('excedido: restante negativo y sin disponible por día', () => {
    const [e] = estadosPresupuestos([pre('Alimentación', 500_000)], txs, 'COP', HOY);
    expect(e).toMatchObject({ porcentaje: 170, restante: -350_000, nivel: 'excedido', disponiblePorDia: 0 });
  });
  it('presupuesto global suma todas las categorías del mes actual', () => {
    const [e] = estadosPresupuestos([pre(null, 2_000_000)], txs, 'COP', HOY);
    expect(e.gastado).toBe(1_150_000);
    expect(e.porcentaje).toBe(57);
  });
  it('ignora presupuestos de otra moneda y los inválidos', () => {
    const est = estadosPresupuestos([pre('Alimentación', 1000, 'CLP'), pre('Transporte', 0)], txs, 'COP', HOY);
    expect(est).toEqual([]);
  });
  it('el mes siguiente empieza de cero', () => {
    const [e] = estadosPresupuestos([pre('Alimentación', 1_000_000)], txs, 'COP', new Date(2027, 0, 2));
    expect(e.gastado).toBe(0);
    expect(e.nivel).toBe('ok');
  });
  it('ordena: global primero y luego por avance descendente', () => {
    const est = estadosPresupuestos(
      [pre('Transporte', 1_000_000), pre('Alimentación', 1_000_000), pre(null, 9_000_000)],
      txs, 'COP', HOY
    );
    expect(est.map(e => e.presupuesto.categoria)).toEqual([null, 'Alimentación', 'Transporte']);
  });
  it('resumen para el banner', () => {
    const est = estadosPresupuestos(
      [pre('Alimentación', 500_000), pre('Transporte', 350_000), pre('Compras', 1_000_000)],
      txs, 'COP', HOY
    );
    const r = resumenPresupuestos(est);
    expect(r.total).toBe(3);
    expect(r.excedidos.map(e => e.presupuesto.categoria)).toEqual(['Alimentación']);
    expect(r.enRiesgo.map(e => e.presupuesto.categoria)).toEqual(['Transporte']);
  });
});

describe('evaluarAlertasPresupuesto', () => {
  const presupuestos = [pre('Alimentación', 1_000_000)];
  it('sin gastos o bajo 80% no hay alertas', () => {
    expect(evaluarAlertasPresupuesto(presupuestos, [], 'COP', [], HOY)).toEqual({ alertas: [], clavesAlcanzadas: [] });
    const r = evaluarAlertasPresupuesto(presupuestos, [gasto(799_999, '2026-12-02')], 'COP', [], HOY);
    expect(r.alertas).toHaveLength(0);
  });
  it('al 80% exacto avisa "riesgo"', () => {
    const r = evaluarAlertasPresupuesto(presupuestos, [gasto(800_000, '2026-12-02')], 'COP', [], HOY);
    expect(r.alertas).toHaveLength(1);
    expect(r.alertas[0]).toMatchObject({ umbral: 80, nivel: 'riesgo', clave: '2026-12|COP|cat:alimentacion|80' });
    expect(r.clavesAlcanzadas).toEqual(['2026-12|COP|cat:alimentacion|80']);
  });
  it('al 100% avisa "excedido"', () => {
    const r = evaluarAlertasPresupuesto(presupuestos, [gasto(1_000_000, '2026-12-02')], 'COP', ['2026-12|COP|cat:alimentacion|80'], HOY);
    expect(r.alertas).toHaveLength(1);
    expect(r.alertas[0]).toMatchObject({ umbral: 100, nivel: 'excedido' });
  });
  it('una sola alerta por umbral y mes: no se repite si ya se mostró', () => {
    const txs = [gasto(850_000, '2026-12-02')];
    const primera = evaluarAlertasPresupuesto(presupuestos, txs, 'COP', [], HOY);
    expect(primera.alertas).toHaveLength(1);
    const guardadas = registrarAlertas([], primera.clavesAlcanzadas);
    const segunda = evaluarAlertasPresupuesto(presupuestos, [...txs, gasto(10_000, '2026-12-03')], 'COP', guardadas, HOY);
    expect(segunda.alertas).toHaveLength(0);
  });
  it('acepta las ya mostradas como arreglo o como Set', () => {
    const txs = [gasto(850_000, '2026-12-02')];
    const k = '2026-12|COP|cat:alimentacion|80';
    expect(evaluarAlertasPresupuesto(presupuestos, txs, 'COP', [k], HOY).alertas).toHaveLength(0);
    expect(evaluarAlertasPresupuesto(presupuestos, txs, 'COP', new Set([k]), HOY).alertas).toHaveLength(0);
  });
  it('si un gasto salta de <80% a >100%, solo avisa "excedido" y da el 80% por visto', () => {
    const r = evaluarAlertasPresupuesto(presupuestos, [gasto(1_300_000, '2026-12-02')], 'COP', [], HOY);
    expect(r.alertas).toHaveLength(1);
    expect(r.alertas[0].nivel).toBe('excedido');
    expect(r.clavesAlcanzadas).toEqual(['2026-12|COP|cat:alimentacion|80', '2026-12|COP|cat:alimentacion|100']);
  });
  it('cada mes vuelve a avisar', () => {
    const k = '2026-12|COP|cat:alimentacion|80';
    const txs = [gasto(850_000, '2027-01-02')];
    const r = evaluarAlertasPresupuesto(presupuestos, txs, 'COP', [k], new Date(2027, 0, 10));
    expect(r.alertas).toHaveLength(1);
    expect(r.alertas[0].clave).toBe('2027-01|COP|cat:alimentacion|80');
  });
  it('los gastos del mes anterior no disparan alertas del mes actual', () => {
    expect(evaluarAlertasPresupuesto(presupuestos, [gasto(2_000_000, '2026-11-30')], 'COP', [], HOY).alertas).toHaveLength(0);
  });
  it('los ingresos no cuentan, ni siquiera los recurrentes', () => {
    const txs = [ingreso(9_000_000, '2026-12-02', { esRecurrente: true, paisMoneda: 'COP' })];
    expect(evaluarAlertasPresupuesto([pre(null, 1_000_000)], txs, 'COP', [], HOY).alertas).toHaveLength(0);
  });
  it('un gasto recurrente automático sí puede disparar la alerta', () => {
    const txs = [gasto(-900_000, '2026-12-15', 'Alimentación', { esRecurrente: true, idRecurrente: 'r', paisMoneda: 'COP' })];
    expect(evaluarAlertasPresupuesto(presupuestos, txs, 'COP', [], HOY).alertas[0].nivel).toBe('riesgo');
  });
  it('varias monedas: solo evalúa la moneda indicada', () => {
    const lista = [pre('Alimentación', 1_000_000, 'COP'), pre('Alimentación', 1_000_000, 'CLP')];
    const txs = [gasto(950_000, '2026-12-02', 'Alimentación', { paisMoneda: 'CLP' })];
    expect(evaluarAlertasPresupuesto(lista, txs, 'COP', [], HOY).alertas).toHaveLength(0);
    const clp = evaluarAlertasPresupuesto(lista, txs, 'CLP', [], HOY);
    expect(clp.alertas).toHaveLength(1);
    expect(clp.alertas[0].clave).toBe('2026-12|CLP|cat:alimentacion|80');
  });
  it('presupuestos eliminados no generan alertas', () => {
    const txs = [gasto(2_000_000, '2026-12-02')];
    const lista = eliminarPresupuesto(presupuestos, presupuestos[0].id);
    expect(evaluarAlertasPresupuesto(lista, txs, 'COP', [], HOY).alertas).toHaveLength(0);
  });
  it('global y categoría alertan por separado; las excedidas van primero', () => {
    const lista = [pre(null, 1_000_000), pre('Alimentación', 1_000_000)];
    const txs = [gasto(850_000, '2026-12-02', 'Alimentación'), gasto(200_000, '2026-12-03', 'Transporte')];
    const r = evaluarAlertasPresupuesto(lista, txs, 'COP', [], HOY);
    expect(r.alertas.map(a => [a.estado.presupuesto.categoria, a.nivel])).toEqual([[null, 'excedido'], ['Alimentación', 'riesgo']]);
  });
  it('es pura: no modifica sus entradas', () => {
    const txs = [gasto(850_000, '2026-12-02')];
    const ya: string[] = [];
    const copia = JSON.stringify([presupuestos, txs, ya]);
    evaluarAlertasPresupuesto(presupuestos, txs, 'COP', ya, HOY);
    expect(JSON.stringify([presupuestos, txs, ya])).toBe(copia);
  });
});

describe('registro de alertas ya mostradas', () => {
  it('registrarAlertas agrega sin duplicar y conserva la referencia si no hay nada nuevo', () => {
    const base = ['a'];
    expect(registrarAlertas(base, ['a'])).toBe(base);
    expect(registrarAlertas(base, ['a', 'b', 'b'])).toEqual(['a', 'b']);
  });
  it('olvidarAlertasDe borra solo las claves de ese presupuesto y moneda', () => {
    const lista = [
      claveAlerta('2026-12', 'COP', 'Alimentación', 80),
      claveAlerta('2026-11', 'COP', 'Alimentación', 100),
      claveAlerta('2026-12', 'CLP', 'Alimentación', 80),
      claveAlerta('2026-12', 'COP', 'Transporte', 80),
      claveAlerta('2026-12', 'COP', null, 80),
    ];
    expect(olvidarAlertasDe(lista, 'COP', 'alimentacion')).toEqual([lista[2], lista[3], lista[4]]);
    expect(olvidarAlertasDe(lista, 'COP', null)).toEqual(lista.slice(0, 4));
    expect(olvidarAlertasDe(lista, 'COP', 'Mascotas')).toBe(lista);
  });
  it('podarAlertas conserva solo el mes actual y el anterior', () => {
    const lista = ['2026-10|COP|global|80', '2026-11|COP|global|80', '2026-12|COP|global|80'];
    expect(podarAlertas(lista, HOY)).toEqual(lista.slice(1));
    expect(podarAlertas(lista.slice(1), HOY)).toEqual(lista.slice(1));
    // enero mira diciembre del año anterior
    expect(podarAlertas(['2026-12|COP|global|80', '2026-11|COP|global|80'], new Date(2027, 0, 5))).toEqual(['2026-12|COP|global|80']);
  });
  it('sembrarAlertas marca lo ya cumplido sin avisar, y luego solo un gasto nuevo dispara', () => {
    const lista = [pre('Alimentación', 1_000_000)];
    const txs = [gasto(850_000, '2026-12-02')];
    const sembradas = sembrarAlertas([], lista, txs, 'COP', HOY);
    expect(sembradas).toEqual(['2026-12|COP|cat:alimentacion|80']);
    expect(evaluarAlertasPresupuesto(lista, txs, 'COP', sembradas, HOY).alertas).toHaveLength(0);
    const masGasto = [...txs, gasto(200_000, '2026-12-03')];
    expect(evaluarAlertasPresupuesto(lista, masGasto, 'COP', sembradas, HOY).alertas[0].nivel).toBe('excedido');
  });
  it('al editar el límite se reinician los avisos de ese presupuesto', () => {
    const txs = [gasto(850_000, '2026-12-02')];
    let lista = [pre('Alimentación', 1_000_000)];
    let vistas = sembrarAlertas([], lista, txs, 'COP', HOY);
    // el usuario sube el límite a 5 millones: el 80% ya no aplica y avisará de nuevo al llegar
    lista = guardarPresupuesto(lista, { moneda: 'COP', categoria: 'Alimentación', limite: 5_000_000 }, () => 'x');
    vistas = sembrarAlertas(olvidarAlertasDe(vistas, 'COP', 'Alimentación'), lista, txs, 'COP', HOY);
    expect(vistas).toEqual([]);
    const r = evaluarAlertasPresupuesto(lista, [...txs, gasto(3_200_000, '2026-12-04')], 'COP', vistas, HOY);
    expect(r.alertas).toHaveLength(1);
    expect(r.alertas[0].nivel).toBe('riesgo');
  });
  it('un presupuesto eliminado y vuelto a crear no hereda avisos viejos', () => {
    const txs = [gasto(850_000, '2026-12-02')];
    const lista = [pre('Alimentación', 1_000_000)];
    const vistas = olvidarAlertasDe(sembrarAlertas([], lista, txs, 'COP', HOY), 'COP', 'Alimentación');
    expect(vistas).toEqual([]);
  });
});

describe('crear, editar y eliminar', () => {
  it('parsearLimite usa normalizarMonto con la moneda', () => {
    expect(parsearLimite('800.000', 'COP')).toBe(800_000);
    expect(parsearLimite('$ 1.250.000', 'COP')).toBe(1_250_000);
    expect(parsearLimite('1,250,000', 'COP')).toBe(1_250_000);
    expect(parsearLimite('250.000', 'CLP')).toBe(250_000);
    expect(parsearLimite(500000, 'CLP')).toBe(500_000);
    expect(parsearLimite('800.000,60', 'COP')).toBe(800_001);
  });
  it('parsearLimite rechaza vacío, texto, cero, negativos y montos absurdos', () => {
    for (const v of ['', '   ', 'abc', '0', '-5', '(100)', null, undefined, NaN, '99999999999999']) {
      expect(parsearLimite(v as any, 'COP'), String(v)).toBeNull();
    }
  });
  it('guardarPresupuesto crea con id, moneda y fecha', () => {
    const lista = guardarPresupuesto([], { moneda: 'COP', categoria: 'Alimentación', limite: 800_000 }, () => 'id1', new Date('2026-12-01T10:00:00Z'));
    expect(lista).toEqual([{ id: 'id1', moneda: 'COP', categoria: 'Alimentación', limite: 800_000, creadoEn: '2026-12-01T10:00:00.000Z' }]);
  });
  it('guardar un alcance existente actualiza el límite en vez de duplicar (sin tildes ni mayúsculas)', () => {
    const base = [pre('Alimentación', 800_000, 'COP', 'a')];
    const lista = guardarPresupuesto(base, { moneda: 'COP', categoria: 'alimentacion', limite: 900_000 }, () => 'nuevo');
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ id: 'a', limite: 900_000, categoria: 'Alimentación' });
  });
  it('misma categoría en otra moneda es otro presupuesto; también el global', () => {
    let lista = guardarPresupuesto([], { moneda: 'COP', categoria: 'Alimentación', limite: 1 }, () => 'a');
    lista = guardarPresupuesto(lista, { moneda: 'CLP', categoria: 'Alimentación', limite: 1 }, () => 'b');
    lista = guardarPresupuesto(lista, { moneda: 'COP', categoria: null, limite: 5 }, () => 'c');
    lista = guardarPresupuesto(lista, { moneda: 'COP', categoria: null, limite: 6 }, () => 'd');
    expect(lista.map(p => [p.id, p.moneda, p.categoria, p.limite])).toEqual([
      ['a', 'COP', 'Alimentación', 1], ['b', 'CLP', 'Alimentación', 1], ['c', 'COP', null, 6],
    ]);
  });
  it('guardar con límite inválido no cambia nada; no muta la lista original', () => {
    const base = [pre('Alimentación', 800_000)];
    const copia = JSON.stringify(base);
    expect(guardarPresupuesto(base, { moneda: 'COP', categoria: 'Otros', limite: 0 }, () => 'x')).toBe(base);
    expect(guardarPresupuesto(base, { moneda: 'COP', categoria: 'Otros', limite: NaN }, () => 'x')).toBe(base);
    guardarPresupuesto(base, { moneda: 'COP', categoria: 'Alimentación', limite: 1 }, () => 'x');
    expect(JSON.stringify(base)).toBe(copia);
  });
  it('eliminarPresupuesto quita por id y no toca los demás', () => {
    const base = [pre('Alimentación', 1, 'COP', 'a'), pre('Transporte', 1, 'COP', 'b')];
    expect(eliminarPresupuesto(base, 'a').map(p => p.id)).toEqual(['b']);
    expect(eliminarPresupuesto(base, 'zzz')).toBe(base);
  });
});

describe('datos que llegan de Firestore', () => {
  it('sanearPresupuestos descarta entradas inválidas y repetidas', () => {
    const raw = [
      pre('Alimentación', 1000, 'COP', 'ok1'),
      { id: 'sin-moneda', categoria: 'X', limite: 5 },
      { id: 'mala-moneda', moneda: 'USD', categoria: 'X', limite: 5 },
      { id: 'limite-0', moneda: 'COP', categoria: 'X', limite: 0 },
      { id: 'limite-texto', moneda: 'COP', categoria: 'X', limite: '500' },
      { id: 'cat-vacia', moneda: 'COP', categoria: '  ', limite: 5 },
      { id: 'global', moneda: 'COP', categoria: null, limite: 5000.4 },
      { id: 'repetido', moneda: 'COP', categoria: 'alimentacion', limite: 9 },
      null, 'texto', 7,
      { moneda: 'COP', categoria: 'Y', limite: 5 },
    ];
    const r = sanearPresupuestos(raw);
    expect(r.map(p => p.id)).toEqual(['ok1', 'global']);
    expect(r[1].limite).toBe(5000);
    expect(sanearPresupuestos(undefined)).toEqual([]);
    expect(sanearPresupuestos({})).toEqual([]);
  });
  it('sanearAlertas deja solo textos únicos', () => {
    expect(sanearAlertas(['a', 'a', 3, null, 'b'])).toEqual(['a', 'b']);
    expect(sanearAlertas(undefined)).toEqual([]);
    expect(sanearAlertas({ a: true })).toEqual([]);
  });
});

describe('sugerencias (promedio de los últimos 3 meses)', () => {
  it('promedia los 3 meses completos anteriores y redondea hacia arriba al paso de la moneda', () => {
    const txs = [
      gasto(300_000, '2026-09-10'), gasto(400_000, '2026-10-10'), gasto(500_000, '2026-11-10'),
      gasto(9_000_000, '2026-12-05'), // mes en curso: no cuenta
      gasto(9_000_000, '2026-08-31'), // fuera de la ventana
    ];
    const s = sugerirPresupuestos(txs, 'COP', HOY);
    const alim = sugerenciaDe(s, 'Alimentación')!;
    expect(alim).toEqual({ categoria: 'Alimentación', sugerido: 400_000, mesesConDatos: 3 });
    expect(sugerenciaDe(s, null)!.sugerido).toBe(400_000);
  });
  it('promedia sobre los meses con datos y redondea hacia arriba', () => {
    const s = sugerirPresupuestos([gasto(123_456, '2026-11-10')], 'COP', HOY);
    expect(sugerenciaDe(s, 'Alimentación')).toEqual({ categoria: 'Alimentación', sugerido: 130_000, mesesConDatos: 1 });
  });
  it('CLP usa paso de 5.000 y no mezcla monedas', () => {
    const txs = [gasto(101_000, '2026-11-10', 'Alimentación', { paisMoneda: 'CLP' }), gasto(7_000_000, '2026-11-10')];
    expect(sugerenciaDe(sugerirPresupuestos(txs, 'CLP', HOY), 'Alimentación')!.sugerido).toBe(105_000);
    expect(sugerenciaDe(sugerirPresupuestos(txs, 'COP', HOY), 'Alimentación')!.sugerido).toBe(7_000_000);
  });
  it('no sugiere categorías sin gastos, ignora ingresos y funciona cruzando el año', () => {
    const txs = [ingreso(5_000_000, '2026-11-10'), gasto(50_000, '2026-12-30', 'Mascotas')];
    expect(sugerirPresupuestos(txs, 'COP', HOY)).toEqual([]);
    const enero = sugerirPresupuestos([gasto(200_000, '2026-12-30', 'Mascotas')], 'COP', new Date(2027, 0, 3));
    expect(sugerenciaDe(enero, 'Mascotas')!.sugerido).toBe(200_000);
  });
  it('mínimo de un paso para montos muy pequeños y ordenadas de mayor a menor', () => {
    const txs = [gasto(100, '2026-11-10', 'Otros'), gasto(900_000, '2026-11-10', 'Vivienda')];
    const s = sugerirPresupuestos(txs, 'COP', HOY);
    expect(sugerenciaDe(s, 'Otros')!.sugerido).toBe(10_000);
    expect(s[0].categoria).toBeNull();
    expect(s[1].categoria).toBe('Vivienda');
  });
});

describe('alcanceDe', () => {
  it('normaliza la categoría', () => {
    expect(alcanceDe(null)).toBe('global');
    expect(alcanceDe('Educación')).toBe('cat:educacion');
  });
});

describe('avanzarAlertas (ciclo completo que usa la app)', () => {
  const lista = [pre('Alimentación', 1_000_000), pre(null, 3_000_000)];
  it('la primera evaluación tras cargar es silenciosa aunque ya haya datos pasados de 80% y 100%', () => {
    const txs = [gasto(850_000, '2026-12-02'), gasto(400_000, '2026-12-03', 'Transporte')];
    const paso = avanzarAlertas(false, lista, txs, 'COP', [], HOY);
    expect(paso.mostrar).toEqual([]);
    expect(paso.guardadas).toEqual(['2026-12|COP|cat:alimentacion|80']);
  });
  it('después, un gasto nuevo que cruza 80% avisa una sola vez', () => {
    const base = [gasto(500_000, '2026-12-02')];
    const p0 = avanzarAlertas(false, lista, base, 'COP', [], HOY);
    expect(p0.mostrar).toEqual([]);
    const conNuevo = [...base, gasto(350_000, '2026-12-10')];
    const p1 = avanzarAlertas(true, lista, conNuevo, 'COP', p0.guardadas, HOY);
    expect(p1.mostrar).toHaveLength(1);
    expect(p1.mostrar[0].nivel).toBe('riesgo');
    // la misma lista otra vez (p. ej. eco del snapshot de Firestore): sin avisos y sin cambios
    const p2 = avanzarAlertas(true, lista, conNuevo, 'COP', p1.guardadas, HOY);
    expect(p2.mostrar).toEqual([]);
    expect(p2.guardadas).toBe(p1.guardadas);
  });
  it('luego pasa de 80% a 100%: avisa "excedido" y solo esa vez', () => {
    const t1 = [gasto(850_000, '2026-12-02')];
    const g1 = avanzarAlertas(false, lista, t1, 'COP', [], HOY).guardadas;
    const t2 = [...t1, gasto(200_000, '2026-12-05')];
    const p = avanzarAlertas(true, lista, t2, 'COP', g1, HOY);
    expect(p.mostrar.map(a => a.nivel)).toEqual(['excedido']);
    expect(avanzarAlertas(true, lista, [...t2, gasto(1, '2026-12-06')], 'COP', p.guardadas, HOY).mostrar).toEqual([]);
  });
  it('un gasto recurrente automático o importado en lote avisa una vez por presupuesto', () => {
    const g0 = avanzarAlertas(false, lista, [], 'COP', [], HOY).guardadas;
    const lote = [
      gasto(600_000, '2026-12-05', 'Alimentación', { esRecurrente: true, idRecurrente: 'r1', paisMoneda: 'COP' }),
      gasto(300_000, '2026-12-05'),
      gasto(2_500_000, '2026-12-05', 'Vivienda'),
    ];
    const p = avanzarAlertas(true, lista, lote, 'COP', g0, HOY);
    expect(p.mostrar.map(a => [a.estado.presupuesto.categoria, a.nivel])).toEqual([[null, 'excedido'], ['Alimentación', 'riesgo']]);
  });
  it('el mes siguiente se reinicia y poda los meses viejos', () => {
    const viejas = ['2026-09|COP|global|80', '2026-12|COP|cat:alimentacion|80'];
    const p = avanzarAlertas(true, lista, [gasto(900_000, '2027-01-03')], 'COP', viejas, new Date(2027, 0, 10));
    expect(p.mostrar).toHaveLength(1);
    expect(p.guardadas).toEqual(['2026-12|COP|cat:alimentacion|80', '2027-01|COP|cat:alimentacion|80']);
  });
  it('si se elimina el presupuesto no hay avisos', () => {
    const p = avanzarAlertas(true, [], [gasto(9_000_000, '2026-12-02')], 'COP', [], HOY);
    expect(p).toEqual({ mostrar: [], guardadas: [] });
  });
});
