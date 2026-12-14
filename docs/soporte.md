# Reportar un problema (soporte)

Estado: **código listo, sin publicar** (PR abierto, sin fusionar). Sin las variables del webhook, los reportes solo se guardan en Firestore.

## Qué ve el usuario

Mi Cuenta → **Reportar un problema** (EN: *Report a problem*). Se despliega un formulario pequeño:

- Tipo: *Algo no funciona* / *Tengo una duda* / *Sugerencia* (EN: *Something isn't working* / *I have a question* / *Suggestion*).
- Mensaje (obligatorio, máximo **2000** caracteres, con contador).
- Casilla opcional *Pueden contactarme por correo* (usa el correo de la cuenta; desmarcada por defecto).
- Línea de privacidad con lo que se envía.
- Éxito: «¡Gracias! Recibimos tu reporte y lo vamos a revisar.» / "Thank you! We received your report and we'll review it."
- Errores neutros y traducidos: sin sesión, límite diario (429), mensaje inválido (400), sin conexión, servicio no disponible (503).

### Qué se adjunta (y qué no)

| Se envía | Origen |
|---|---|
| tipo, mensaje, casilla de contacto | el usuario |
| pantalla (pestaña en la que estaba al abrir Mi Cuenta, p. ej. `finance`, `cloud`, `insights`) | la app |
| idioma (ES/EN), país (CO/CL; la moneda COP/CLP se deduce en el servidor), versión (7 primeros caracteres del commit, `dev` en desarrollo) | la app |
| user agent | el encabezado de la petición (no el cuerpo) |
| fecha | el servidor (hora de Bogotá, `2026-12-14T09:46:00-05:00`, y el instante UTC) |
| uid | el ID token verificado |
| correo | el ID token verificado, **solo** si el usuario marcó la casilla |

**Nunca** se adjuntan movimientos, saldos, montos, sueños, productos financieros ni tokens. Lo que el usuario escriba en el mensaje es suyo: la línea de privacidad le pide no escribir contraseñas ni datos de tarjetas. El correo y el uid nunca vienen del cuerpo de la petición.

## Endpoint: `POST /api/soporte/reportar`

Cuerpo JSON: `{ tipo: 'error'|'duda'|'sugerencia', descripcion, contactoPorCorreo, pantalla, idioma, version, pais }`.

| Código | Cuándo |
|---|---|
| 200 `{ ok: true, id }` | Guardado (`id` tipo `SOP-7K2M9QXA`). |
| 400 `{ code }` | `cuerpo_invalido`, `tipo_invalido`, `descripcion_vacia`, `descripcion_larga` (más de 2000 caracteres: se rechaza, no se corta). |
| 401 | Sin ID token de Firebase válido (o sesión anónima). |
| 405 | Método distinto de POST. |
| 429 `{ code: 'limite_diario' }` | Más de **5 reportes por usuario y día** (día de Bogotá). Incluye `mensaje: { ES, EN }`. También hay un freno por ráfagas de 10 por 10 min (memoria, igual que las demás rutas). |
| 503 `{ code: 'soporte_no_disponible' }` | Firestore falló: no se guardó, el usuario puede reintentar. No se reenvía nada. |

Validación y limpieza (`api/_lib/soporte/logica.ts`): se quitan etiquetas HTML y `<script>`, caracteres de control y de ancho cero, se normaliza Unicode y se ordenan saltos de línea. Pantalla y versión solo admiten `[A-Za-z0-9_.\-/+]`; si no cumplen, se guardan como `desconocida` sin hacer fallar el reporte. El tipo desconocido o un mensaje vacío sí dan 400.

## Qué se guarda en Firestore

`soporte/{id}` (solo el servidor escribe y lee; reglas: `allow read, write: if false`):

```
id, uid, tipo, descripcion, pantalla, idioma, version, pais, moneda, agente, fecha (Bogotá), creadoEn (Timestamp UTC),
contacto (correo de la sesión o null), estado: 'nuevo', reenvio?: { estado: 'ok'|'fallo', en }
```

`soporteLimites/{uid}_{AAAA-MM-DD Bogotá}` → `{ uid, fecha, n, actualizadoEn }`. El reporte y el contador se escriben en **la misma transacción**: no se guarda de más aunque lleguen muchos a la vez (probado en el emulador: con 12 simultáneos nunca se guardan más de 5 y el contador coincide con lo guardado) y no se cuenta un reporte que no se guardó.

Sin credenciales de Firestore (previews, desarrollo) se usa un respaldo en memoria, igual que `usoIA` (ver `cupo-diario-ia`): responde 200 y aplica el mismo límite por instancia, pero **el reporte no se persiste** (solo se reenvía al webhook si está configurado). Producción sí tiene las variables `GCP_*`.

No hace falta crear índices.

## Reenvío a un webhook (opcional)

Si existen **ambas** variables de entorno:

| Variable | Contenido |
|---|---|
| `SOPORTE_WEBHOOK_URL` | URL https del webhook (http solo en localhost). |
| `SOPORTE_WEBHOOK_SECRET` | Secreto compartido. |

el servidor hace `POST` con `Authorization: Bearer <SOPORTE_WEBHOOK_SECRET>` y `Content-Type: application/json`:

```json
{
  "id": "SOP-7K2M9QXA", "tipo": "error", "descripcion": "…", "pantalla": "finance", "idioma": "ES", "version": "abc1234",
  "pais": "CO", "fecha": "2026-12-14T09:46:00-05:00", "contacto": "correo@ejemplo.com | null", "uid": "…",
  "moneda": "COP", "agente": "Mozilla/5.0 …"
}
```

(`moneda` y `agente` son extras no personales para reproducir el problema.) Detalles:

- Si falta alguna variable (o la URL no es válida), se omite en silencio: solo queda un log `[soporte] webhook no configurado`.
- Tiempo límite de 5 s, sin seguir redirecciones; solo 2xx cuenta como éxito.
- **Un fallo del webhook nunca falla la petición del usuario**: el reporte ya está guardado y se responde 200. El resultado queda en `reenvio.estado` del documento y en el log (solo estado HTTP o tipo de error).
- El secreto y la URL nunca se escriben en los logs (hay pruebas para eso).
- El reporte rechazado por el límite o inválido no se reenvía.

## Seguridad

- ID token de Firebase obligatorio (misma guardia que `/api/gemini/*` y `/api/planes/*`), CORS con lista blanca.
- Reglas de Firestore: `soporte/*` y `soporteLimites/*` niegan todo a los clientes (ya caían en la negación por defecto; la regla explícita deja la intención escrita y probada en `tests/rules/soporte.rules.test.ts`). **No hace falta desplegar las reglas** para que la función sea segura; hacerlo solo deja la regla explícita publicada.
- La descripción se guarda como texto; cualquier lector futuro (panel, agente) debe tratarla como dato no confiable, no como instrucciones.

## Límite de 12 funciones (plan Hobby de Vercel)

Cada archivo de `api/` (sin prefijo `_`) es una función y el plan Hobby admite **12 por despliegue**; `main` ya tenía 12, así que la 13.ª hizo fallar la primera vista previa (`exceeded_serverless_functions_per_deployment`). Para dejar sitio sin cambiar ninguna URL, `/api/push/subscribe` y `/api/push/unsubscribe` ahora son **una sola función** (`api/push/[accion].ts`, ruta dinámica) que llama a los mismos manejadores, movidos sin cambios a `api/_lib/push/`. `/api/push/cron` conserva su archivo. `tests/unit/limiteFunciones.test.ts` falla si algún cambio vuelve a pasar de 12. Con el plan Pro no haría falta.

## Pruebas

- `tests/unit/soporte.test.ts`: validación, limpieza, límite diario, webhook (cabeceras, omitido, fallos, tiempo agotado, sin secreto en logs), cliente y textos ES/EN.
- `tests/unit/soporteEndpoint.test.ts`: 401, 405, uid/correo desde la sesión.
- `tests/rules/soporte.rules.test.ts` (emulador): clientes negados; límite con 12 reportes simultáneos; correo solo con la casilla.

## Pasos de producción (requieren aprobación de Prakash)

1. Fusionar el PR (despliega la función; sin variables nuevas ya guarda en Firestore).
2. Opcional: `SOPORTE_WEBHOOK_URL` y `SOPORTE_WEBHOOK_SECRET` en Vercel (Producción) cuando exista el receptor del agente de soporte.
3. Opcional: desplegar `firestore.rules` (solo agrega la regla explícita).
