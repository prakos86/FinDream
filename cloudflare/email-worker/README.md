# Worker de correo de FinDream (carga automática desde el correo, Beta)

Recibe los avisos bancarios que cada usuario reenvía a su dirección personal `u-<token>@findream.app`, los lee con las
plantillas de la app (`src/correoBancos.ts`, sin IA) y deja el resultado en la bandeja «Por confirmar»
(`users/{uid}/correoPendientes`). No guarda el correo original.

**Estado:** construido y probado en local. **No está desplegado.** No desplegar sin la aprobación de Prakash.

## Qué hace con cada correo

1. Lee el destinatario del sobre. Si no tiene la forma `u-<token>@findream.app`, lo descarta.
2. Busca `correoTokens/{token}` para saber el usuario. Si no existe, lo descarta.
3. Lee `users/{uid}/correoConfig/ajustes`. Si la función está apagada, o el usuario generó otra dirección
   (el token guardado es distinto), lo descarta.
4. Si es la verificación de reenvío de Gmail (remitente de google.com y asunto de confirmación de reenvío), guarda solo
   el código y el enlace en `ajustes.verificacion`. La app los muestra en el asistente.
5. Comprueba `Authentication-Results` (o `ARC-Authentication-Results` si no viene). Acepta si DMARC = pass, o si hay
   DKIM = pass firmado por el dominio del remitente, o SPF = pass alineado. Si no, lo descarta. El reenvío suele romper
   SPF, por eso DKIM/DMARC son los que cuentan.
6. Lee el aviso con las plantillas:
   - **reconocido**: crea el pendiente con tipo, monto, moneda, descripción, fecha y marcas (pago de tarjeta,
     posible cuenta propia, monto en otra moneda).
   - **ignorado** (clave dinámica, inicio de sesión, extracto, cambio de cuotas): no crea nada.
   - **no reconocido**, si parece un aviso financiero: crea un pendiente `reconocido: false` («no reconocido», para
     ingresarlo a mano) y guarda un **formato candidato anonimizado** en `correoFormatos/{id}` (montos, fechas, horas,
     cuentas, documentos, correos, enlaces y nombres reemplazados por marcadores), con un contador `veces`.
     Prakash los revisa a mano; nada se convierte en plantilla automáticamente.
   - Si no parece financiero (boletines, publicidad), lo descarta.
7. El ID del pendiente es `m-<huella>` de la huella del usuario y el `Message-ID` (o del contenido si no hay). Se crea
   solo si no existe, así un reenvío repetido no duplica el pendiente.
8. Cada pendiente lleva `expiraEn` = recibido + 30 días. La app oculta los vencidos. Para borrarlos de verdad se puede
   activar una política TTL de Firestore sobre `expiraEn` en el grupo `correoPendientes` (configuración de producción,
   pendiente de aprobación).
9. Actualiza `ajustes.ultimoCorreoEn`.

Los registros (`console.log`) solo llevan el resultado y el motivo, sin direcciones ni contenido.

## Datos en Firestore

| Ruta | Quién escribe | Quién lee |
|---|---|---|
| `correoTokens/{token}` = `{ uid, creadoEn }` | El dueño lo crea desde la app; lo borra al regenerar o borrar sus datos | Solo el worker |
| `users/{uid}/correoConfig/ajustes` | El dueño: `activa`, `token`. El worker: `verificacion`, `ultimoCorreoEn` | El dueño |
| `users/{uid}/correoPendientes/{id}` | Solo el worker | El dueño (lee y borra) |
| `correoFormatos/{id}` | Solo el worker | Solo administración (consola de Firebase) |

## Desarrollo

```bash
cd cloudflare/email-worker
npm ci
npm run typecheck
npm test            # también corre desde la raíz con `npm test`
npm run build       # wrangler deploy --dry-run (no despliega)
```

## Despliegue (cuando Prakash lo apruebe)

Ya hecho para pruebas (17 dic 2026):
- Reglas de Firestore de esta rama desplegadas.
- TTL de 30 días sobre `correoPendientes.expiraEn` activado.
- Cuenta de servicio `findream-email-worker@project-08353d86-fe8c-46ce-957.iam.gserviceaccount.com` con `roles/datastore.user`.
- Federación de identidad (WIF) sin llaves: pool `cloudflare-email-worker`, proveedor OIDC `email-worker-oidc`
  (emisor `https://findream.app/oidc/email-worker`, JWKS público guardado en el proveedor, condición
  `assertion.sub == 'findream-email-worker'`), y `roles/iam.workloadIdentityUser` para ese sujeto sobre la cuenta de servicio.

**Sin llaves JSON:** la política de la organización (`iam.disableServiceAccountKeyCreation`) no permite crear llaves de
cuentas de servicio. Por eso el worker usa WIF: firma un JWT RS256 con su clave privada, lo cambia en STS por un token
federado y pide a IAM Credentials un token de `findream-email-worker` con permiso solo de Firestore.

Falta:

1. **Secreto del worker:** un solo secreto, `FIREBASE_WIF_CONFIG`, con el JSON
   `{ project_id, service_account_email, audience, issuer, key_id, subject, private_key }`.
   La configuración lista está fuera del repositorio, en la máquina de trabajo, con permisos 600.
   ```bash
   cd cloudflare/email-worker
   npx wrangler login                      # cuenta de Cloudflare de Prakash
   npx wrangler secret put FIREBASE_WIF_CONFIG < /ruta/findream-email-worker-wif-secret.json
   ```
   Si algún día existiera una llave JSON de cuenta de servicio, `FIREBASE_SERVICE_ACCOUNT` sigue funcionando como alternativa.
   El token se guarda en memoria y se renueva 60 s antes de vencer.
2. **Publicar el worker:** `npx wrangler deploy` (usa `wrangler.toml`, cuenta `75c91a73cbba8223e072b1332d1e76f3`).
   El worker no tiene URL pública: solo recibe correos.
3. **Email Routing en `findream.app`** (panel de Cloudflare > findream.app > Email > Email Routing):
   - Activar Email Routing. Cloudflare agrega los registros MX y TXT (SPF) del dominio. Si ya hay otros MX, revisarlos antes.
   - En Routing rules, editar la regla **Catch-all**: acción «Send to a Worker», destino `findream-email-worker`, y activarla.
     Así llegan todas las direcciones `u-<token>@findream.app`. El worker descarta las que no tienen ese formato.
   - No hace falta crear una dirección de destino verificada, porque el worker no reenvía a ningún buzón.
4. **Prueba:** activar la función en Mi Cuenta con una cuenta de prueba, configurar el reenvío en Gmail y revisar que
   aparezca la verificación y luego el aviso en «Por confirmar». Comprobar en los registros del worker
   (`npx wrangler tail`) si llega `Authentication-Results`; si no llegara, todos los avisos se descartarían por
   `sin_cabecera` y habría que ajustar ese paso.

**Rotar la clave:** generar otro par RSA, agregar la nueva clave pública al JWKS del proveedor (puede convivir con la
anterior), actualizar `FIREBASE_WIF_CONFIG` con la nueva clave y su `kid`, y después quitar la clave vieja del JWKS.

## Límites

- Workers Free: 10 ms de CPU por invocación. Firmar el JWT RS256 y las dos llamadas de WIF solo ocurren cuando no hay
  token en memoria. Hay que medir en la prueba; si se pasa, Workers Paid cuesta 5 USD al mes.
- La anonimización de formatos candidatos es heurística: puede quedar algún nombre poco común. Por eso los candidatos
  solo los ve la administración y Prakash los revisa antes de usarlos.
