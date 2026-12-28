import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  borrarMisDatos,
  confirmacionValida,
  eliminarMiCuenta,
  llavesLocalesDeLaApp,
  mensajeErrorCuenta,
  proveedorPrincipal,
  rutasDatosUsuario,
} from '../../src/cuenta';
import { ZonaCuenta } from '../../src/components/ZonaCuenta';

const deps = () => {
  const orden: string[] = [];
  return {
    orden,
    uid: 'u1',
    detenerSincronizacion: vi.fn(() => { orden.push('detener'); }),
    borrarDocumento: vi.fn(async (r: string[]) => { orden.push('borrar:' + r.join('/')); }),
    darDeBajaPush: vi.fn(async () => { orden.push('push'); }),
    limpiarLocal: vi.fn(() => { orden.push('local'); }),
    reautenticar: vi.fn(async () => { orden.push('reauth'); }),
    borrarUsuarioAuth: vi.fn(async () => { orden.push('auth'); }),
    borrarEnServidor: undefined as undefined | ((modo: 'datos' | 'cuenta') => Promise<void>),
  };
};

describe('cuenta: borrar datos / eliminar cuenta', () => {
  it('confirma solo con la palabra ELIMINAR (sin importar mayúsculas ni espacios)', () => {
    expect(confirmacionValida('ELIMINAR')).toBe(true);
    expect(confirmacionValida('  eliminar ')).toBe(true);
    expect(confirmacionValida('eliminarr')).toBe(false);
    expect(confirmacionValida('')).toBe(false);
  });

  it('borra los documentos de ambos países y el principal', () => {
    expect(rutasDatosUsuario('abc')).toEqual([
      ['users', 'abc', 'paises', 'CO'],
      ['users', 'abc', 'paises', 'CL'],
      ['users', 'abc'],
    ]);
  });

  it('solo limpia llaves locales de la app', () => {
    expect(llavesLocalesDeLaApp(['finanza_user_profile_v2', 'findream_onboarding_done', 'otra_app', 'firebase:authUser']))
      .toEqual(['finanza_user_profile_v2', 'findream_onboarding_done']);
  });

  it('detecta el proveedor de acceso', () => {
    expect(proveedorPrincipal(['password'])).toBe('password');
    expect(proveedorPrincipal(['google.com'])).toBe('google');
    expect(proveedorPrincipal(['google.com', 'password'])).toBe('password');
    expect(proveedorPrincipal([])).toBe('otro');
  });

  it('borrar mis datos: detiene la sincronización antes de borrar y no toca Auth', async () => {
    const d = deps();
    expect(await borrarMisDatos(d)).toEqual({ ok: true });
    expect(d.orden).toEqual(['detener', 'borrar:users/u1/paises/CO', 'borrar:users/u1/paises/CL', 'borrar:users/u1', 'push', 'local']);
    expect(d.borrarUsuarioAuth).not.toHaveBeenCalled();
  });

  it('borrar mis datos: si falla Firestore no limpia nada local', async () => {
    const d = deps();
    d.borrarDocumento.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'permission-denied' }));
    expect(await borrarMisDatos(d)).toEqual({ ok: false, motivo: 'datos', codigo: 'permission-denied' });
    expect(d.limpiarLocal).not.toHaveBeenCalled();
  });

  it('eliminar cuenta: reautentica primero, luego datos y al final el usuario de Auth', async () => {
    const d = deps();
    expect(await eliminarMiCuenta(d)).toEqual({ ok: true });
    expect(d.orden[0]).toBe('reauth');
    expect(d.orden[d.orden.length - 1]).toBe('auth');
  });

  it('eliminar cuenta: si la reautenticación falla no borra nada', async () => {
    const d = deps();
    d.reautenticar.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/wrong-password' }));
    const r = await eliminarMiCuenta(d);
    expect(r).toEqual({ ok: false, motivo: 'reautenticacion', codigo: 'auth/wrong-password' });
    expect(d.borrarDocumento).not.toHaveBeenCalled();
    expect(d.detenerSincronizacion).not.toHaveBeenCalled();
    expect(mensajeErrorCuenta(r, 'ES')).toBe('La contraseña no es correcta.');
  });

  it('eliminar cuenta: informa si Auth falla después de borrar los datos', async () => {
    const d = deps();
    d.borrarUsuarioAuth.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/requires-recent-login' }));
    const r = await eliminarMiCuenta(d);
    expect(r).toMatchObject({ ok: false, motivo: 'auth' });
    expect(mensajeErrorCuenta(r, 'ES')).toMatch(/datos se borraron/);
  });

  it('la sección se muestra en Mi Cuenta con ambos botones', () => {
    const html = renderToStaticMarkup(React.createElement(ZonaCuenta, {
      selectedLanguage: 'ES', detenerSincronizacion: () => {}, onTerminado: () => {}, proveedorInicial: 'password',
    }));
    expect(html).toContain('Privacidad y datos');
    expect(html).toContain('Borrar mis datos');
    expect(html).toContain('Eliminar mi cuenta');
    expect(html).toContain('Términos y Condiciones');
    expect(html).toContain('Política de Privacidad');
    expect(html).toContain('privacidad@findream.app');
  });

  it('distingue error de servidor y fallo de red al borrar', async () => {
    const red = deps();
    red.borrarEnServidor = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    const rRed = await borrarMisDatos(red);
    expect(rRed).toMatchObject({ ok: false, motivo: 'datos' });
    expect(mensajeErrorCuenta(rRed, 'ES')).toMatch(/conexión/);

    const servidor = deps();
    servidor.borrarEnServidor = vi.fn(async () => { throw Object.assign(new Error('x'), { code: 'borrado_no_disponible' }); });
    const rSrv = await borrarMisDatos(servidor);
    expect(rSrv).toMatchObject({ ok: false, motivo: 'servidor' });
    expect(mensajeErrorCuenta(rSrv, 'ES')).toBe('No pudimos completar el borrado en este momento. Inténtalo más tarde o escribe a privacidad@findream.app.');
    expect(mensajeErrorCuenta(rSrv, 'EN')).toBe('We couldn\'t complete the deletion right now. Please try again later or email privacidad@findream.app.');
  });
});
