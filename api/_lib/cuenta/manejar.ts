import type { VerifiedUser } from '../security.js';
import { procesarBorrado, sesionReciente, type AlmacenBorrado, type ModoBorrado } from './logica.js';
import { almacenBorradoDeEntorno } from './servicios.js';

export const esPedidoBorrado = (body: unknown): boolean =>
  Boolean(body && typeof body === 'object' && (body as any).action === 'borrarCuenta');

export const manejarBorrado = async (
  user: VerifiedUser,
  body: any,
  almacenFn: () => Promise<AlmacenBorrado | null> = almacenBorradoDeEntorno,
): Promise<{ status: number; body: Record<string, unknown> }> => {
  const modo: ModoBorrado | null = body?.modo === 'datos' || body?.modo === 'cuenta' ? body.modo : null;
  if (!modo) return { status: 400, body: { ok: false, error: 'modo invalido' } };

  if (modo === 'cuenta' && !sesionReciente(user.claims?.auth_time)) {
    return { status: 401, body: { ok: false, error: 'sesion_reciente_requerida' } };
  }

  const almacen = await almacenFn();
  if (!almacen) return { status: 503, body: { ok: false, error: 'borrado_no_disponible' } };

  const emailVerified = user.claims?.email_verified === true;
  const r = await procesarBorrado(almacen, {
    uid: user.uid,
    email: user.email,
    emailVerified,
    modo,
  });
  return { status: r.ok ? 200 : 207, body: { ok: r.ok, modo: r.modo, pendientes: r.pendientes } };
};
