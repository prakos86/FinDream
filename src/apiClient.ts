import { auth } from './firebase';

/**
 * fetch() para las rutas /api/* que agrega el ID token de Firebase del usuario
 * en `Authorization: Bearer <token>`. El backend rechaza peticiones sin token valido.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const user = auth.currentUser;
  if (user && !user.isAnonymous) {
    try {
      const token = await user.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    } catch (e) {
      console.warn('[apiFetch] No se pudo obtener el ID token', e);
    }
  }
  return fetch(input, { ...init, headers });
}
