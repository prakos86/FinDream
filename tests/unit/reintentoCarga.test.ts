import { describe, it, expect, beforeEach, vi } from 'vitest';
import { urlDeErrorDeCarga, conConsulta, archivoNoExiste, guardarPestanaParaRecarga, tomarPestanaTrasRecarga, crearCargaDiferida } from '../../src/cargaDiferida';
import fs from 'fs';

describe('Reintentar una pantalla diferida (QA PR #56)', () => {
  it('saca la URL del archivo del mensaje de error de Chrome y Firefox', () => {
    expect(urlDeErrorDeCarga(new TypeError('Failed to fetch dynamically imported module: https://fin-dream.vercel.app/assets/SuenosPanel-abc.js'))).toBe('https://fin-dream.vercel.app/assets/SuenosPanel-abc.js');
    expect(urlDeErrorDeCarga(new TypeError('error loading dynamically imported module: https://x.app/assets/ResumenPanel-1.js'))).toBe('https://x.app/assets/ResumenPanel-1.js');
    expect(urlDeErrorDeCarga(new TypeError('Importing a module script failed.'))).toBeNull();
  });

  it('el reintento pide el archivo con otra URL para saltarse el fallo guardado por el navegador', () => {
    expect(conConsulta('https://x.app/assets/SuenosPanel-1.js', 1)).toBe('https://x.app/assets/SuenosPanel-1.js?reintento=1');
    expect(conConsulta('https://x.app/assets/SuenosPanel-1.js?reintento=1', 2)).toBe('https://x.app/assets/SuenosPanel-1.js?reintento=2');
  });

  it('solo un 404/410 cuenta como archivo inexistente; un fallo de red o 503 no', async () => {
    const f = vi.fn();
    (globalThis as any).fetch = f;
    f.mockResolvedValueOnce({ status: 404 });
    expect(await archivoNoExiste('https://x.app/assets/a.js?reintento=1')).toBe(true);
    expect(f.mock.calls[0][0]).toBe('https://x.app/assets/a.js');
    f.mockResolvedValueOnce({ status: 503 });
    expect(await archivoNoExiste('https://x.app/assets/a.js')).toBe(false);
    f.mockResolvedValueOnce({ status: 200 });
    expect(await archivoNoExiste('https://x.app/assets/a.js')).toBe(false);
    f.mockRejectedValueOnce(new Error('offline'));
    expect(await archivoNoExiste('https://x.app/assets/a.js')).toBe(false);
    expect(await archivoNoExiste(null)).toBe(false);
    f.mockResolvedValueOnce({ status: 200, headers: { get: () => 'text/html' } });
    expect(await archivoNoExiste('https://x.app/assets/a.js')).toBe(true);
    f.mockResolvedValueOnce({ status: 200, headers: { get: () => 'application/javascript' } });
    expect(await archivoNoExiste('https://x.app/assets/a.js')).toBe(false);
  });

  it('la pestaña guardada antes de recargar se recupera una sola vez y solo si es válida', () => {
    const datos = new Map<string, string>();
    (globalThis as any).sessionStorage = { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => datos.set(k, v), removeItem: (k: string) => datos.delete(k) };
    expect(tomarPestanaTrasRecarga(['finance', 'cloud'])).toBeNull();
    guardarPestanaParaRecarga('cloud');
    expect(tomarPestanaTrasRecarga(['finance', 'cloud'])).toBe('cloud');
    expect(tomarPestanaTrasRecarga(['finance', 'cloud'])).toBeNull();
    guardarPestanaParaRecarga('otra');
    expect(tomarPestanaTrasRecarga(['finance', 'cloud'])).toBeNull();
  });

  it('el primer «Reintentar» no recarga la página; la recarga solo ocurre desde el segundo y si el archivo da 404', () => {
    const c = fs.readFileSync('src/cargaDiferida.tsx', 'utf8');
    expect(c).toContain("if (fallos >= 2 && typeof props.recargarSiNoExiste === 'function')");
    expect(c).not.toContain('esErrorDeChunkViejo(this.state.error)');
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain("tomarPestanaTrasRecarga(['finance', 'cloud'])");
    expect(typeof crearCargaDiferida).toBe('function');
  });
});

describe('retest UX de 360893e', () => {
  it('N1: los esqueletos diferidos tienen el margen de 20 px de las pantallas', () => {
    const e = fs.readFileSync('src/components/EsqueletoPestana.tsx', 'utf8');
    expect(e.match(/<div className="p-5">/g)).toHaveLength(2);
  });

  it('N2 y N6: el aviso tiene margen de 20 px y el botón muestra el foco con teclado', () => {
    const c = fs.readFileSync('src/cargaDiferida.tsx', 'utf8');
    expect(c).toContain('className="mx-5 mt-5');
    expect(c).toContain('focus-visible:ring-4');
  });

  it('N3: no se precarga con ahorro de datos ni en 2G', async () => {
    const { convienePrecargar } = await import('../../src/cargaDiferida');
    expect(convienePrecargar({})).toBe(true);
    expect(convienePrecargar({ connection: { saveData: false, effectiveType: '4g' } })).toBe(true);
    expect(convienePrecargar({ connection: { saveData: true, effectiveType: '4g' } })).toBe(false);
    expect(convienePrecargar({ connection: { effectiveType: '2g' } })).toBe(false);
    expect(convienePrecargar({ connection: { effectiveType: 'slow-2g' } })).toBe(false);
    expect(convienePrecargar({ connection: { effectiveType: '3g' } })).toBe(true);
  });

  it('N5: distingue errores de descarga de otros errores al mostrar la pantalla', async () => {
    const { esErrorDeCargaDeCodigo } = await import('../../src/cargaDiferida');
    expect(esErrorDeCargaDeCodigo(new TypeError('Failed to fetch dynamically imported module: https://x/assets/SuenosPanel-a.js'))).toBe(true);
    expect(esErrorDeCargaDeCodigo(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(esErrorDeCargaDeCodigo(new Error('Tiempo de carga agotado (timeout) al descargar la pantalla'))).toBe(true);
    expect(esErrorDeCargaDeCodigo(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    const c = fs.readFileSync('src/cargaDiferida.tsx', 'utf8');
    expect(c).toContain('Algo salió mal al mostrar esta pantalla.');
    expect(c).toContain('Something went wrong showing this screen.');
  });

  it('N7: una descarga que no termina falla a los 15 s', async () => {
    const { conLimiteDeTiempo, TIEMPO_MAX_CARGA_MS } = await import('../../src/cargaDiferida');
    expect(TIEMPO_MAX_CARGA_MS).toBe(15000);
    vi.useFakeTimers();
    const colgada = conLimiteDeTiempo(new Promise(() => {}));
    const resultado = colgada.then(() => 'ok', (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(15000);
    expect(await resultado).toMatch(/timeout/);
    expect(await conLimiteDeTiempo(Promise.resolve(7))).toBe(7);
    vi.useRealTimers();
  });
});
