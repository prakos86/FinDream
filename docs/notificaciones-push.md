# Notificaciones push de presupuestos (servidor)

Estado: **código listo, apagado en producción hasta configurarlo**. Sin las variables de abajo:

- `/api/push/subscribe` y `/api/push/unsubscribe` responden `503 { deshabilitado: true }` (con token válido) y la app sigue solo con notificaciones locales.
- `/api/push/cron` responde `200 { ok: false, deshabilitado }` y no lee ni escribe nada.
- Sin `VITE_VAPID_PUBLIC_KEY` el navegador ni siquiera crea la suscripción.

## Cómo funciona

1. El usuario activa "Notificaciones de presupuesto" (tarjeta Presupuestos del mes). Además del permiso local, el navegador crea una suscripción Web Push con la llave pública VAPID y la app la registra en `/api/push/subscribe` (ID token de Firebase obligatorio).
2. El servidor guarda la suscripción con Firebase Admin en la colección de nivel superior `pushSuscripciones/{sha256(endpoint)}` → `{ uid, endpoint, keys, idioma, ocultarMontos, creadaEn, actualizadaEn }`. Los clientes no pueden leerla ni escribirla (regla "deny" por defecto; probado en `tests/rules`).
3. La app, cuando una alerta (80% / 100%) se dispara con la app en segundo plano y **no** pudo mostrar notificación local, la agrega con `arrayUnion` a `alertasPendientesPush` (junto a `alertasPresupuesto`, en `users/{uid}` o `users/{uid}/paises/{CO|CL}`).
4. El cron diario (`vercel.json`, `0 23 * * *` UTC = 6:00 p. m. Colombia / 8:00 p. m. Chile en verano) recorre los usuarios con suscripción y, **en una transacción por documento**:
   - entrega las pendientes que siguen vigentes (mismo mes, el presupuesto sigue en ese nivel);
   - avisa de cruces que la app nunca registró (`evaluarAlertasPresupuesto` con `alertasPresupuesto`);
   - registra todo en `alertasPresupuesto` y vacía `alertasPendientesPush`.
   Después envía con `web-push` (mismo texto `mensajeAlerta` y misma etiqueta que la notificación local). Suscripciones 404/410 se borran.
5. `public/sw.js` muestra el push (`push`) y al tocarlo abre Balance (`notificationclick`).

Coordinación (sin avisos dobles): lo que la app mostró (en pantalla o como notificación local) queda en `alertasPresupuesto` y el servidor no lo repite; lo que el servidor envía también queda ahí y la app no lo vuelve a mostrar. Si llegaran ambos, la misma etiqueta hace que el sistema muestre una sola.

## Pasos de producción (requieren aprobación)

1. **Cuenta de servicio de Google Cloud / Firebase** (proyecto de Firebase de FinDream):
   - Crear una cuenta de servicio dedicada, p. ej. `findream-push@<proyecto>.iam.gserviceaccount.com`.
   - Rol mínimo: **Cloud Datastore User** (`roles/datastore.user`): leer/escribir documentos de Firestore. No darle Owner/Editor ni "Firebase Admin".
   - Crear una llave JSON y cargarla en Vercel (no guardarla en el repo).
2. **Variables de entorno de Vercel (Production)**:
   | Variable | Tipo | Valor |
   |---|---|---|
   | `FIREBASE_SERVICE_ACCOUNT` | Sensitive | JSON de la llave (tal cual o en base64) |
   | `VAPID_PUBLIC_KEY` | Encrypted | llave pública VAPID |
   | `VITE_VAPID_PUBLIC_KEY` | Encrypted | la misma llave pública (se incrusta en el cliente al compilar) |
   | `VAPID_PRIVATE_KEY` | Sensitive | llave privada VAPID |
   | `VAPID_SUBJECT` | Encrypted | `mailto:prakos@gmail.com` |
   | `CRON_SECRET` | Sensitive | cadena aleatoria de 32+ caracteres (Vercel la manda en `Authorization: Bearer`) |
   Luego **redeploy** de producción (las `VITE_*` se leen en el build).
3. **Cron**: ya está en `vercel.json`. En el plan Hobby solo se permiten crons diarios (y se ejecutan en algún momento dentro de la hora indicada). Con Pro se podría pasar a cada hora (`0 * * * *`).

## Limitaciones

- En esta app todos los gastos se registran desde la app, así que la mayoría de alertas se avisan al instante con el aviso interno o la notificación local. El push del servidor cubre: alertas que no se pudieron mostrar (app en segundo plano sin notificaciones en ese dispositivo, p. ej. importación en el computador → aviso en el celular), cruces que la app no registró, y deja lista la base para avisos de servidor futuros.
- Con cron diario la entrega puede tardar hasta ~24 h.
- La app escribe `alertasPresupuesto` con `setDoc(merge)` (no transacción). Si coincide exactamente con el cron, en el peor caso se puede repetir una alerta una vez; la etiqueta común evita que se vean dos notificaciones iguales a la vez.
- `alertasPendientesPush` crece muy poco (máx. 2 claves por presupuesto y mes) y el cron la vacía para usuarios con push.
