# Planes, prueba, código de familia y tope diario de IA

Este documento describe cómo funciona el estado de plan de cada cuenta, el código de «amigos y familia», el modo de solo
lectura (apagado por defecto) y el tope diario de uso de Finn (la IA). Todo se decide en el servidor; el cliente solo lo lee.

## Precios de lista

| País | Mensual | Trimestral | Anual |
|---|---|---|---|
| Colombia | COP 11.900 | COP 29.900 (≈ 9.967/mes, −16 %) | COP 99.900 (≈ 8.325/mes, −30 %) |
| Chile | CLP 3.490 | CLP 8.990 (≈ 2.997/mes, −14 %) | CLP 29.990 (≈ 2.499/mes, −28 %) |

Los montos, el equivalente por mes y el ahorro salen de `ofertasDePais()` en `src/planes.ts` (se calculan, no se escriben a mano).
Todavía no hay pasarela: la pantalla no tiene botones «Pagar»; muestra un solo aviso arriba, «Los pagos llegarán pronto. Por ahora no se cobra nada.»

## Estado del plan

Campos en `users/{uid}`: `plan` (`prueba`, `familia`, `mensual`, `trimestral`, `anual`), `planHasta` (timestamp) y `codigoCanjeado`.

* **Los clientes no pueden escribirlos** (reglas: `tocaCamposDePlan`). Solo el servidor (`@google-cloud/firestore`, que no pasa por las
  reglas) los escribe. La app no usa firebase-admin; sigue el mismo patrón que las notificaciones push (`firestoreServidor`).
* `planesServidor/{uid}` es el **registro a prueba de manipulación** (sin acceso desde el cliente). Es la fuente de verdad: si el
  documento del usuario se altera por cualquier otro camino, el servidor lo restaura desde el registro.
* **Mes de prueba**: toda cuenta nueva recibe 1 mes desde su creación; una cuenta que ya existía lo recibe **en el primer uso tras
  el lanzamiento** (1 mes desde ese momento). Es perezoso e idempotente: `POST /api/planes/estado` lo inicializa dentro de una
  transacción; llamarlo muchas veces no lo mueve.
* **Código**: `POST /api/planes/canjear` con `{ codigo }`. Verifica el token de Firebase, que el código exista y esté `activo`, que no
  haya vencido (`venceEl`), que no se supere `cupoMax`, que la cuenta no haya canjeado ya un código y que no tenga un plan de pago
  vigente; en una transacción suma 1 a `usos` y fija `plan: 'familia'`, `planHasta = planHasta actual + meses` si el plan actual sigue vigente, o `ahora + meses` si ya venció. Así el mes de registro y FAMILIA3 se acumulan (4 meses en total).
* Documento del código (`codigos/{CODIGO}`): `activo`, `meses` (1 a 24, por defecto 3), `cupoMax` (nulo = sin tope), `usos`, `venceEl`.
  Se crea o actualiza con `/workspace/firebase-hosting-redirect/crear-codigo.js` (por defecto FAMILIA3, 3 meses, cupo 25).
  **El código FAMILIA3 no se ha creado en producción**: hay que correr el script con aprobación de Prakash.

## Solo lectura al vencer (interruptor, APAGADO por defecto)

`config/planes` → `soloLectura: true|false`. Sin el documento, o en `false`, **nadie queda bloqueado**; la pantalla de planes, la cuenta
regresiva y el canje de código funcionan igual.

Con el interruptor encendido y el plan vencido:

* **UI**: banner fijo «Tu plan terminó» con «Ver planes»; el botón + abre los planes; guardar movimientos, recurrentes y sueños
  y el registro automático de recurrentes quedan detenidos con un aviso. Se puede ver todo.
* **Reglas de Firestore**: se rechazan `create` y `update` que toquen `transacciones`, `suenos` o `gastosRecurrentes` en `users/{uid}`
  y en sus subdocumentos (`paises/{CO|CL}`), que es donde la app guarda los datos. Borrar sigue permitido (el usuario puede
  borrar su cuenta y sus datos). Si el documento no tiene plan válido, las reglas **no bloquean** (falla abierta).
* El administrador **no está exento**: para encender el interruptor, primero darle un plan largo
  (`node planes-config.js dar-plan prakos@gmail.com anual +12`).

Encender o apagar: `node planes-config.js solo-lectura on|off|estado` (o editar `config/planes` en la consola).

## Despliegue

1. Las reglas (`firestore.rules`) **se despliegan por separado** de Vercel (`firebase deploy --only firestore:rules`). Hasta que se
   desplieguen, los campos de plan no están protegidos y el interruptor no se aplica en Firestore. Se desplegarán con aprobación.
2. Las rutas `/api/planes/*` y el contador de uso de IA necesitan credenciales de Google Cloud en el servidor: las variables
   `GCP_*` (identidad de carga de trabajo) o `FIREBASE_SERVICE_ACCOUNT`. Hoy solo existen en **producción**. En una vista previa de
   Vercel las rutas de planes responden 503 `{deshabilitado:true}`; la app lo tolera (muestra una fecha de prueba aproximada
   calculada con la fecha de creación de la cuenta y avisa que los códigos no están disponibles en esa versión) y nunca bloquea.

## Tope diario de uso de Finn (IA)

Meta: que una sola persona no agote la cuota gratuita de Gemini. Se cuenta por usuario y por día en hora de Bogotá, en el servidor,
con una transacción en `usoIA/{uid}_{AAAA-MM-DD}` (sin acceso desde el cliente).

| Grupo | Rutas | Tope diario por defecto |
|---|---|---|
| `chat` | `/api/gemini/chat` | 15 |
| `extraccion` | `extract-document` + `extract-video` (juntos) | 3 |
| `auxiliares` | `categorize`, `review-expense`, `recommend-goal`, `recommend-custom-products` (juntos) | 20 |

* Configurable en `config/cuposIA` (`chat`, `extraccion`, `auxiliares`); se cachea 60 s. `node planes-config.js cupos-ia chat=10`.
* Al llegar al tope: HTTP 429 con `code: 'cupo_diario'` y el mensaje ES/EN «Llegaste al límite de Finn por hoy, vuelve mañana.»; la app lo muestra
  (chat, video, documentos, recomendaciones). Se mantiene el limitador existente por 10 minutos.
* El cupo se reserva **justo antes de llamar a Gemini** (las peticiones inválidas no gastan) y se devuelve si Gemini falla.
* Cada llamada suma sus tokens (`usageMetadata`: prompt, salida, pensamiento, total y número de llamadas) por grupo en el mismo documento.
* Si Firestore no responde (o no hay credenciales, como en una vista previa) el contador cae a memoria del proceso: el tope sigue
  aplicando por instancia. `CUPO_IA_FALLA_CERRADA=1` hace que falle cerrado (503 `cupo_no_disponible`).
* Los nombres de modelo no se tocan en este PR (otro PR los centraliza).

## Pruebas

* Unidad: `tests/unit/planes*.test.ts`, `tests/unit/cupoDiario.test.ts` (lógica de plan, canje, rutas con Firestore simulado, interfaz).
* Reglas (emulador): `tests/rules/planes*.rules.test.ts`, `tests/rules/cupoDiario.rules.test.ts` (`npm run test:rules`).

## Valores por defecto del código (decisión del 13 dic)

`crear-codigo.js` crea FAMILIA3 con 3 meses, `cupoMax` 25 y `venceEl` 2027-03-31 23:59:59 hora de Bogotá. `--sin-vencimiento` lo quita.
