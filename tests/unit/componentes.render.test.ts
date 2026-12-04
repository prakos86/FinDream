import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Gmf4x1000 } from '../../src/components/Gmf4x1000';
import { MetaEnUF } from '../../src/components/MetaEnUF';
import { TendenciaMensual } from '../../src/components/TendenciaMensual';
import { GastosRecurrentes } from '../../src/components/GastosRecurrentes';
import type { GastoRecurrente, Transaccion } from '../../src/types';

// Pruebas de humo: los componentes nuevos se renderizan sin errores y muestran lo esperado.
const h = React.createElement;

const sueldo: GastoRecurrente = {
  id: 's1', tipo: 'Ingreso', nombre: 'Sueldo ACME', monto: 3_000_000, categoria: 'Ingresos',
  metodoPago: 'Transferencia Bancaria', frecuencia: 'Quincenal', diasPago: [15, 30], paisMoneda: 'COP',
  activo: true, autoRegistrar: true, notificacionActiva: false, avisoPrevio: false, fechaCreacion: '2026-01-01',
};
const arriendo: GastoRecurrente = { ...sueldo, id: 'g1', tipo: undefined, nombre: 'Arriendo', monto: 900_000, categoria: 'Vivienda', frecuencia: 'Mensual', diasPago: [5] };

describe('componentes nuevos (render)', () => {
  it('4x1000 muestra la tasa y el estimado', () => {
    const txs: Transaccion[] = [
      { id: '1', tipo: 'Gasto', monto: 1_000_000, fecha: '2026-06-01', descripcion: 'x', formaPago: 'PSE' },
    ];
    const html = renderToStaticMarkup(h(Gmf4x1000, { transaccionesPeriodo: txs, periodoLabel: 'Mes', hideBalances: false }));
    expect(html).toContain('4x1000');
    expect(html).toContain('0,4%');
    expect(html).toMatch(/4\.000/);
  });

  it('4x1000 oculta montos cuando se ocultan balances', () => {
    const html = renderToStaticMarkup(h(Gmf4x1000, { transaccionesPeriodo: [], periodoLabel: 'Mes', hideBalances: true }));
    expect(html).toContain('******');
  });

  it('meta en UF: apagado solo muestra el interruptor; encendido convierte a CLP', () => {
    const uf = { valor: 40000, fecha: '2026-12-01', esRespaldo: false };
    const off = renderToStaticMarkup(h(MetaEnUF, { valorUF: uf, metaUF: null, onChange: () => {} }));
    expect(off).toContain('Definir el costo en UF');
    expect(off).not.toContain('CLP');
    const on = renderToStaticMarkup(h(MetaEnUF, { valorUF: uf, metaUF: 500, onChange: () => {} }));
    expect(on).toContain('20.000.000');
    expect(on).toContain('1 UF = $40.000,00');
    const aprox = renderToStaticMarkup(h(MetaEnUF, { valorUF: { ...uf, esRespaldo: true }, metaUF: 1, onChange: () => {} }));
    expect(aprox).toContain('aproximado');
  });

  it('tendencia mensual muestra el selector 6/12 meses y el botón de exportar', () => {
    const html = renderToStaticMarkup(h(TendenciaMensual, { transacciones: [], moneda: 'COP', hideBalances: false }));
    expect(html).toContain('Tendencia mensual');
    expect(html).toContain('6 meses');
    expect(html).toContain('12 meses');
    expect(html).toContain('Exportar');
    expect(html).toContain('Aún no hay movimientos');
  });

  it('recurrentes lista ingresos con "+" y los separa de los gastos en el resumen', () => {
    const html = renderToStaticMarkup(h(GastosRecurrentes, {
      gastosRecurrentes: [sueldo, arriendo], onSave: () => {}, todosLosGastos: [sueldo, arriendo],
      transacciones: [], selectedLanguage: 'ES', effectiveCountry: 'CO',
    }));
    expect(html).toContain('Sueldo ACME');
    expect(html).toContain('Crear Ingreso');
    expect(html).toContain('Crear Gasto');
    expect(html).toMatch(/\+\$\s?3\.000\.000/);
    // compromiso mensual = solo el arriendo; ingresos recurrentes/mes = 3.000.000 x 2
    expect(html).toMatch(/INGRESOS RECURRENTES \/ MES: \+\$\s?6\.000\.000/);
    expect(html).toMatch(/\$\s?900\.000/);
  });

  it('un ingreso quincenal con un solo día suma el monto una vez, no dos', () => {
    const unDia = { ...sueldo, monto: 2_000_000, diasPago: [30] };
    const html = renderToStaticMarkup(h(GastosRecurrentes, {
      gastosRecurrentes: [unDia], onSave: () => {}, todosLosGastos: [unDia],
      transacciones: [], selectedLanguage: 'ES', effectiveCountry: 'CO',
    }));
    expect(html).toMatch(/INGRESOS RECURRENTES \/ MES: \+\$\s?2\.000\.000/);
    expect(html).not.toMatch(/\+\$\s?4\.000\.000/);
  });
});
