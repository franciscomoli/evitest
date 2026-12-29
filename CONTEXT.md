# Contexto de EviTest

Guía de continuidad para volver a trabajar en EviTest cuando se pierde el contexto de una conversación. Resume el producto, su arquitectura y el modo de trabajo. No reemplaza la documentación especializada ni define por sí sola el comportamiento vigente.

## Antes de empezar una tarea

1. Lee [AGENTS.md](AGENTS.md), [docs/DEVELOPMENT_CONTEXT.md](docs/DEVELOPMENT_CONTEXT.md) y [docs/DECISIONS.md](docs/DECISIONS.md). Consulta [README.md](README.md) para operación y [ios/README.md](ios/README.md) para el cliente iOS.
2. Revisa `git status --short --branch`, `git log -5 --oneline` y los cambios locales. No sobrescribas ni descartes trabajo que ya estaba en el árbol.
3. Sigue el flujo existente en el código, el esquema SQL, las migraciones y las pruebas. Los documentos sirven de mapa; no reemplazan a esas fuentes.
4. Si se cambia una regla de producto o una decisión persistente, actualiza `docs/DECISIONS.md` y, cuando corresponda, `docs/DEVELOPMENT_CONTEXT.md`. Actualiza este archivo solo si cambia el mapa general o el flujo para retomar el proyecto.
5. Respeta el alcance solicitado. No ejecutes pruebas, despliegues, commits ni pushes sin petición o autorización. No copies secretos, valores de `.env`, datos personales ni credenciales a documentación.

## Qué resuelve el producto

EviTest gestiona la ejecución de pruebas QA, sus evidencias y el avance de matrices funcionales. La web permite crear y revisar evidencias, extraer campos desde documentos con OCR, vincularlas a casos y ejecuciones, ver métricas y generar reportes. El cliente iOS permite capturar varias fotos por prueba, trabajar con borradores y reintentar envíos. También hay pruebas no funcionales, plantillas OCR, usuarios, auditoría, notificaciones e integración Jira.

## Mapa del repositorio

| Ruta | Responsabilidad |
| --- | --- |
| `frontend/index.html` | Esqueleto de la SPA y sus vistas principales. |
| `frontend/app.js` | Navegación, estado de pantalla, llamadas HTTP, traducciones, diálogos y renderizado de toda la web. No hay framework ni etapa de compilación. |
| `frontend/style.css` | Estilos responsive, tablas, formularios, diálogos y controles visuales. |
| `backend/server.js` | API Express, sesión y permisos, validación, persistencia, cifrado, auditoría y reglas de negocio. Es el archivo central y también sirve el frontend en ejecución directa. |
| `backend/schema.sql` | Esquema base y definición actual de tablas. |
| `backend/migrations/` y `backend/migrate.js` | Cambios incrementales; las migraciones se aplican en orden y quedan registradas en `qa_schema_migrations`. |
| `backend/database.js` | Pool MySQL/MariaDB, configuración de UTC y TLS. |
| `backend/documents.js` | OCR, normalización de campos, plantillas y generación de Word/Excel. |
| `backend/execution-model.js` | Resolución y asociación de proyectos, casos y ejecuciones; refresco de estados de ejecución. |
| `backend/jira-client.js` | Cliente Jira Cloud, extracción de clave del proyecto y operaciones de tareas, comentarios, adjuntos y transiciones. |
| `backend/push-notifications.js` | Tokens y envío APNs. La clave privada se configura exclusivamente en el backend. |
| `backend/k6-report.js` | Sanitización y visualización segura de reportes HTML de k6. |
| `ios/EviTestCapture/` | Aplicación SwiftUI de iPhone: API, sesión, captura, edición de imágenes, borradores, OCR y push. |
| `tests/` | Pruebas unitarias, API, navegador y pruebas funcionales con infraestructura temporal. |
| `compose.yaml`, `deploy/` | Servicios locales y configuración de Caddy. La configuración local puede tener archivos ignorados y overrides. |

## Arquitectura y ejecución

- **Web:** SPA JavaScript servida desde `frontend/`. En Compose, Caddy sirve archivos y proxy de `/api` al servicio `api`; navegador y API comparten origen.
- **API:** Node.js 24, Express 5 y `mysql2`. Cargas multipart manejadas por Multer; Sharp valida/normaliza imágenes. Tesseract con idioma español se instala en la imagen de API.
- **Datos:** MySQL 8 en la demo local; MariaDB es una opción documentada para QA. Tablas con prefijo `qa_`. Las fechas SQL se manejan en UTC.
- **iOS:** SwiftUI, iOS 17 o posterior. Consume la misma API y OCR del backend. La URL del servidor debe ser accesible desde el teléfono y coincidir con el origen configurado.
- **Reportes:** ExcelJS para XLSX y `docx` para DOCX. Los reportes guardados son instantáneas y sus descargas requieren sesión.
- **Servicios Compose:** `db` solo pertenece al perfil `demo-db`; `api` y `web` forman la aplicación. El acceso normal local documentado es `http://localhost:8787` y la API expone `/api/health`.
- Para iniciar la demo local, sigue los pasos de README. Antes de cambiar `.env`, conserva el `DATA_KEY` existente: perder o reemplazar esa clave impide descifrar contenido guardado.
- Con `DB_INIT=1`, la API crea el esquema y aplica migraciones. Con `DB_INIT=0`, el operador debe ejecutar las migraciones con credenciales de migración antes de desplegar el backend que las necesita.

## Dominio y relaciones

### Proyectos, equipos y laboratorios

- Cada proyecto tiene ID estable, nombre único y pertenece a un team. El nombre es editable, pero las relaciones usan IDs.
- Un usuario puede integrar varios teams. Un proyecto pertenece a uno. Administradores tienen alcance global; para Editor QA y Lector, la membresía limita los proyectos consultables y operables. El backend aplica ese límite, no solo la interfaz.
- Un laboratorio funcional (`qa_functional_labs`) pertenece a un proyecto y representa un ciclo. Su identidad es su ID. El nombre/ciclo es único dentro del proyecto según la restricción actual `UNIQUE(project, cycle)`.
- Crear un proyecto desde un laboratorio o una prueba no funcional requiere team: se asigna automáticamente si el usuario tiene uno, se selecciona si tiene varios; sin teams no puede crear el proyecto. Los teams se administran en Usuarios; la aplicación no permite borrarlos.

### Casos, evidencias y ejecuciones

- `qa_functional_cases` pertenece a laboratorio; la combinación laboratorio + ID de caso + variante es única. El mismo ID puede aparecer en laboratorios distintos.
- Un caso puede tener muchas evidencias. Las evidencias (`qa_evidence`) se asocian a ejecución y opcionalmente al ID interno del caso de matriz. El código de ejecución se resuelve dentro del contexto de proyecto, laboratorio/ciclo, caso y variante.
- Las fotos de evidencia se guardan cifradas. El modelo conserva una imagen principal/original y ajustada y admite hasta cinco fotos por evidencia (principal más imágenes adicionales); puede haber un adjunto documental. Descargas de imágenes y adjuntos pasan por rutas autenticadas.
- Una evidencia puede tener resultado (`Pendiente`, `Aprobado`, `Fallido`, `Bloqueado`) y estado de revisión (`Pendiente`, `Confirmada`). Son conceptos separados. El estado agregado de la matriz se calcula desde sus evidencias:
  - **Fallido:** al menos una evidencia con resultado Fallido.
  - **Bloqueado:** si no hay Fallido, al menos una evidencia Bloqueada.
  - **Aprobado:** hay al menos una evidencia y todas tienen resultado Aprobado y revisión Confirmada.
  - **Pendiente:** cualquier otro caso, incluidos casos sin evidencia.
- La variante de un caso puede cambiar aunque existan evidencias. Si no hay colisión, se actualiza el historial asociado y se consolidan ejecuciones coincidentes. El ID de caso queda bloqueado si ya tiene evidencias vinculadas. Copiar un caso copia campos del caso, pero no evidencias ni vínculo Jira; deja la variante vacía.
- El resumen del laboratorio muestra seis contadores: casos totales, ejecutados (al menos una evidencia), aprobados/pasados, fallidos, bloqueados y pendientes. Los porcentajes se calculan sobre casos totales; móvil y web conservan la fila en pantallas estrechas con desplazamiento horizontal.

### Otros módulos funcionales

- **Dashboard:** el proyecto agrega todos sus laboratorios; seleccionar laboratorio acota por ID. Las fechas filtran evidencias, no cambian el estado actual de la matriz. Los casos pendientes de resultado son casos sin evidencia. Analítica por función de negocio solo para Administrador.
- **No Funcionales:** registros de prueba por proyecto, con ejecución y categoría/herramienta; k6 es el flujo documentado. Se puede adjuntar un HTML y consultar una versión sanitizada junto con el original descargable.
- **Plantillas OCR:** Tipo 1 aplica zonas/etiquetas y reglas a la imagen; Tipo 2 mapea campos desde texto OCR corregible; Tipo 3 extrae campos mediante Regex. Web e iOS consumen el mismo backend. El texto OCR corregido se debe preservar en tipos 2/3.
- **Reportes:** exportar desde Evidencias produce detalle de evidencias. El reporte por proyecto/laboratorio resume ejecución y matriz. No mezclar ambos contratos. Los reportes guardados son archivos instantáneos.
- **Presencia:** ventana de actividad de 90 s en memoria por proceso API; no es persistencia ni presencia distribuida entre réplicas. Auditoría en vivo es opt-in desde Auditoría y debe detenerse al salir.
- **Idioma:** preferencia persistida por usuario, web en español, inglés y japonés. Toda vista web nueva debe conectarse al sistema de traducciones existente.

## Roles, seguridad y datos sensibles

Los valores persistidos de rol son `admin`, `editor` y `viewer` (UI: Administrador, Editor QA y Lector). Las rutas Express usan middlewares como `admin`, `edit`, autenticación y control de acceso al laboratorio/proyecto. Mantén comprobaciones tanto en la UI como en API.

- Las sesiones usan cookie HttpOnly, SameSite Strict y Secure en HTTPS; MySQL almacena hash del token. Las contraseñas se derivan con scrypt. El login está limitado por tasa.
- Los payloads de evidencia, imágenes y archivos sensibles se cifran con AES-256-GCM usando `DATA_KEY`. Esa clave debe permanecer fuera del repositorio y de logs. No regenerarla en una base que contenga datos cifrados.
- Los campos usados como metadatos/filtros SQL (por ejemplo proyecto, laboratorio, caso y estados) no son equivalentes a payload cifrado; usa identificadores QA y evita datos personales en ellos.
- Los reportes exportados quedan fuera del control de acceso de la app una vez descargados. Las máscaras de privacidad se aplican al generar Word; revisa la política y las pruebas antes de alterar exportaciones.
- Las rutas de imágenes/archivos deben mantener autenticación y autorización por team. No servir blobs desde rutas públicas.
- No mostrar ni copiar valores de `.env`, secretos Jira/APNs, claves de cifrado o archivos personales. Los logs operativos no deben volcar payloads ni credenciales.

## Integraciones externas

### Jira Cloud

- Cada laboratorio guarda su URL Jira. EviTest extrae la clave del proyecto desde esa URL; no usa una clave global ni necesita el ID del tablero para crear una tarea.
- Cada caso de matriz crea como máximo una tarea estándar, asignada al usuario autenticado de integración. La URL del ticket se persiste y muestra como solo lectura.
- El primer envío incluye datos del caso y evidencias existentes (fotos/archivos). Evidencias nuevas se agregan a la misma tarea como comentarios con enlaces y adjuntos. Las referencias por evidencia permiten reintentos sin duplicar tareas, comentarios ni adjuntos.
- Si el caso está Aprobado, el backend busca una transición Jira cuyo destino sea **Realizado** y la aplica. Si se aprueba luego, se puede pedir la transición desde la tarea vinculada. La sincronización guarda el estado para evitar repetirla.
- Configuración del backend por variables Jira documentadas en README; tokens con alcance requieren lectura de usuario/trabajo y escritura de trabajo. No registrar sus valores.
- Revisar `backend/jira-client.js`, `/api/functional-labs/:id/cases/:case/jira`, migraciones `013`, `015`, `017`, `tests/jira-client.test.mjs`, `tests/jira-mock.mjs` y flujos API antes de cambiar integración.

### Push APNs

- iOS registra token APNs asociado a una cuenta autenticada solo cuando la compilación y firma habilitan push y el usuario lo permite.
- El backend cifra tokens y los asocia a usuarios/dispositivo. Solo envía al cambio de estado agregado a Aprobado, Fallido o Bloqueado, a instalaciones habilitadas con acceso al proyecto; guardar otra vez el mismo estado no vuelve a notificar.
- APNs es opcional; falta de configuración o error de proveedor no debe deshacer la escritura de evidencia. La clave privada queda en el backend, nunca dentro de la app.
- Referencias: `backend/push-notifications.js`, migración `018-push-devices`, `ios/README.md`, `EviTestCaptureApp.swift` y endpoints `/api/push-devices`.

## Cliente iOS

- `EviTestCaptureApp.swift` define composición de vistas, sesión y notificaciones. `CaptureModel.swift` mantiene estado, borrador, persistencia local y envío. `CaptureAPI.swift` define tipos y cliente HTTP. `CapturePhotoEditor.swift` maneja edición/ajustes.
- Los borradores se guardan por servidor y cuenta en Application Support del iPhone; pueden recuperarse tras relanzar la app o expirar sesión. El token de sesión recordada se guarda en Keychain. Un envío admite reintento/idempotencia; fotos se normalizan a JPEG de hasta 1800 px de lado mayor.
- Una captura admite hasta cinco fotos, datos OCR por foto y ajustes por foto. No acoplar la persistencia de borradores a estado efímero de una vista.
- La URL remota requiere HTTPS; HTTP solo se acepta para hosts locales. Para cámara en web/móvil dentro de una red local, seguir la guía HTTPS del README.
- Teléfonos SMS recientes (máximo tres) son locales al iPhone y no se suben a la base.

## Convenciones para cambios

- Mantener la SPA sin framework y el estilo de módulos existente. `frontend/app.js` concentra mucha lógica; reutiliza helpers y el patrón de `load(view)`/render existente antes de agregar subsistemas paralelos.
- API: conservar validación de datos y uploads, autorización por rol/team, transacciones para escritura coherente, auditoría en las escrituras y límites/paginación existentes.
- DB: no editar una base compartida a mano como sustituto de migración. Añade una migración versionada, idempotente y compatible con instalaciones existentes; actualiza `schema.sql` si cambia el esquema final.
- Si una UI cambia, comprueba traducciones es/en/ja, estados vacíos/errores, roles, responsive y navegación de regreso. Para una regla nueva, cubre el módulo de pruebas relevante si el usuario pidió probar o la tarea lo requiere expresamente.
- No agregar librerías, scripts de despliegue, cambios de configuración externa ni eliminación de datos sin necesidad demostrada.

## Validación disponible (no ejecutar sin autorización)

Comandos definidos en `package.json`:

| Comando | Cobertura prevista |
| --- | --- |
| `npm run check` | Parseo de backend, documentos y frontend. |
| `npm test` | Pruebas unitarias de documentos/OCR, modelo de ejecución, Jira y reporte k6. |
| `npm run test:api` | Flujos HTTP con base temporal y mocks. |
| `npm run test:functional` | Infraestructura Docker, API, OCR, Jira mock y navegador Chromium. |
| `npm run test:coverage` | Cobertura unitaria de documentos. |
| `npm run security` | Auditoría npm y análisis Semgrep mediante Docker. |

Consulta README para requisitos y límites actuales; no asumas que una prueba corrió solo porque el comando existe.

## Documentos que contienen el detalle vigente

- [Decisiones persistentes](docs/DECISIONS.md): por qué se definieron reglas de identidad, estado de matriz, teams, privacidad, Jira, APNs y reportes.
- [Contexto de desarrollo](docs/DEVELOPMENT_CONTEXT.md): recorrido resumido de producto, flujos, arquitectura y reglas con más detalle.
- [Operación, QA y despliegue](README.md): variables disponibles por nombre, ambientes local/QA, migraciones, seguridad, reportes y pruebas.
- [Cliente iOS](ios/README.md): instalación, URL, captura, reintentos y configuración APNs.
- [Código fuente y pruebas](backend/, frontend/, ios/, tests/): comportamiento implementado, que prevalece ante contradicciones documentales.

Para entender la evolución histórica, usar `git log --oneline --decorate` y `git log --oneline -- backend/ frontend/ ios/`; no inferir que una función de un commit antiguo sigue activa sin revisar el HEAD actual.
