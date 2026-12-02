import { describe, it, expect } from 'vitest';
import {
  CATEGORIAS_NUEVAS,
  CATEGORIAS_POR_DEFECTO,
  NOMBRES_CATEGORIAS_IA,
  fusionarCategoriasNuevas,
  normalizarNombreCategoria,
  resolverCategoriasCargadas,
} from '../../src/categorias';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const cat = (nombre: string) => ({ nombre, icon: 'Home', color: '#000000' });

describe('categorías por defecto', () => {
  it('incluyen Salud, Servicios y Educación sin duplicados', () => {
    const nombres = CATEGORIAS_POR_DEFECTO.map(c => c.nombre);
    for (const n of ['Salud', 'Servicios', 'Educación']) expect(nombres).toContain(n);
    expect(new Set(nombres.map(normalizarNombreCategoria)).size).toBe(nombres.length);
  });

  it('"Otros" sigue siendo la última', () => {
    expect(CATEGORIAS_POR_DEFECTO[CATEGORIAS_POR_DEFECTO.length - 1].nombre).toBe('Otros');
  });

  it('la lista cerrada de Gemini coincide con los prompts de documentos y video', () => {
    const lista = NOMBRES_CATEGORIAS_IA.join(', ');
    for (const f of ['extract-document.ts', 'extract-video.ts']) {
      const src = readFileSync(join(__dirname, '..', '..', 'api', 'gemini', f), 'utf8');
      expect(src, f).toContain(lista);
    }
  });
});

describe('fusionarCategoriasNuevas', () => {
  it('agrega al final las que faltan sin tocar las del usuario', () => {
    const usuario = [cat('Vivienda'), cat('Mi categoría rara'), cat('Otros')];
    const res = fusionarCategoriasNuevas(usuario);
    expect(res.slice(0, 3)).toEqual(usuario);
    expect(res.slice(3).map(c => c.nombre)).toEqual(CATEGORIAS_NUEVAS.map(c => c.nombre));
  });

  it('no duplica aunque ya exista con otra mayúscula o sin tilde', () => {
    const usuario = [cat('salud'), cat('EDUCACION')];
    const res = fusionarCategoriasNuevas(usuario);
    expect(res.map(c => c.nombre)).toEqual(['salud', 'EDUCACION', 'Servicios']);
  });

  it('respeta la personalización (icono y color) de una categoría existente', () => {
    const propia = { nombre: 'Salud', icon: 'Plane', color: '#123456' };
    const res = fusionarCategoriasNuevas([propia]);
    expect(res[0]).toBe(propia);
  });

  it('devuelve la misma referencia si no hay nada que agregar', () => {
    const completo = CATEGORIAS_POR_DEFECTO.map(c => ({ ...c }));
    expect(fusionarCategoriasNuevas(completo)).toBe(completo);
  });

  it('no muta la lista original', () => {
    const usuario = [cat('Vivienda')];
    fusionarCategoriasNuevas(usuario);
    expect(usuario).toHaveLength(1);
  });
});

describe('resolverCategoriasCargadas', () => {
  it('campo ausente: usa las categorías por defecto (copia)', () => {
    const r = resolverCategoriasCargadas(undefined, false);
    expect(r.lista.map(c => c.nombre)).toEqual(CATEGORIAS_POR_DEFECTO.map(c => c.nombre));
    expect(r.lista[0]).not.toBe(CATEGORIAS_POR_DEFECTO[0]);
    expect(r.persistir).toBe(false);
    expect(r.marcarFusionado).toBe(true);
  });

  it('lista vacía: se respeta (el usuario borró todo) y no se marca', () => {
    const r = resolverCategoriasCargadas([], false);
    expect(r.lista).toEqual([]);
    expect(r.persistir).toBe(false);
    expect(r.marcarFusionado).toBe(false);
  });

  it('usuario existente sin fusión previa: agrega las nuevas una vez y pide guardar', () => {
    const r = resolverCategoriasCargadas([cat('Vivienda'), cat('Otros')], false);
    expect(r.lista.map(c => c.nombre)).toEqual(['Vivienda', 'Otros', 'Salud', 'Servicios', 'Educación']);
    expect(r.persistir).toBe(true);
    expect(r.marcarFusionado).toBe(true);
  });

  it('con fusión previa no vuelve a agregar categorías que el usuario borró', () => {
    const guardadas = [cat('Vivienda'), cat('Otros')];
    const r = resolverCategoriasCargadas(guardadas, true);
    expect(r.lista).toBe(guardadas);
    expect(r.persistir).toBe(false);
  });

  it('si ya tiene las tres, no hay nada que guardar', () => {
    const r = resolverCategoriasCargadas(CATEGORIAS_POR_DEFECTO.map(c => ({ ...c })), false);
    expect(r.persistir).toBe(false);
    expect(r.marcarFusionado).toBe(true);
  });
});
