# Notificaciones push de presupuestos (servidor)

Estado: **código listo, apagado en producción hasta configurarlo**. Sin las variables de abajo:

- `/api/push/subscribe` y `/api/push/unsubscribe` responden `503 { deshabilitado: true }` (con token válido) y la app sigue solo con notificaciones locales.
- `/api/push/cron` responde `200 { ok: false, deshabilitado }` y no lee ni escribe nada.
- Sin `VITE_VAPID_PUBLIC_KEY` el navegador ni siquiera crea la suscripción.

## Cómo funciona

1. El usuario activa "Notificaciones de presupuesto" (tarjeta Presupuestos del mes). Además del permiso local, el navegador crea una suscripción Web Push con la llave pública VAPID y la app la registra en `/api/push/subscribe` (ID token de Firebase obligatorio).
2. El servidor guarda la suscripción (cliente de Firestore de Google Cloud, no pasa por las reglas) en la colección de nivel superior `pushSuscripciones/{sha256(endpoint)}` → `{ uid, endpoint, keys, idioma, ocultarMontos, creadaEn, actualizadaEn }`. Los clientes no pueden leerla ni escribirla (regla "deny" por defecto; probado en `tests/rules`).
3. La app, cuando una alerta (80% / 100%) se dispara con la app en segundo plano y **no** pudo mostrar notificación local, la agrega con `arrayUnion` a `alertasPendientesPush` (junto a `alertasPresupuesto`, en `users/{uid}` o `users/{uid}/paises/{CO|CL}`).
4. El cron diario (`vercel.json`, `0 23 * * *` UTC = 6:00 p. m. Colombia / 8:00 p. m. Chile en verano) recorre los usuarios con suscripción y, **en una transacción por documento**:
   - entrega las pendientes que siguen vigentes (mismo mes, el presupuesto sigue en ese nivel);
   - avisa de cruces que la app nunca registró (`evaluarAlertasPresupuesto` con `alertasPresupuesto`);
   - registra todo en `alertasPresupuesto` y vacía `alertasPendientesPush`.
   Después envía con `web-push` (mismo texto `mensajeAlerta` y misma etiqueta que la notificación local). Suscripciones 404/410 se borran.
5. `public/sw.js` muestra el push (`push`) y al tocarlo abre Balance (`notificationclick`).

Coordinación (sin avisos dobles): lo que la app mostró (en pantalla o como notificación local) queda en `alertasPresupuesto` y el servidor no lo repite; lo que el servidor envía también queda ahí y la app no lo vuelve a mostrar. Si llegaran ambos, la misma etiqueta hace que el sistema muestre una sola.

## Pasos de producción (requieren aprobación): federación OIDC, sin llaves JSON

La política de la organización `iam.disableServiceAccountKeyCreation` impide crear llaves JSON, así que el servidor se autentica con **Vercel OIDC → Workload Identity Federation → suplantación de `findream-push@project-08353d86-fe8c-46ce-957.iam.gserviceaccount.com`** (rol único `roles/datastore.user`). `FIREBASE_SERVICE_ACCOUNT` (llave JSON) queda solo como alternativa; si están las dos configuraciones gana la federación.

Datos verificados del proyecto de Vercel (`fin-dream`, equipo `prakash-s-projects14`): OIDC está activo y el emisor es el **del equipo** (modo `team`). Token de Producción:

| Claim | Valor |
|---|---|
| `iss` | `https://oidc.vercel.com/prakash-s-projects14` |
| `aud` (por defecto) | `https://vercel.com/prakash-s-projects14` |
| `sub` | `owner:prakash-s-projects14:project:fin-dream:environment:production` |

### 1. Google Cloud (Consola → IAM y administración → Federación de identidades de cargas de trabajo)
1. APIs habilitadas en el proyecto: **IAM Service Account Credentials API** (`iamcredentials.googleapis.com`) y **Security Token Service API** (`sts.googleapis.com`), además de Firestore.
2. **Crear grupo (pool)**: nombre `Vercel`, ID `vercel`.
3. **Agregar proveedor** OpenID Connect: nombre `Vercel FinDream`, ID `vercel-findream`.
   - URL del emisor: `https://oidc.vercel.com/prakash-s-projects14`
   - Público (audiencias): *Audiencias permitidas* → `https://vercel.com/prakash-s-projects14`
   - Asignación de atributos: `google.subject` = `assertion.sub`
   - Condición de atributo (limita el proveedor a Producción de este proyecto):
     `assertion.sub == "owner:prakash-s-projects14:project:fin-dream:environment:production"`
4. **Permitir suplantar la cuenta de servicio**: IAM → Cuentas de servicio → `findream-push@…` → Permisos → *Otorgar acceso* con la entidad
   `principal://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/vercel/subject/owner:prakash-s-projects14:project:fin-dream:environment:production`
   y el rol **Usuario de identidad de carga de trabajo** (`roles/iam.workloadIdentityUser`). (No se da ningún otro rol a la entidad.)
5. `PROJECT_NUMBER` es el número (no el ID) del proyecto `project-08353d86-fe8c-46ce-957`: IAM → Configuración. Todo indica que es `210952224825` (coincide con `messagingSenderId` de Firebase); confírmalo en la consola.

### 2. Variables de entorno de Vercel (solo **Production**)
| Variable | Tipo | Valor |
|---|---|---|
| `GCP_PROJECT_NUMBER` | Plain | número del proyecto (probablemente `210952224825`) |
| `GCP_WORKLOAD_IDENTITY_POOL_ID` | Plain | `vercel` |
| `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID` | Plain | `vercel-findream` |
| `GCP_SERVICE_ACCOUNT_EMAIL` | Plain | `findream-push@project-08353d86-fe8c-46ce-957.iam.gserviceaccount.com` |
| `VAPID_PUBLIC_KEY` | Encrypted | llave pública VAPID |
| `VITE_VAPID_PUBLIC_KEY` | Encrypted | la misma llave pública (se incrusta en el cliente al compilar) |
| `VAPID_PRIVATE_KEY` | Sensitive | llave privada VAPID |
| `VAPID_SUBJECT` | Encrypted | `mailto:prakos@gmail.com` |
| `CRON_SECRET` | Sensitive | cadena aleatoria de 32+ caracteres |
| `GCP_OIDC_AUDIENCE` | opcional | solo si el proveedor se crea con *Audiencia predeterminada*: `https://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/vercel/providers/vercel-findream` (el token con audiencia personalizada siempre usa el emisor del equipo, que ya es el configurado) |

`FIREBASE_PROJECT_ID` ya existe en Producción (se usa como proyecto de Firestore). Después, **redeploy** de producción (las `VITE_*` se leen en el build).

### 3. Cron
Ya está en `vercel.json` (diario). En Hobby solo se permiten crons diarios; con Pro se podría pasar a cada hora (`0 * * * *`).

### Cómo verificar tras configurar
- `GET /api/push/cron` con `Authorization: Bearer <CRON_SECRET>` → `{ ok: true, usuarios, documentos, alertas, enviadas, ... }`. Si algo de la federación falla, el log de la función muestra el error de Google (`invalid_target` = proveedor/audiencia mal; `PERMISSION_DENIED`/`iam.serviceAccounts.getAccessToken` = falta `workloadIdentityUser` o la API IAM Credentials; `permission denied` en Firestore = falta `datastore.user`).
- Rotación: no hay secretos de Google que rotar (los tokens OIDC y de acceso son de corta duración).

## Limitaciones

- En esta app todos los gastos se registran desde la app, así que la mayoría de alertas se avisan al instante con el aviso interno o la notificación local. El push del servidor cubre: alertas que no se pudieron mostrar (app en segundo plano sin notificaciones en ese dispositivo, p. ej. importación en el computador → aviso en el celular), cruces que la app no registró, y deja lista la base para avisos de servidor futuros.
- Con cron diario la entrega puede tardar hasta ~24 h.
- La app escribe `alertasPresupuesto` con `setDoc(merge)` (no transacción). Si coincide exactamente con el cron, en el peor caso se puede repetir una alerta una vez; la etiqueta común evita que se vean dos notificaciones iguales a la vez.
- `alertasPendientesPush` crece muy poco (máx. 2 claves por presupuesto y mes) y el cron la vacía para usuarios con push.
