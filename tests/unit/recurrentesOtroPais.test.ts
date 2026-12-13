import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import type { GastoRecurrente } from '../../src/types';
import { conservarRecurrentesDeOtrosPaises, recurrentesDelDocumento } from '../../src/recurrentes';
import { delPais } from '../../src/pais';

// QA C1 (13 dic 2026): en cuentas que no son la del administrador, los recurrentes de ambos países
// viven en un solo documento users/{uid}. Al cargar se filtraban por el país activo y el siguiente
// guardado escribía esa lista recortada encima del documento: se borraban los del otro país.

const base: GastoRecurrente = {
  id: 'co-arriendo', tipo: 'Gasto', nombre: 'Arriendo', monto: 1_500_000, categoria: 'Vivienda',
  metodoPago: 'Transferencia Bancaria', frecuencia: 'Mensual', diasPago: [5], paisMoneda: 'COP',
  activo: true, autoRegistrar: true, notificacionActiva: false, avisoPrevio: false, fechaCreacion: '2026-11-01',
};
const arriendoCO = base;
const netflixCO: GastoRecurrente = { ...base, id: 'co-netflix', nombre: 'Netflix', monto: 45_000, categoria: 'Entretenimiento' };
const arriendoCL: GastoRecurrente = { ...base, id: 'cl-arriendo', nombre: 'Arriendo Santiago', monto: 650_000, paisMoneda: 'CLP' };
const gimnasioCL: GastoRecurrente = { ...base, id: 'cl-gym', nombre: 'Gimnasio', monto: 30_000, paisMoneda: 'CLP' };
// Dato antiguo sin paisMoneda (se trata como Colombia, igual que delPais).
const legadoSinPais = { ...base, id: 'legado', nombre: 'Seguro', paisMoneda: undefined } as unknown as GastoRecurrente;

/** Documento users/{uid} en memoria y el flujo de la app para una cuenta normal. */
function cuentaNormal(inicial: GastoRecurrente[]) {
  const documento = { gastosRecurrentes: inicial.map(g => ({ ...g })) };
  let enMemoria: GastoRecurrente[] = [];
  let guardados: GastoRecurrente[] | null = null;
  const cargar = () => {
    // onSnapshot de users/{uid} en useFirestore (rama no administradora)
    enMemoria = recurrentesDelDocumento(documento.gastosRecurrentes);
    guardados = enMemoria;
  };
  const guardar = (lista: GastoRecurrente[], pais: 'CO' | 'CL') => {
    // pushToFirestore(..., updatedGastosRecurrentes) en la rama no administradora
    documento.gastosRecurrentes = conservarRecurrentesDeOtrosPaises(lista, guardados, pais === 'CL' ? 'CLP' : 'COP')
      .map(g => ({ ...g }));
    cargar();
  };
  return { documento, cargar, guardar, memoria: () => enMemoria };
}

describe('recurrentesDelDocumento', () => {
  it('carga los recurrentes de ambos países, sin filtrar por el país activo', () => {
    const lista = recurrentesDelDocumento([arriendoCO, arriendoCL, legadoSinPais]);
    expect(lista.map(g => g.id)).toEqual(['co-arriendo', 'cl-arriendo', 'legado']);
  });

  it('devuelve una lista vacía si el campo falta o no es una lista', () => {
    expect(recurrentesDelDocumento(undefined)).toEqual([]);
    expect(recurrentesDelDocumento(null)).toEqual([]);
    expect(recurrentesDelDocumento({ a: 1 })).toEqual([]);
    expect(recurrentesDelDocumento([null, 3, arriendoCO])).toEqual([arriendoCO]);
  });
});

describe('conservarRecurrentesDeOtrosPaises', () => {
  it('aunque llegue solo la lista de Colombia, conserva los de Chile ya guardados', () => {
    const resultado = conservarRecurrentesDeOtrosPaises([{ ...arriendoCO, monto: 1_600_000 }], [arriendoCO, arriendoCL, gimnasioCL], 'COP');
    expect(resultado.map(g => g.id).sort()).toEqual(['cl-arriendo', 'cl-gym', 'co-arriendo']);
    expect(resultado.find(g => g.id === 'co-arriendo')!.monto).toBe(1_600_000);
  });

  it('borrar un recurrente del país activo sí lo elimina', () => {
    const resultado = conservarRecurrentesDeOtrosPaises([arriendoCO], [arriendoCO, netflixCO, arriendoCL], 'COP');
    expect(resultado.map(g => g.id).sort()).toEqual(['cl-arriendo', 'co-arriendo']);
  });

  it('no duplica cuando la lista ya trae los de ambos países', () => {
    const resultado = conservarRecurrentesDeOtrosPaises([arriendoCO, arriendoCL], [arriendoCO, arriendoCL], 'CLP');
    expect(resultado).toHaveLength(2);
  });

  it('en Chile conserva los antiguos sin país (que son de Colombia)', () => {
    const resultado = conservarRecurrentesDeOtrosPaises([arriendoCL], [arriendoCL, legadoSinPais], 'CLP');
    expect(resultado.map(g => g.id).sort()).toEqual(['cl-arriendo', 'legado']);
  });

  it('sin lista guardada conocida escribe la lista tal cual', () => {
    expect(conservarRecurrentesDeOtrosPaises([arriendoCO], null, 'COP')).toEqual([arriendoCO]);
    expect(conservarRecurrentesDeOtrosPaises([arriendoCO], [], 'COP')).toEqual([arriendoCO]);
  });
});

describe('QA C1: pasos del informe con una cuenta normal', () => {
  it('crear en Colombia y en Chile, y luego editar, pausar y borrar en Colombia no borra los de Chile', () => {
    const cuenta = cuentaNormal([]);
    cuenta.cargar();

    // 1) En Colombia crea Arriendo (GastosRecurrentes guarda [...todosLosGastos, nuevo])
    cuenta.guardar([...cuenta.memoria(), arriendoCO, netflixCO], 'CO');
    // 2) Cambia a Chile y crea otro recurrente
    cuenta.cargar();
    cuenta.guardar([...cuenta.memoria(), arriendoCL], 'CL');
    // 3) Vuelve a Colombia y edita, pausa y borra
    cuenta.cargar();
    cuenta.guardar(cuenta.memoria().map(g => g.id === 'co-arriendo' ? { ...g, monto: 1_600_000 } : g), 'CO');
    cuenta.guardar(cuenta.memoria().map(g => g.id === 'co-arriendo' ? { ...g, activo: false } : g), 'CO');
    cuenta.guardar(cuenta.memoria().filter(g => g.id !== 'co-netflix'), 'CO');

    const ids = cuenta.documento.gastosRecurrentes.map(g => g.id).sort();
    expect(ids).toEqual(['cl-arriendo', 'co-arriendo']);
    expect(cuenta.documento.gastosRecurrentes.find(g => g.id === 'co-arriendo')).toMatchObject({ monto: 1_600_000, activo: false });
    // La pantalla de cada país sigue viendo solo lo suyo
    expect(delPais(cuenta.memoria(), 'COP').map(g => g.id)).toEqual(['co-arriendo']);
    expect(delPais(cuenta.memoria(), 'CLP').map(g => g.id)).toEqual(['cl-arriendo']);
  });

  it('el registro automático en Chile tampoco borra los de Colombia', () => {
    const cuenta = cuentaNormal([arriendoCO, arriendoCL]);
    cuenta.cargar();
    cuenta.guardar(cuenta.memoria().map(g => g.paisMoneda === 'CLP' ? { ...g, ultimoRegistro: '2026-12-05' } : g), 'CL');
    expect(cuenta.documento.gastosRecurrentes.map(g => g.id).sort()).toEqual(['cl-arriendo', 'co-arriendo']);
  });
});

describe('useFirestore (cuentas normales) usa la carga y el guardado seguros', () => {
  const hook = readFileSync(path.resolve(__dirname, '../../src/hooks/useFirestore.ts'), 'utf8');
  const ramaNormal = hook.slice(hook.indexOf('if (!esAdmin) {'), hook.indexOf('const userPayload: any'));
  const snapshotNormal = hook.slice(hook.indexOf('syncUnsubscribeRef.current = onSnapshot(userDocRef'), hook.indexOf("const countryDocRef = doc(db, 'users', userRefId, 'paises', selectedCountry);"));

  it('el snapshot de users/{uid} carga los recurrentes sin filtrar por país', () => {
    expect(snapshotNormal).toContain('recurrentesDelDocumento(data.gastosRecurrentes)');
    expect(snapshotNormal).not.toMatch(/data\.gastosRecurrentes[^;]*\.filter\(/);
  });

  it('el guardado conserva los del otro país y el perfil ya no reescribe los recurrentes', () => {
    expect(ramaNormal).toContain('conservarRecurrentesDeOtrosPaises(');
    expect(ramaNormal).not.toContain('payload.gastosRecurrentes = gastosRecurrentes');
  });
});
