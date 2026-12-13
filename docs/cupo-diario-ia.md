# Tope diario de uso de Finn (IA)

Meta: que una sola persona no agote la cuota gratuita de Gemini, sin costo. Se cuenta por usuario y por día en hora de
Bogotá, en el servidor, con una transacción en `usoIA/{uid}_{AAAA-MM-DD}`.

| Grupo | Rutas | Tope diario por defecto |
|---|---|---|
| `chat` | `/api/gemini/chat` | 15 |
| `extraccion` | `extract-document` + `extract-video` (juntos) | 3 |
| `auxiliares` | `categorize`, `review-expense`, `recommend-goal`, `recommend-custom-products` (juntos) | 20 |

- Topes configurables en `config/cuposIA` (`chat`, `extraccion`, `auxiliares`); el servidor los guarda en caché 60 s.
  Script: `/workspace/firebase-hosting-redirect/cupos-ia.js estado | chat=15 extraccion=3 auxiliares=20`.
- El cupo se reserva justo antes de llamar a Gemini (las peticiones inválidas no gastan) y se devuelve si Gemini falla
  (en el chat, un timeout conserva la reserva porque pudo gastar tokens).
- Al llegar al tope: HTTP 429 con `code: 'cupo_diario'`, `grupo`, `limite`, `usado` y el mensaje ES/EN
  «Llegaste al límite diario de respuestas de Finn. Podrás volver a preguntarle mañana. Mientras tanto, puedes seguir
  registrando tus movimientos y sueños.» La app lo muestra en el idioma elegido (chat, video, documentos, recomendaciones).
- Se mantiene el limitador existente por 10 minutos.
- Cada llamada suma sus tokens (`usageMetadata`: prompt, salida, pensamiento, total y número de llamadas) por grupo en el mismo documento.
- Sin credenciales de Firestore (vistas previas) o si Firestore falla, el contador cae a memoria del proceso: el tope sigue
  aplicando por instancia. `CUPO_IA_FALLA_CERRADA=1` hace que falle cerrado (503 `cupo_no_disponible`).
- Reglas: `usoIA/*` y `config/cuposIA` no tienen acceso desde el cliente (negación por defecto). Las reglas se despliegan
  aparte de Vercel y solo con aprobación del dueño.
- Los nombres de modelo no cambian.

## Cómo probar el 429
- En producción el contador está en Firestore. Para provocar el tope sin gastar 15 respuestas: bajar el tope
  (`node cupos-ia.js chat=1`), enviar 2 mensajes a Finn y volver a dejarlo en 15 (`node cupos-ia.js chat=15`). Cambiar
  topes en producción necesita aprobación.
- En una vista previa no hay credenciales GCP, así que el contador vive en la memoria de cada instancia: se reinicia
  cuando la instancia se recicla y no se comparte entre instancias. Ahí se puede llegar al tope enviando más de 15
  mensajes seguidos en la misma sesión (consume cuota gratuita de Gemini), o simular la respuesta 429 en el navegador
  interceptando `/api/gemini/chat` para comprobar solo el mensaje de la interfaz.
