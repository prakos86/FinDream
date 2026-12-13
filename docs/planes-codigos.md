# Planes (apagados), campo de código y tope diario de IA

**Estado actual: los planes están APAGADOS.** FinDream es gratuito por ahora: todos tienen acceso completo, nunca hay solo lectura,
no hay prueba ni contador, y no se muestra pantalla de planes, precios ni «Mejorar plan». Lo único visible es el campo
«¿Tienes un código?» en Mi Cuenta. El código de los planes se conserva detrás de un interruptor para encenderlo más adelante.
(El tope diario de IA ya está en main: ver `docs/cupo-diario-ia.md`; este PR no lo duplica.)

## Interruptor (servidor)

`config/planes.activos` (booleano). **Sin el documento, o con cualquier valor distinto de `true`, los planes están apagados.**
Se lee solo en el servidor (`almacen.activos()` en `api/_lib/planes/servicios.ts`); si no hay credenciales de Firestore (vistas previas) o la
lectura falla, cuenta como apagado. El cliente se entera con `POST /api/planes/estado` (una vez por sesión) y **no lee `config/*` de
Firestore**, por eso no hace falta desplegar reglas para que esta versión funcione.

Con los planes apagados:

* `POST /api/planes/estado` → `200 { ok: true, activos: false }`. No lee ni escribe la cuenta: no inicia la prueba ni crea `plan`.
* `POST /api/planes/canjear` → valida el formato (código de 3 a 32 letras, números, `-` o `_`; si no, `400 FORMATO`) y responde
  `200 { ok: false, codigo: 'PLANES_APAGADOS' }` con el mensaje «Los códigos se podrán usar más adelante, cuando lancemos los
  planes. No guardamos el código que escribiste. Por ahora FinDream es gratis.» (ES) / «Codes will work later, when we launch plans. We don't save the code you entered. For now FinDream is free.» (EN).
  En la app, con los planes apagados, cualquier texto escrito muestra esa misma nota neutra (sin error rojo de formato) y el campo se limpia;
  bajo el campo hay una línea fija: «Los códigos todavía no están activos.» / «Codes aren't active yet.»
  **No consulta el código, no suma usos y no otorga nada.**
* Cliente (`usePlan`): estado «sin plan», `bloqueaEscritura` siempre falso; no hay banner, pantalla de planes ni tarjeta «Mi plan»; Mi Cuenta
  muestra solo `TarjetaCodigo` (el campo del código).
* Reglas de Firestore: el solo lectura solo se aplica si `config/planes.activos` es `true` **y** `soloLectura` es `true`.

Encender (cuando se decida, sin desplegar código): `node planes-config.js activos on` (escribe `config/planes.activos = true`); apagar con `off`.
Antes de encender el solo lectura, darle un plan largo a la cuenta del administrador (`dar-plan`).

## Con los planes encendidos (código conservado)

### Estado del plan

Campos en `users/{uid}`: `plan` (`prueba`, `familia`, `mensual`, `trimestral`, `anual`), `planHasta` (timestamp) y `codigoCanjeado`.

* **Los clientes no pueden escribirlos** (reglas: `tocaCamposDePlan`). Solo el servidor (`@google-cloud/firestore`, que no pasa por las reglas) los escribe.
* `planesServidor/{uid}` es el registro a prueba de manipulación (sin acceso desde el cliente); si `users/{uid}` se altera, el servidor lo restaura.
* **Mes de prueba**: perezoso e idempotente, lo inicia `POST /api/planes/estado` dentro de una transacción.
* **Código**: `POST /api/planes/canjear` con `{ codigo }`: código activo, vigente (`venceEl`), con cupo (`cupoMax`), una vez por cuenta y sin plan de pago vigente; en una
  transacción suma 1 a `usos` y fija `plan: 'familia'`. Documento `codigos/{CODIGO}`: `activo`, `meses` (1 a 24), `cupoMax`, `usos`, `venceEl`.
  Se crea con `crear-codigo.js`. **No se ha creado ningún código en producción.**
* `config/planes.soloLectura` (con `activos` en true): plan vencido = no se pueden crear ni editar movimientos, sueños ni recurrentes (UI y reglas); borrar sigue permitido.
  El estado llega al cliente en la respuesta de `/api/planes/estado`.

### Precios de lista (no visibles con los planes apagados)

Colombia: mensual COP 11.900, trimestral COP 29.900, anual COP 99.900. Chile: CLP 3.490 / 8.990 / 29.990. Salen de `ofertasDePais()` en `src/planes.ts`.

## ¿Hay que desplegar las reglas?

**No para esta versión.** Con los planes apagados el cliente no lee ni escribe nada nuevo en Firestore, y las rutas `/api/planes/*` usan credenciales
del servidor. Las reglas de este PR (campos de plan protegidos, solo lectura condicionado a `activos`, `config/*` solo del servidor) solo hacen falta
**antes de encender los planes**. Las reglas actuales de producción siguen funcionando.

## Pruebas

* Unidad: `tests/unit/planes*.test.ts` (lógica, rutas con almacén simulado, interfaz).
* Reglas (emulador): `tests/rules/planes*.rules.test.ts` (`npm run test:rules`).
