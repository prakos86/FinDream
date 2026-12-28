import type { IdiomaLegal } from './versiones';

export const PRIVACIDAD_ES = `# Política de Privacidad y Tratamiento de Datos Personales de FinDream
**Versión v1.0 — 28 de diciembre de 2026**

## 1. Responsable del tratamiento
El responsable del tratamiento de tus datos personales es **Prakash Dowlani**, persona natural con domicilio en Bogotá, Colombia.
Contacto para temas de privacidad y para ejercer tus derechos: **privacidad@findream.app**.

Esta política aplica a quienes usan FinDream desde **Colombia** y desde **Chile**.

## 2. Qué datos tratamos

| Categoría | Datos | De dónde vienen |
|---|---|---|
| Cuenta | Nombre, correo electrónico, identificador de usuario, forma de acceso (correo y contraseña o Google), estado de verificación del correo | Tú, al registrarte; Google, si entras con Google |
| Perfil | Nombre, correo, celular (opcional), país (Colombia o Chile), idioma | Tú |
| Información financiera | Movimientos (monto, fecha, descripción, categoría, forma de pago, cuotas), metas de ahorro y aportes, presupuestos, gastos e ingresos fijos, suscripciones, tarjetas, cuentas y créditos (entidad, tipo, cupo, monto usado), activos (nombre, valor, plataforma), categorías y formas de pago | Tú, las importaciones, la carga desde el correo y Finn |
| Archivos que subes | Extractos, recibos y documentos (PDF, Excel, CSV), fotos, videos y hojas de Google Sheets. Se procesan para extraer movimientos y **no se guardan como archivos** en FinDream | Tú |
| Conversación con Finn | Tus mensajes, el historial reciente de la conversación y un contexto con tu nombre, correo e información financiera. La conversación **no se guarda** en nuestra base de datos | Tú y la app |
| Carga desde el correo (opcional) | De los avisos bancarios que reenvías: monto, fecha, comercio o descripción, banco, dominio del remitente y **últimos 4 dígitos** de la tarjeta o cuenta cuando el aviso los trae; tu dirección de reenvío; el código o enlace de verificación de reenvío de Gmail. Si un aviso parece financiero pero no se reconoce, guardamos además su **formato anonimizado** | Correos que tú reenvías |
| Soporte | Tipo de reporte, tu mensaje, pantalla en la que estabas, idioma, país, versión de la app, tipo de dispositivo o navegador, fecha, identificador de usuario y tu correo **solo si marcas** «Pueden contactarme por correo» | Tú y la app |
| Notificaciones | Si activas las notificaciones de presupuesto: permiso del navegador y, para avisos con la app cerrada, la suscripción push del dispositivo (dirección técnica y llaves), idioma y preferencia de ocultar montos | Tu navegador |
| Uso técnico | Conteo diario de usos de inteligencia artificial por usuario; datos técnicos que registran los servidores (como dirección IP y navegador) | La app y los proveedores |
| Aceptaciones | Versión de los Términos y de la Política que aceptaste, fecha, declaración de mayoría de edad y autorizaciones de funciones opcionales | Tú |

No pedimos claves bancarias. No usamos herramientas de analítica ni de publicidad.

## 3. Para qué usamos tus datos
1. Crear y mantener tu cuenta.
2. Guardar, organizar y mostrarte tu información financiera, presupuestos, metas y reportes.
3. Responderte con Finn y leer extractos, recibos, documentos, videos y hojas de cálculo que decidas subir.
4. Proponerte movimientos a partir de avisos bancarios que reenvíes, solo si activas esa función.
5. Enviarte alertas de presupuesto, solo si activas las notificaciones.
6. Atender tus reportes y solicitudes de soporte.
7. Proteger la app, prevenir abusos y aplicar los límites diarios de inteligencia artificial.
8. Guardar la prueba de tus aceptaciones y autorizaciones.
9. Administrar planes de pago si se ofrecen en el futuro, informándote antes.
10. Cumplir obligaciones legales y atender requerimientos de autoridades.

No vendemos tus datos ni los usamos para publicidad de terceros.

## 4. Autorización y bases para tratar tus datos
- **Colombia:** tratamos tus datos con tu **autorización previa, expresa e informada**, que das al marcar la casilla de aceptación al registrarte. Para funciones opcionales (carga desde el correo, notificaciones, contacto por soporte) pedimos una acción específica tuya. Puedes revocar tu autorización y pedir que se supriman tus datos cuando quieras, salvo que exista un deber legal de conservarlos.
- **Chile:** tratamos tus datos con tu **consentimiento**, que das al aceptar esta política, y para prestarte el servicio que nos pides. Diseñamos esta política teniendo en cuenta también la Ley 21.719, que entra en vigor el 15 de octubre de 2027.
- No estás obligado a activar las funciones opcionales. Si no las activas, puedes usar el resto de la app.

## 5. Inteligencia artificial (Google Gemini)
Cuando usas Finn o subes un extracto, recibo, documento, video u hoja de cálculo, la app envía el contenido necesario a **Google Gemini API**, que FinDream usa en su **entorno de pago**, a través de nuestros servidores en Vercel. Ese contenido puede incluir:
- tus mensajes y el historial reciente de la conversación;
- tu nombre y correo, y tu información financiera (movimientos recientes, metas, presupuestos relacionados, tarjetas y cuentas, suscripciones, gastos fijos y activos);
- el texto o la imagen de los documentos y fotos, o capturas del video;
- el contenido de la hoja de Google Sheets que elijas importar.

Usamos ese envío solo para darte la respuesta o extraer los movimientos. FinDream no guarda los archivos subidos ni la conversación en su base de datos. Google trata los datos según sus condiciones para la API de Gemini; en los servicios pagos, Google indica que no usa el contenido enviado para mejorar sus productos. La inteligencia artificial puede equivocarse: revisa los resultados.

Te pediremos confirmar que conoces este uso antes de usar Finn o la lectura de documentos por primera vez. Te recomendamos no subir documentos con datos de otras personas que no sean necesarios.

## 6. Carga opcional desde el correo (@findream.app)
Si activas esta función y nos das tu autorización:
- Recibimos, a través de **Cloudflare** (Email Routing y un Email Worker), los correos que tú reenvías a tu dirección personal \`@findream.app\`.
- Los leemos con plantillas, **sin inteligencia artificial**.
- **No guardamos el correo original.** Guardamos solo los datos del movimiento: monto, fecha, comercio o descripción, banco, dominio del remitente y, cuando el aviso los incluye, los **últimos 4 dígitos** de la tarjeta o cuenta.
- Si un aviso parece financiero pero no reconocemos su formato, guardamos el movimiento como «no reconocido» para que lo ingreses a mano y guardamos un **formato anonimizado** del aviso (con montos, fechas, nombres, números y correos reemplazados por marcadores) para mejorar la lectura. La anonimización es automática y podría, en casos poco comunes, dejar algún dato sin reemplazar; esos formatos solo los revisa el responsable de FinDream.
- Los movimientos propuestos quedan en «Por confirmar» y se eliminan a los **30 días** si no los revisas, mediante un borrado automático.
- Si usas Gmail, guardamos el código o enlace de verificación del reenvío para mostrártelo.
- Puedes apagar la función, cambiar tu dirección o borrar tus datos cuando quieras. Al apagarla o borrar tus datos, eliminamos tu dirección de reenvío y los avisos pendientes.

## 7. Soporte
Los reportes de «Reportar un problema» se guardan en nuestra base de datos y los revisa el equipo interno de soporte de FinDream («Soporte FinDream»). No enviamos tus movimientos, saldos ni datos bancarios con el reporte, aunque tu mensaje puede contener lo que tú escribas. Tu correo solo se guarda si marcas la casilla de contacto.

## 8. Encargados, terceros y transferencias internacionales
Para funcionar, FinDream usa proveedores que tratan datos por cuenta nuestra o que reciben datos técnicos:

| Proveedor | Para qué | Datos |
|---|---|---|
| Google Firebase (Authentication y Cloud Firestore) | Cuentas y base de datos | Cuenta, perfil, información financiera, correo, soporte, notificaciones |
| Google Gemini API (entorno de pago) | Finn y lectura de documentos, imágenes y video | Mensajes, contexto financiero, archivos |
| Google Sheets / cuenta de Google | Importar una hoja de cálculo, solo si lo eliges | Contenido de la hoja |
| Vercel | Alojamiento de la app y servidores que conectan con Gemini, soporte, notificaciones y planes | Datos que pasan por la app y los servidores; registros técnicos |
| Cloudflare | Recibir los correos reenviados a \`@findream.app\` | Avisos bancarios reenviados |
| Servicios push del navegador (por ejemplo Google, Apple o Mozilla) | Entregar notificaciones push | Contenido de la alerta y datos técnicos de la suscripción |
| Google Fonts, jsDelivr, mindicador.cl y open.er-api.com | Tipografías, lector de PDF, valor de la UF y tipo de cambio | Datos técnicos de conexión, como la dirección IP |

Estos proveedores pueden almacenar o procesar datos **fuera de Colombia y Chile**, principalmente en Estados Unidos. Cuando transferimos datos a otros países, lo hacemos con proveedores que ofrecen compromisos de protección de datos y medidas de seguridad, y solo para las finalidades de esta política. Al aceptar esta política, autorizas estas transferencias en la medida en que la ley lo requiera.

## 9. Cuánto tiempo guardamos tus datos

| Dato | Plazo |
|---|---|
| Cuenta, perfil e información financiera | Mientras tengas la cuenta, o hasta que borres tus datos |
| Avisos de correo «Por confirmar» | 30 días desde que se reciben, o antes si los confirmas o descartas |
| Dirección de reenvío y configuración del correo | Mientras la función esté activa; se borran al borrar tus datos o tu cuenta |
| Formatos anonimizados de avisos no reconocidos | Hasta 12 meses desde la última vez que se recibió ese formato |
| Reportes de soporte | Hasta 12 meses después de atenderlos |
| Conteo diario de uso de inteligencia artificial | Hasta 90 días |
| Suscripciones push | Mientras las notificaciones estén activas en ese dispositivo |
| Registro de aceptaciones | Mientras exista la cuenta y hasta 2 años después de eliminarla, solo como prueba de la autorización |
| Documentos antiguos guardados por versiones anteriores con tu correo | Se eliminan al borrar tus datos o tu cuenta |

Las copias de seguridad de los proveedores pueden conservar datos por un tiempo adicional limitado, según sus propias condiciones, hasta que se sobrescriban.

## 10. Borrar tus datos o tu cuenta
Desde **Mi Cuenta › Privacidad y datos** puedes:
- **Borrar mis datos:** elimina tu información financiera y de perfil, los datos de la carga desde el correo y los datos guardados en ese dispositivo. Tu cuenta de acceso sigue activa.
- **Eliminar mi cuenta:** elimina lo anterior y además tu usuario de acceso.

Al eliminar tu cuenta también eliminamos los reportes de soporte, los conteos de uso de inteligencia artificial, las suscripciones push de todos tus dispositivos, los registros de planes y los documentos antiguos asociados a tu correo. Si algo no puede borrarse de inmediato, te lo informaremos al responder tu solicitud.

## 11. Tus derechos

**En Colombia** (Ley 1581 de 2012 y Decreto 1377 de 2013) tienes derecho a:
- conocer, actualizar y rectificar tus datos;
- pedir prueba de la autorización que nos diste;
- ser informado, si lo pides, del uso que les hemos dado;
- presentar quejas ante la Superintendencia de Industria y Comercio (SIC) después de haber consultado o reclamado ante nosotros;
- revocar la autorización y pedir la supresión de tus datos, cuando no exista un deber legal o contractual de conservarlos;
- acceder gratis a tus datos.

Plazos en Colombia:
- **Consultas:** respondemos en máximo **diez (10) días hábiles**. Si no es posible, te lo diremos antes de que venza ese plazo, explicando el motivo y la fecha de respuesta, que no será mayor a **cinco (5) días hábiles** adicionales.
- **Reclamos:** respondemos en máximo **quince (15) días hábiles**. Si no es posible, te lo diremos antes de que venza ese plazo, explicando el motivo y la fecha de respuesta, que no será mayor a **ocho (8) días hábiles** adicionales.

**En Chile** (Ley 19.628 y Ley 21.719) tienes derecho a:
- acceder a tus datos y saber cómo los tratamos;
- rectificarlos si son inexactos o están desactualizados;
- solicitar su eliminación o cancelación, y su bloqueo;
- oponerte a ciertos tratamientos;
- retirar tu consentimiento;
- solicitar la portabilidad de tus datos, conforme a la Ley 21.719 cuando entre en vigor.

Mientras rige la Ley 19.628 responderemos dentro de los plazos que esa ley establece; con la Ley 21.719, el plazo será de 30 días corridos, prorrogable una vez. En todo caso, responderemos las solicitudes de usuarios en Chile en un máximo de **15 días hábiles**.

**Cómo ejercerlos:** escribe a **privacidad@findream.app** desde el correo de tu cuenta, indicando tu nombre, qué solicitas y, si aplica, los datos que quieres corregir. También puedes borrar tus datos o eliminar tu cuenta directamente desde Mi Cuenta. Si actúas en nombre de otra persona, deberás acreditarlo.

## 12. Seguridad
Aplicamos medidas razonables para proteger tus datos: cada persona solo puede acceder a su propia información; las funciones del servidor exigen sesión iniciada; la conexión usa cifrado HTTPS; los servidores usan credenciales de acceso limitado. Ningún sistema es completamente seguro. Si ocurre un incidente de seguridad que afecte tus datos, lo atenderemos y lo informaremos a las autoridades y, cuando corresponda, a ti, según la ley aplicable.

Como responsable, Prakash Dowlani puede acceder a la base de datos para operar y dar soporte a la app. Ese acceso se limita a lo necesario.

## 13. Menores de edad
FinDream es solo para personas de **18 años o más**. No está dirigida a menores y no buscamos tratar datos de menores. Al registrarte declaras que tienes 18 años o más. Si sabemos que una cuenta pertenece a un menor, la cerraremos y eliminaremos sus datos. Si eres madre, padre o representante y crees que un menor nos dio sus datos, escríbenos a privacidad@findream.app.

## 14. Cesión o cambio de titularidad
El responsable planea transferir en el futuro la titularidad de FinDream a una sociedad que constituya. Si eso ocurre, te avisaremos dentro de la app o por correo antes de que el cambio tenga efecto, publicaremos una nueva versión de esta política y el nuevo responsable tratará tus datos para las mismas finalidades, salvo que se te informe y, cuando corresponda, se te pida autorización para algo distinto. Si no estás de acuerdo, puedes eliminar tu cuenta y tus datos.

## 15. Cambios en esta política
Si cambiamos esta política de forma importante, por ejemplo nuevas finalidades o nuevos proveedores, te lo avisaremos dentro de la app o por correo y, cuando corresponda, te pediremos una nueva autorización. Cada versión indica su número y fecha.

## 16. Contacto
**Prakash Dowlani** · Bogotá, Colombia · **privacidad@findream.app**
`;

export const PRIVACIDAD_EN = `# FinDream Privacy Policy and Personal Data Processing Policy
**Version v1.0 — December 28, 2026**

## 1. Data controller
The controller of your personal data is **Prakash Dowlani**, an individual based in Bogotá, Colombia.
Contact for privacy matters and to exercise your rights: **privacidad@findream.app**.

This policy applies to people who use FinDream from **Colombia** and from **Chile**.

## 2. What data we process

| Category | Data | Source |
|---|---|---|
| Account | Name, email address, user identifier, sign-in method (email and password or Google), email verification status | You, when you sign up; Google, if you sign in with Google |
| Profile | Name, email, phone (optional), country (Colombia or Chile), language | You |
| Financial information | Transactions (amount, date, description, category, payment method, installments), savings goals and contributions, budgets, fixed expenses and income, subscriptions, cards, accounts and loans (institution, type, limit, amount used), assets (name, value, platform), categories and payment methods | You, imports, email import and Finn |
| Files you upload | Statements, receipts and documents (PDF, Excel, CSV), photos, videos and Google Sheets. They are processed to extract transactions and **are not stored as files** in FinDream | You |
| Chat with Finn | Your messages, the recent chat history and context with your name, email and financial information. The chat **is not stored** in our database | You and the app |
| Email import (optional) | From the bank alerts you forward: amount, date, merchant or description, bank, sender domain and the **last 4 digits** of the card or account when the alert includes them; your forwarding address; the Gmail forwarding verification code or link. If an alert looks financial but is not recognized, we also store its **anonymized format** | Emails you forward |
| Support | Report type, your message, the screen you were on, language, country, app version, device or browser type, date, user identifier, and your email **only if you check** "You may contact me by email" | You and the app |
| Notifications | If you turn on budget notifications: browser permission and, for alerts when the app is closed, the device push subscription (technical address and keys), language and hide-amounts preference | Your browser |
| Technical usage | Daily count of artificial intelligence uses per user; technical data logged by servers (such as IP address and browser) | The app and providers |
| Acceptances | Version of the Terms and Policy you accepted, date, declaration of being of legal age, and authorizations for optional features | You |

We do not ask for bank passwords. We do not use analytics or advertising tools.

## 3. Why we use your data
1. To create and maintain your account.
2. To store, organize and show you your financial information, budgets, goals and reports.
3. To answer you through Finn and read statements, receipts, documents, videos and spreadsheets you choose to upload.
4. To propose transactions from bank alerts you forward, only if you turn on that feature.
5. To send you budget alerts, only if you turn on notifications.
6. To handle your reports and support requests.
7. To protect the app, prevent abuse and apply daily artificial intelligence limits.
8. To keep proof of your acceptances and authorizations.
9. To manage paid plans if they are offered in the future, informing you in advance.
10. To comply with legal obligations and respond to requests from authorities.

We do not sell your data or use it for third-party advertising.

## 4. Authorization and legal bases
- **Colombia:** we process your data with your **prior, express and informed authorization**, which you give by checking the acceptance box when you sign up. For optional features (email import, notifications, support contact) we ask for a specific action from you. You may withdraw your authorization and request deletion of your data at any time, unless there is a legal duty to keep it.
- **Chile:** we process your data with your **consent**, which you give by accepting this policy, and to provide the service you request. We designed this policy also taking into account Law 21.719, which enters into force on October 15, 2027.
- You are not required to turn on optional features. If you do not, you can use the rest of the app.

## 5. Artificial intelligence (Google Gemini)
When you use Finn or upload a statement, receipt, document, video or spreadsheet, the app sends the necessary content to the **Google Gemini API**, which FinDream uses in its **paid environment**, through our servers on Vercel. That content may include:
- your messages and the recent chat history;
- your name and email, and your financial information (recent transactions, goals, related budgets, cards and accounts, subscriptions, fixed expenses and assets);
- the text or image of documents and photos, or frames from the video;
- the content of the Google Sheets spreadsheet you choose to import.

We use this only to give you the answer or extract the transactions. FinDream does not store uploaded files or the chat in its database. Google processes the data under its Gemini API terms; for paid services, Google states that it does not use submitted content to improve its products. Artificial intelligence can make mistakes: please review the results.

We will ask you to confirm that you are aware of this before using Finn or document reading for the first time. We recommend not uploading documents with other people's data that is not needed.

## 6. Optional import from email (@findream.app)
If you turn on this feature and give us your authorization:
- Through **Cloudflare** (Email Routing and an Email Worker), we receive the emails you forward to your personal \`@findream.app\` address.
- We read them with templates, **without artificial intelligence**.
- **We do not store the original email.** We store only the transaction data: amount, date, merchant or description, bank, sender domain and, when the alert includes them, the **last 4 digits** of the card or account.
- If an alert looks financial but we do not recognize its format, we store the transaction as "not recognized" so you can enter it manually, and we store an **anonymized format** of the alert (with amounts, dates, names, numbers and emails replaced by placeholders) to improve reading. Anonymization is automatic and could, in uncommon cases, leave some data unreplaced; these formats are reviewed only by the person responsible for FinDream.
- Proposed transactions stay in "To confirm" and are deleted after **30 days** if you do not review them, through automatic deletion.
- If you use Gmail, we store the forwarding verification code or link to show it to you.
- You can turn the feature off, change your address or delete your data at any time. When you turn it off or delete your data, we delete your forwarding address and pending alerts.

## 7. Support
"Report a problem" reports are stored in our database and reviewed by FinDream's internal support team ("Soporte FinDream"). We do not send your transactions, balances or bank details with the report, although your message may contain whatever you write. Your email is stored only if you check the contact box.

## 8. Processors, third parties and international transfers
To work, FinDream uses providers that process data on our behalf or receive technical data:

| Provider | Purpose | Data |
|---|---|---|
| Google Firebase (Authentication and Cloud Firestore) | Accounts and database | Account, profile, financial information, email, support, notifications |
| Google Gemini API (paid environment) | Finn and reading documents, images and video | Messages, financial context, files |
| Google Sheets / Google account | Import a spreadsheet, only if you choose to | Content of the spreadsheet |
| Vercel | App hosting and servers that connect to Gemini, support, notifications and plans | Data passing through the app and servers; technical logs |
| Cloudflare | Receive emails forwarded to \`@findream.app\` | Forwarded bank alerts |
| Browser push services (for example Google, Apple or Mozilla) | Deliver push notifications | Alert content and technical subscription data |
| Google Fonts, jsDelivr, mindicador.cl and open.er-api.com | Fonts, PDF reader, UF value and exchange rate | Technical connection data, such as IP address |

These providers may store or process data **outside Colombia and Chile**, mainly in the United States. When we transfer data to other countries, we do so with providers that offer data protection commitments and security measures, and only for the purposes of this policy. By accepting this policy, you authorize these transfers to the extent required by law.

## 9. How long we keep your data

| Data | Period |
|---|---|
| Account, profile and financial information | While you have the account, or until you delete your data |
| "To confirm" email alerts | 30 days from receipt, or earlier if you confirm or discard them |
| Forwarding address and email settings | While the feature is active; deleted when you delete your data or account |
| Anonymized formats of unrecognized alerts | Up to 12 months from the last time that format was received |
| Support reports | Up to 12 months after they are handled |
| Daily artificial intelligence usage count | Up to 90 days |
| Push subscriptions | While notifications are on for that device |
| Acceptance records | While the account exists and up to 2 years after deletion, only as proof of authorization |
| Old documents stored by earlier versions under your email | Deleted when you delete your data or account |

Provider backups may keep data for a limited additional time, under their own terms, until they are overwritten.

## 10. Deleting your data or account
From **My Account › Privacy and data** you can:
- **Delete my data:** deletes your financial and profile information, email import data and data stored on that device. Your login stays active.
- **Delete my account:** deletes all of the above and your login.

When you delete your account, we also delete support reports, artificial intelligence usage counts, push subscriptions from all your devices, plan records and old documents linked to your email. If something cannot be deleted immediately, we will tell you when we respond to your request.

## 11. Your rights

**In Colombia** (Law 1581 of 2012 and Decree 1377 of 2013) you have the right to:
- know, update and rectify your data;
- request proof of the authorization you gave us;
- be informed, upon request, of how we have used your data;
- file complaints with the Superintendence of Industry and Commerce (SIC) after having submitted an inquiry or claim to us;
- withdraw your authorization and request deletion of your data, when there is no legal or contractual duty to keep it;
- access your data free of charge.

Deadlines in Colombia:
- **Inquiries:** we reply within **ten (10) business days** at most. If this is not possible, we will tell you before that period ends, explaining why and giving the response date, which will be no more than **five (5) additional business days**.
- **Claims:** we reply within **fifteen (15) business days** at most. If this is not possible, we will tell you before that period ends, explaining why and giving the response date, which will be no more than **eight (8) additional business days**.

**In Chile** (Law 19.628 and Law 21.719) you have the right to:
- access your data and know how we process it;
- rectify it if it is inaccurate or outdated;
- request its deletion or cancellation, and its blocking;
- object to certain processing;
- withdraw your consent;
- request portability of your data, under Law 21.719 once it enters into force.

While Law 19.628 is in force, we will reply within the deadlines it sets; under Law 21.719, the deadline will be 30 calendar days, extendable once. In any case, we will reply to requests from users in Chile within **15 business days** at most.

**How to exercise them:** write to **privacidad@findream.app** from your account email, stating your name, what you request and, if applicable, the data you want corrected. You can also delete your data or account directly from My Account. If you act on behalf of someone else, you must prove it.

## 12. Security
We apply reasonable measures to protect your data: each person can access only their own information; server functions require you to be signed in; the connection uses HTTPS encryption; servers use limited-access credentials. No system is completely secure. If a security incident affects your data, we will handle it and report it to the authorities and, where appropriate, to you, as required by applicable law.

As controller, Prakash Dowlani may access the database to operate and support the app. This access is limited to what is necessary.

## 13. Minors
FinDream is only for people aged **18 or older**. It is not directed at minors and we do not seek to process minors' data. When you sign up, you declare that you are 18 or older. If we learn that an account belongs to a minor, we will close it and delete its data. If you are a parent or guardian and believe a minor gave us their data, write to privacidad@findream.app.

## 14. Assignment or change of ownership
The controller plans to transfer in the future the ownership of FinDream to a company that the controller will incorporate. If this happens, we will notify you in the app or by email before the change takes effect, publish a new version of this policy, and the new controller will process your data for the same purposes, unless you are informed and, where required, asked for authorization for something different. If you do not agree, you can delete your account and data.

## 15. Changes to this policy
If we change this policy significantly, for example new purposes or new providers, we will notify you in the app or by email and, where appropriate, ask for new authorization. Each version shows its number and date.

## 16. Contact
**Prakash Dowlani** · Bogotá, Colombia · **privacidad@findream.app**
`;

export const textoPrivacidad = (idioma: IdiomaLegal): string => (idioma === 'EN' ? PRIVACIDAD_EN : PRIVACIDAD_ES);
