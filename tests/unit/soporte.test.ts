import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MAX_DESCRIPCION,
  LIMITE_DIARIO_REPORTES,
  armarSolicitud,
  descripcionValida,
  enviarReporte,
  versionApp,
} from '../../src/soporte';
import { textosSoporte } from '../../src/soporteTextos';
import { MensajeErrorReporte, ReportarProblema } from '../../src/components/ReportarProblema';
import { pantallaReporte } from '../../src/navegacion';
import { checkRateLimit } from '../../api/_lib/security';
import {
  _vaciarMemoriaSoporte,
  construirDocumento,
  fechaBogotaIso,
  generarIdReporte,
  limpiarTexto,
  payloadWebhook,
  procesarReporte,
  reenviarAWebhook,
  validarSolicitud,
  type AlmacenSoporte,
  type DepsSoporte,
  type DocReporte,
} from '../../api/_lib/soporte/logica';

const h = React.createElement;
const AHORA = new Date('2026-12-14T14:46:00Z'); // 09:46 en Bogotá
const bueno = { tipo: 'error', descripcion: 'No me carga el balance', pantalla: 'finance', idioma: 'ES', version: 'abc1234', pais: 'CO', contactoPorCorreo: false };

const depsDe = (extra: Partial<DepsSoporte> = {}): DepsSoporte & { guardados: DocReporte[]; llamadasFetch: any[] } => {
  const guardados: DocReporte[] = [];
  const llamadasFetch: any[] = [];
  const conteo = new Map<string, number>();
  const almacen: AlmacenSoporte = {
    guardar: async (doc, fechaDia, limite) => {
      const k = doc.uid + fechaDia;
      const usado = conteo.get(k) ?? 0;
      if (usado >= limite) return { ok: false, usado };
      conteo.set(k, usado + 1);
      guardados.push(doc);
      return { ok: true, usado: usado + 1 };
    },
    marcarReenvio: async () => {},
  };
  let i = 0;
  return {
    guardados,
    llamadasFetch,
    almacen: async () => almacen,
    ahora: () => AHORA,
    env: {},
    fetch: async (url, init) => { llamadasFetch.push({ url, init }); return { status: 200 }; },
    generarId: () => `SOP-TEST000${++i}`,
    ...extra,
  };
};

describe('validarSolicitud', () => {
  it('acepta un reporte válido y devuelve solo los campos conocidos', () => {
    const r = validarSolicitud({ ...bueno, uid: 'otro', correo: 'x@y.z', saldo: 1000 });
    expect(r).toEqual({ ok: true, datos: { tipo: 'error', descripcion: 'No me carga el balance', contactoPorCorreo: false, pantalla: 'finance', idioma: 'ES', version: 'abc1234', pais: 'CO' } });
  });

  it('rechaza cuerpo que no es objeto, tipo desconocido y descripción vacía o que no es texto', () => {
    expect(validarSolicitud(null)).toMatchObject({ ok: false, code: 'cuerpo_invalido' });
    expect(validarSolicitud('hola')).toMatchObject({ ok: false, code: 'cuerpo_invalido' });
    expect(validarSolicitud([bueno])).toMatchObject({ ok: false, code: 'cuerpo_invalido' });
    expect(validarSolicitud({ ...bueno, tipo: 'otro' })).toMatchObject({ ok: false, code: 'tipo_invalido' });
    expect(validarSolicitud({ ...bueno, tipo: undefined })).toMatchObject({ ok: false, code: 'tipo_invalido' });
    expect(validarSolicitud({ ...bueno, descripcion: '   \n ' })).toMatchObject({ ok: false, code: 'descripcion_vacia' });
    expect(validarSolicitud({ ...bueno, descripcion: 123 })).toMatchObject({ ok: false, code: 'descripcion_vacia' });
    expect(validarSolicitud({ ...bueno, descripcion: '<b></b>' })).toMatchObject({ ok: false, code: 'descripcion_vacia' });
  });

  it('el máximo son 2000 caracteres: 2000 pasan y 2001 se rechazan (no se cortan en silencio)', () => {
    expect(validarSolicitud({ ...bueno, descripcion: 'a'.repeat(MAX_DESCRIPCION) }).ok).toBe(true);
    const r = validarSolicitud({ ...bueno, descripcion: 'a'.repeat(MAX_DESCRIPCION + 1) });
    expect(r).toMatchObject({ ok: false, code: 'descripcion_larga' });
    // los emojis cuentan como un carácter
    expect(validarSolicitud({ ...bueno, descripcion: '😀'.repeat(MAX_DESCRIPCION) }).ok).toBe(true);
  });

  it('el contexto inválido no hace fallar el reporte: se reemplaza por un valor neutro', () => {
    const r = validarSolicitud({ ...bueno, pantalla: '<script>x</script>', version: 'a b;c', idioma: 'FR', pais: 'AR', contactoPorCorreo: 'si' });
    expect(r).toMatchObject({ ok: true, datos: { pantalla: 'desconocida', version: 'desconocida', idioma: 'ES', pais: 'CO', contactoPorCorreo: false } });
  });
});

describe('limpiarTexto', () => {
  it('quita etiquetas HTML, scripts y caracteres de control, y ordena los espacios', () => {
    expect(limpiarTexto('Hola <b>mundo</b><script>alert(1)</script>!', 100)).toBe('Hola mundo!');
    expect(limpiarTexto('a\u0000b\u0007c\u200Bd', 100)).toBe('abcd');
    expect(limpiarTexto('uno\r\n\r\n\r\n\r\ndos   \ny', 100)).toBe('uno\n\ndos\ny');
    expect(limpiarTexto('1 < 2 y 3 > 2', 100)).toBe('1 < 2 y 3 > 2');
    expect(limpiarTexto('si a <b entonces no abre', 100)).toBe('si a <b entonces no abre');
    expect(limpiarTexto(42, 100)).toBe('');
  });
  it('corta por caracteres, no por unidades UTF-16', () => {
    expect(Array.from(limpiarTexto('😀'.repeat(10), 4))).toHaveLength(4);
  });
});

describe('documento', () => {
  it('uid siempre; correo solo con la casilla marcada y tomado de la sesión', () => {
    const datos = (c: boolean) => (validarSolicitud({ ...bueno, contactoPorCorreo: c }) as any).datos;
    const sin = construirDocumento(datos(false), { uid: 'u1', email: 'a@b.co' }, { id: 'SOP-1', ahora: AHORA, agente: 'UA' });
    const con = construirDocumento(datos(true), { uid: 'u1', email: 'a@b.co' }, { id: 'SOP-1', ahora: AHORA, agente: 'UA' });
    const sinCorreo = construirDocumento(datos(true), { uid: 'u1' }, { id: 'SOP-1', ahora: AHORA, agente: 'UA' });
    expect(sin.uid).toBe('u1');
    expect(sin.contacto).toBeNull();
    expect(con.contacto).toBe('a@b.co');
    expect(sinCorreo.contacto).toBeNull();
    expect(JSON.stringify(sin)).not.toContain('a@b.co');
  });

  it('fecha en hora de Bogotá, moneda del país y user agent limpio y corto', () => {
    expect(fechaBogotaIso(AHORA)).toBe('2026-12-14T09:46:00-05:00');
    expect(fechaBogotaIso(new Date('2026-12-15T04:59:59Z'))).toBe('2026-12-14T23:59:59-05:00');
    const d = (validarSolicitud({ ...bueno, pais: 'CL' }) as any).datos;
    const doc = construirDocumento(d, { uid: 'u1' }, { id: 'SOP-1', ahora: AHORA, agente: 'Mozilla\n<b>x</b>' + 'a'.repeat(500) });
    expect(doc.moneda).toBe('CLP');
    expect(doc.agente.length).toBeLessThanOrEqual(300);
    expect(doc.agente).not.toContain('<');
    expect(doc.agente).not.toContain('\n');
    expect(doc.fecha).toBe('2026-12-14T09:46:00-05:00');
  });

  it('los ids son SOP-XXXXXXXX sin caracteres ambiguos y no se repiten', () => {
    const ids = new Set(Array.from({ length: 200 }, generarIdReporte));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^SOP-[A-HJKMNP-Z2-9]{8}$/);
  });
});

describe('procesarReporte: límite diario', () => {
  beforeEach(() => _vaciarMemoriaSoporte());

  it('guarda 5 y el sexto recibe 429 con mensaje en ES y EN; otro usuario no se ve afectado', async () => {
    const deps = depsDe();
    for (let i = 0; i < LIMITE_DIARIO_REPORTES; i++) {
      const r = await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ ok: true });
    }
    const sexto = await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
    expect(sexto.status).toBe(429);
    expect(sexto.body).toMatchObject({ ok: false, code: 'limite_diario', limite: 5 });
    expect((sexto.body.mensaje as any).ES).toContain('Podrás enviar otro mañana');
    expect((sexto.body.mensaje as any).EN).toContain('tomorrow');
    expect(deps.guardados).toHaveLength(5);
    expect((await procesarReporte(deps, { uid: 'u2' }, bueno, 'UA')).status).toBe(200);
  });

  it('un reporte rechazado por el límite no se reenvía al webhook', async () => {
    const deps = depsDe({ env: { SOPORTE_WEBHOOK_URL: 'https://h.example.com/x', SOPORTE_WEBHOOK_SECRET: 'sec-1234' } });
    for (let i = 0; i < 5; i++) await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
    expect(deps.llamadasFetch).toHaveLength(5);
    await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
    expect(deps.llamadasFetch).toHaveLength(5);
  });

  it('cuerpo inválido: 400 y no guarda ni reenvía', async () => {
    const deps = depsDe({ env: { SOPORTE_WEBHOOK_URL: 'https://h.example.com/x', SOPORTE_WEBHOOK_SECRET: 'sec-1234' } });
    const r = await procesarReporte(deps, { uid: 'u1' }, { ...bueno, descripcion: '' }, 'UA');
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ ok: false, code: 'descripcion_vacia' });
    expect(deps.guardados).toHaveLength(0);
    expect(deps.llamadasFetch).toHaveLength(0);
  });

  it('sin credenciales de Firestore (preview) usa el respaldo en memoria: responde 200 y aplica el mismo límite', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const deps = depsDe({ almacen: async () => null });
    for (let i = 0; i < 5; i++) expect((await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA')).status).toBe(200);
    expect((await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA')).status).toBe(429);
    expect(aviso).toHaveBeenCalled();
  });

  it('si Firestore falla responde 503 (el usuario puede reintentar) y no reenvía', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const deps = depsDe({
      almacen: async () => ({ guardar: async () => { throw new Error('boom'); }, marcarReenvio: async () => {} }),
      env: { SOPORTE_WEBHOOK_URL: 'https://h.example.com/x', SOPORTE_WEBHOOK_SECRET: 'sec-1234' },
    });
    const r = await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ code: 'soporte_no_disponible' });
    expect(deps.llamadasFetch).toHaveLength(0);
  });
});

describe('reenvío al webhook', () => {
  const doc = (): DocReporte => construirDocumento((validarSolicitud({ ...bueno, contactoPorCorreo: true }) as any).datos, { uid: 'u1', email: 'a@b.co' }, { id: 'SOP-1', ahora: AHORA, agente: 'UA' });
  const ENV = { SOPORTE_WEBHOOK_URL: 'https://hooks.example.com/soporte?t=tok-9999', SOPORTE_WEBHOOK_SECRET: 'super-secreto-ABCD' };
  let log: ReturnType<typeof vi.spyOn>[];
  beforeEach(() => { log = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')].map(s => s.mockImplementation(() => {})); });
  afterEach(() => { vi.useRealTimers(); });
  const todoElLog = () => log.map(s => JSON.stringify(s.mock.calls)).join('\n');

  it('envía el JSON acordado con Authorization: Bearer <secreto>', async () => {
    const fetchFn = vi.fn(async (_u: string, _i: any) => ({ status: 200 }));
    expect(await reenviarAWebhook(doc(), ENV, fetchFn)).toBe('ok');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(ENV.SOPORTE_WEBHOOK_URL);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer super-secreto-ABCD');
    expect(init.headers['Content-Type']).toBe('application/json');
    const cuerpo = JSON.parse(init.body);
    expect(cuerpo).toMatchObject({
      id: 'SOP-1', tipo: 'error', descripcion: 'No me carga el balance', pantalla: 'finance', idioma: 'ES', version: 'abc1234',
      pais: 'CO', fecha: '2026-12-14T09:46:00-05:00', contacto: 'a@b.co', uid: 'u1',
    });
    for (const k of ['id', 'tipo', 'descripcion', 'pantalla', 'idioma', 'version', 'pais', 'fecha', 'contacto', 'uid']) expect(cuerpo).toHaveProperty(k);
  });

  it('sin la casilla de contacto, contacto es null (pero uid va siempre)', () => {
    const d = construirDocumento((validarSolicitud(bueno) as any).datos, { uid: 'u1', email: 'a@b.co' }, { id: 'SOP-2', ahora: AHORA, agente: 'UA' });
    const p = payloadWebhook(d);
    expect(p.contacto).toBeNull();
    expect(p.uid).toBe('u1');
    expect(JSON.stringify(p)).not.toContain('a@b.co');
  });

  it('si falta la URL o el secreto, lo omite en silencio (solo un log) y no llama a fetch', async () => {
    const fetchFn = vi.fn(async () => ({ status: 200 }));
    expect(await reenviarAWebhook(doc(), {}, fetchFn)).toBe('omitido');
    expect(await reenviarAWebhook(doc(), { SOPORTE_WEBHOOK_URL: ENV.SOPORTE_WEBHOOK_URL }, fetchFn)).toBe('omitido');
    expect(await reenviarAWebhook(doc(), { SOPORTE_WEBHOOK_SECRET: ENV.SOPORTE_WEBHOOK_SECRET }, fetchFn)).toBe('omitido');
    expect(await reenviarAWebhook(doc(), { SOPORTE_WEBHOOK_URL: '  ', SOPORTE_WEBHOOK_SECRET: ' ' }, fetchFn)).toBe('omitido');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('solo https (o http en localhost); otra cosa se omite', async () => {
    const fetchFn = vi.fn(async () => ({ status: 200 }));
    for (const u of ['http://hooks.example.com/x', 'ftp://x.com', 'no es url', 'javascript:alert(1)']) {
      expect(await reenviarAWebhook(doc(), { ...ENV, SOPORTE_WEBHOOK_URL: u }, fetchFn)).toBe('omitido');
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await reenviarAWebhook(doc(), { ...ENV, SOPORTE_WEBHOOK_URL: 'http://localhost:8787/hook' }, fetchFn)).toBe('ok');
  });

  it('un webhook que responde 500, que rechaza o que se cuelga NO hace fallar la petición del usuario', async () => {
    for (const fetchFn of [
      async () => ({ status: 500 }),
      async () => ({ status: 302 }),
      async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); },
    ]) {
      const deps = depsDe({ env: ENV, fetch: fetchFn as any });
      const r = await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ ok: true });
      expect(deps.guardados).toHaveLength(1);
    }
    // se cuelga: el tiempo límite lo corta
    vi.useFakeTimers();
    const colgado = (_u: string, init: any) => new Promise<{ status: number }>((_res, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    const p = reenviarAWebhook(doc(), ENV, colgado, 5000);
    await vi.advanceTimersByTimeAsync(5001);
    expect(await p).toBe('fallo');
  });

  it('anota el resultado del reenvío en el documento y un fallo al anotar tampoco rompe nada', async () => {
    const marcas: any[] = [];
    const almacen: AlmacenSoporte = {
      guardar: async () => ({ ok: true, usado: 1 }),
      marcarReenvio: async (id, estado) => { marcas.push([id, estado]); throw new Error('no se pudo'); },
    };
    const deps = depsDe({ almacen: async () => almacen, env: ENV, fetch: async () => ({ status: 503 }) });
    const r = await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA');
    expect(r.status).toBe(200);
    expect(marcas).toEqual([['SOP-TEST0001', 'fallo']]);
  });

  it('nunca escribe el secreto ni la URL (con su token) en los logs, ni en éxito ni en error', async () => {
    await reenviarAWebhook(doc(), ENV, async () => ({ status: 200 }));
    await reenviarAWebhook(doc(), ENV, async () => ({ status: 500 }));
    await reenviarAWebhook(doc(), ENV, async () => { throw new Error('falló ' + ENV.SOPORTE_WEBHOOK_URL + ' ' + ENV.SOPORTE_WEBHOOK_SECRET); });
    await reenviarAWebhook(doc(), { ...ENV, SOPORTE_WEBHOOK_URL: 'http://malo.example.com/?t=tok-9999' }, async () => ({ status: 200 }));
    const texto = todoElLog();
    expect(texto).not.toContain('super-secreto-ABCD');
    expect(texto).not.toContain('tok-9999');
    expect(texto).not.toContain('hooks.example.com');
    expect(texto).toContain('[soporte]');
  });
});

describe('cliente: solicitud y envío', () => {
  it('solo adjunta contexto técnico: nada de movimientos, saldos, montos ni tokens', () => {
    const s = armarSolicitud({ tipo: 'duda', descripcion: '  Hola  ', contactoPorCorreo: true, pantalla: 'finance', idioma: 'EN', pais: 'CL', version: 'abc1234' });
    expect(Object.keys(s).sort()).toEqual(['contactoPorCorreo', 'descripcion', 'idioma', 'pais', 'pantalla', 'tipo', 'version']);
    expect(s).toMatchObject({ descripcion: 'Hola', idioma: 'EN', pais: 'CL', contactoPorCorreo: true });
    expect(versionApp()).toBe('dev');
  });

  it('descripcionValida: no vacía y hasta 2000 caracteres', () => {
    expect(descripcionValida('')).toBe(false);
    expect(descripcionValida('   ')).toBe(false);
    expect(descripcionValida('a'.repeat(2000))).toBe(true);
    expect(descripcionValida('a'.repeat(2001))).toBe(false);
  });

  it('enviarReporte traduce las respuestas del servidor y nunca lanza', async () => {
    const s = armarSolicitud({ tipo: 'error', descripcion: 'x', contactoPorCorreo: false, pantalla: 'finance', idioma: 'ES', pais: 'CO' });
    const con = (status: number) => enviarReporte(async () => new Response('{}', { status }), s);
    expect(await con(200)).toEqual({ ok: true });
    expect(await con(401)).toEqual({ ok: false, error: 'SIN_SESION' });
    expect(await con(429)).toEqual({ ok: false, error: 'LIMITE' });
    expect(await con(400)).toEqual({ ok: false, error: 'DATOS' });
    expect(await con(503)).toEqual({ ok: false, error: 'NO_DISPONIBLE' });
    expect(await con(500)).toEqual({ ok: false, error: 'NO_DISPONIBLE' });
    expect(await enviarReporte(async () => { throw new TypeError('Failed to fetch'); }, s)).toEqual({ ok: false, error: 'RED' });
  });

  it('envía POST a /api/soporte/reportar con el cuerpo JSON', async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit) => new Response('{}', { status: 200 }));
    const s = armarSolicitud({ tipo: 'sugerencia', descripcion: 'Más colores', contactoPorCorreo: false, pantalla: 'cloud', idioma: 'ES', pais: 'CO', version: 'abc1234' });
    await enviarReporte(f, s);
    expect(f.mock.calls[0][0]).toBe('/api/soporte/reportar');
    expect(f.mock.calls[0][1]?.method).toBe('POST');
    expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual(s);
  });
});

describe('textos y pantalla', () => {
  const html = (idioma: 'ES' | 'EN', abierto = true) =>
    renderToStaticMarkup(h(ReportarProblema, { idioma, pais: 'CO', pantalla: 'finance', abiertoInicial: abierto }));

  it('cerrado solo muestra la entrada «Reportar un problema» / «Report a problem»', () => {
    expect(html('ES', false)).toContain('Reportar un problema');
    expect(html('ES', false)).not.toContain('<form');
    expect(html('EN', false)).toContain('Report a problem');
    expect(html('ES', false)).toContain('aria-expanded="false"');
  });

  it('en español: tipos, descripción obligatoria (máx. 2000), casilla de correo y línea de privacidad', () => {
    const s = html('ES');
    for (const txt of ['Algo no funciona', 'Otra cosa', 'Sugerencia', 'Pueden contactarme por correo', '0/2000', 'No enviamos tus movimientos, saldos ni datos bancarios', 'Enviar reporte']) {
      expect(s, txt).toContain(txt);
    }
    expect(s).toContain('required');
    expect(s).toContain('type="checkbox"');
    expect(s).toContain('data-testid="reporte-privacidad"');
  });

  it('en inglés: mismos controles con textos en inglés y sin español', () => {
    const s = html('EN');
    for (const txt of ["Something isn&#x27;t working", 'Something else', 'Suggestion', 'You may contact me by email', "We don&#x27;t send your transactions, balances or bank details", 'Send report']) {
      expect(s, txt).toContain(txt);
    }
    expect(s).not.toContain('Algo no funciona');
    expect(s).not.toContain('Pueden contactarme');
  });

  it('mensajes de éxito exactos y todos los errores traducidos', () => {
    expect(textosSoporte('ES').exito).toBe('¡Gracias! Recibimos tu reporte y lo vamos a revisar.');
    expect(textosSoporte('EN').exito).toBe("Thank you! We received your report and we'll review it.");
    for (const idioma of ['ES', 'EN'] as const) {
      const t = textosSoporte(idioma);
      for (const e of ['SIN_SESION', 'LIMITE', 'DATOS', 'NO_DISPONIBLE', 'RED'] as const) expect(t.errores[e].length).toBeGreaterThan(10);
    }
    expect(textosSoporte('ES').errores.LIMITE).not.toBe(textosSoporte('EN').errores.LIMITE);
  });

  it('el botón de enviar está desactivado mientras no haya mensaje', () => {
    expect(html('ES')).toMatch(/<button type="submit" disabled=""/);
  });
});

describe('código fuente', () => {
  const leer = (...p: string[]) => readFileSync(join(__dirname, '..', '..', ...p), 'utf8');

  it('Mi Cuenta incluye «Reportar un problema» y App le pasa la pestaña actual', () => {
    expect(leer('src', 'components', 'ProfileModal.tsx')).toContain('<ReportarProblema');
    expect(leer('src', 'App.tsx')).toContain('pestanaActual={pantallaReporte(activeTab)}');
  });

  it('el formulario no importa datos financieros ni tokens', () => {
    const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const src = sinComentarios(leer('src', 'components', 'ReportarProblema.tsx') + leer('src', 'soporte.ts'));
    for (const palabra of ['transacciones', 'saldo', 'userProfile', 'getIdToken', 'localStorage']) expect(src, palabra).not.toContain(palabra);
  });

  it('el endpoint usa la guardia de sesión y no registra el secreto', () => {
    const ep = leer('api', 'soporte', 'reportar.ts');
    expect(ep).toContain('guardRequest');
    const logica = leer('api', '_lib', 'soporte', 'logica.ts');
    expect(logica).not.toMatch(/console\.\w+\([^)]*secreto/);
  });

  it('las reglas niegan soporte y soporteLimites a cualquier cliente', () => {
    const r = leer('firestore.rules');
    expect(r).toMatch(/match \/soporte\/\{reporteId\}\s*\{\s*allow read, write: if false;/);
    expect(r).toMatch(/match \/soporteLimites\/\{limiteId\}\s*\{\s*allow read, write: if false;/);
  });
});

describe('revisión QA/UX del PR #55', () => {
  const html = (idioma: 'ES' | 'EN', extra: Record<string, unknown> = {}) =>
    renderToStaticMarkup(h(ReportarProblema, { idioma, pais: 'CO', pantalla: 'finance/finance', abiertoInicial: true, ...extra }));

  it('título «Ayuda y comentarios» con la entrada «Reportar un problema» (y en inglés)', () => {
    const es = html('ES', { abiertoInicial: false });
    expect(es).toContain('Ayuda y comentarios');
    expect(es).toContain('Reportar un problema');
    const en = html('EN', { abiertoInicial: false });
    expect(en).toContain('Help &amp; feedback');
    expect(en).toContain('Report a problem');
  });

  it('el tipo interno sigue siendo «duda» (compatible con la API) pero se llama «Otra cosa» / «Something else»', () => {
    expect(textosSoporte('ES').tipos.duda).toBe('Otra cosa');
    expect(textosSoporte('EN').tipos.duda).toBe('Something else');
    expect(html('ES')).toContain('value="duda"');
    expect(html('ES')).not.toContain('Tengo una duda');
    expect(validarSolicitud({ ...bueno, tipo: 'duda' }).ok).toBe(true);
  });

  it('línea de privacidad exacta en ES y EN, a 12 px', () => {
    expect(textosSoporte('ES').privacidad).toBe('Enviamos tu mensaje, la pantalla en la que estabas, el idioma, el país, la versión de la app, el tipo de dispositivo y la fecha. El reporte queda asociado a tu cuenta. Tu correo solo se guarda si marcas la casilla de arriba. No enviamos tus movimientos, saldos ni datos bancarios. No escribas contraseñas ni datos de tarjetas.');
    expect(textosSoporte('EN').privacidad).toBe("We send your message, the screen you were on, the language, the country, the app version, your device type and the date. The report is linked to your account. Your email is only saved if you check the box above. We don't send your transactions, balances or bank details. Please don't type passwords or card numbers.");
    const s = html('ES');
    expect(s).toMatch(/data-testid="reporte-privacidad" class="text-xs [^"]*text-slate-700/);
    expect(s).not.toContain('text-[11px] font-medium text-slate-500');
  });

  it('el límite diario es un aviso neutro (role=status, gris) y el 503 sigue en rojo (role=alert)', () => {
    const lim = renderToStaticMarkup(h(MensajeErrorReporte, { idioma: 'ES', error: 'LIMITE' }));
    expect(lim).toContain('role="status"');
    expect(lim).toContain('bg-slate-50');
    expect(lim).not.toContain('rose');
    expect(lim).toContain('Podrás enviar otro mañana');
    const no = renderToStaticMarkup(h(MensajeErrorReporte, { idioma: 'EN', error: 'NO_DISPONIBLE' }));
    expect(no).toContain('role="alert"');
    expect(no).toContain('text-rose-700');
  });

  it('maxLength 2000 en el mensaje y explicación visible cuando está vacío (no solo el botón desactivado)', () => {
    const s = html('ES');
    expect(s).toContain('maxLength="2000"');
    expect(s).toContain('Escribe qué pasó para poder enviar el reporte.');
    expect(textosSoporte('ES').largo).toBe('Acorta tu mensaje a 2.000 caracteres.');
    expect(textosSoporte('EN').largo).toBe('Shorten your message to 2,000 characters.');
  });

  it('foco visible en los tipos y el éxito puede recibir el foco', () => {
    expect(html('ES')).toContain('has-[:focus-visible]:ring-2');
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'ReportarProblema.tsx'), 'utf8');
    expect(src).toMatch(/ref=\{exitoRef\} tabIndex=\{-1\} role="status"/);
    expect(src).toContain('exitoRef.current?.focus()');
  });

  it('invitado o sin sesión: lo explica de entrada y no muestra el formulario', () => {
    const s = html('ES', { conSesion: false });
    expect(s).toContain('Para reportar un problema, inicia sesión con tu cuenta.');
    expect(s).not.toContain('<form');
    expect(html('EN', { conSesion: false })).toContain('To report a problem, sign in to your account.');
  });

  it('«pantalla» = pestaña principal y sección de la última pantalla visitada antes de Mi Cuenta', () => {
    expect(pantallaReporte('finance')).toBe('finance/finance');
    expect(pantallaReporte('suscripciones')).toBe('finance/suscripciones');
    expect(pantallaReporte('cloud')).toBe('cloud/cloud');
    expect(pantallaReporte('insights')).toBe('insights/insights');
    expect(validarSolicitud({ ...bueno, pantalla: 'finance/suscripciones' })).toMatchObject({ ok: true, datos: { pantalla: 'finance/suscripciones' } });
    const app = readFileSync(join(__dirname, '..', '..', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('pestanaActual={pantallaReporte(activeTab)}');
    expect(app).toContain('conSesion={Boolean(planUid)}');
  });

  it('en Mi Cuenta el bloque va justo debajo de «¿Dudas sobre la app?» y antes de «Mis Bancos y Portafolio»', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'components', 'ProfileModal.tsx'), 'utf8');
    const finn = src.indexOf('id="soporte-ia-card"');
    const rep = src.indexOf('<ReportarProblema');
    const bancos = src.indexOf('Colombia fintech products registry');
    expect(finn).toBeGreaterThan(0);
    expect(rep).toBeGreaterThan(finn);
    expect(rep).toBeLessThan(bancos);
    expect(src.indexOf('<ReportarProblema', rep + 1)).toBe(-1);
  });

  it('freno por ráfagas: la clave soporte-reportar admite 10 en 10 minutos por usuario y la 11.ª no', () => {
    const k = 'soporte-reportar:rafaga-' + Math.random();
    for (let i = 0; i < 10; i++) expect(checkRateLimit(k, 10, 600_000).ok).toBe(true);
    const r = checkRateLimit(k, 10, 600_000);
    expect(r.ok).toBe(false);
    expect(r.retryAfterSec).toBeGreaterThan(0);
    expect(checkRateLimit('soporte-reportar:otro-' + Math.random(), 10, 600_000).ok).toBe(true);
  });

  it('límite diario por día de Bogotá (almacén determinista): 5 el 14 dic hasta las 23:59:59 Bogotá; a medianoche se reinicia', async () => {
    let ahora = new Date('2026-12-14T05:00:00Z'); // 00:00 Bogotá
    const deps = depsDe({ ahora: () => ahora });
    for (let i = 0; i < 5; i++) expect((await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA')).status).toBe(200);
    ahora = new Date('2026-12-15T04:59:59Z'); // 23:59:59 Bogotá, mismo día
    expect((await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA')).status).toBe(429);
    ahora = new Date('2026-12-15T05:00:00Z'); // medianoche Bogotá: día nuevo
    expect((await procesarReporte(deps, { uid: 'u1' }, bueno, 'UA')).status).toBe(200);
  });
});
