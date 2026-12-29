# Contexto de desarrollo de EviTest

Este documento conserva el contexto útil del producto entre conversaciones. No es una especificación inmutable: verifica el código, `backend/schema.sql`, las migraciones y las pruebas antes de hacer cambios. Registra aquí las decisiones nuevas que afecten el comportamiento futuro.

## Propósito

EviTest gestiona pruebas QA, evidencias y ejecuciones POS. Una persona puede capturar evidencia desde la web o iOS, asociarla a un proyecto, laboratorio, caso y ejecución, revisar los datos extraídos y consultar el avance desde un computador. Los documentos y reportes se sirven autenticados.

## Arquitectura

- **Web:** SPA sin framework en `frontend/`; `app.js` controla navegación, peticiones, traducción y renderizado. `style.css` contiene el diseño responsive.
- **API:** Node.js y Express en `backend/server.js`. MySQL/MariaDB se accede mediante `mysql2`; los cambios de esquema incrementales están en `backend/migrations/` y se coordinan desde `backend/migrate.js`.
- **Entrega web:** Caddy sirve `frontend/` y reenvía `/api` a la API. Docker Compose levanta los servicios web, API y, para el entorno local demo, MySQL.
- **iOS:** aplicación SwiftUI bajo `ios/`. Consulta `ios/README.md` para build, firma, conexión y captura móvil.
- **Documentos y OCR:** `backend/documents.js` contiene extracción, normalización y creación de Excel/Word. El OCR web y móvil usa la API.
- **Pruebas:** `tests/` incluye pruebas unitarias, API y navegador. Comandos en `package.json` y guía en `README.md`.

## Modelo y reglas de negocio importantes

- Un **Proyecto** tiene identidad propia y nombre editable. Su ID debe conservarse al renombrarlo.
- Un **Laboratorio** pertenece a un proyecto y tiene ID propio. Su nombre debe ser único dentro de ese proyecto; puede repetirse en otro proyecto. La identidad técnica de referencias y vínculos es el ID del laboratorio, no su nombre.
- El comportamiento anterior ya está aplicado: `qa_functional_labs` declara `UNIQUE (project, cycle)` y la API presenta un conflicto si se intenta repetir la combinación al crear o renombrar. La restricción usa actualmente el nombre del proyecto y del laboratorio; si se normaliza en el futuro, migrarla a `UNIQUE (project_id, cycle)` comprobando primero duplicados y manteniendo los vínculos existentes.
- Los nombres de proyecto tienen actualmente una restricción `UNIQUE` en `qa_projects`; confirmar antes de cambiar esa regla.
- Un laboratorio contiene **Casos funcionales**. Las evidencias se vinculan al caso y a una ejecución; un caso puede tener varias evidencias.
- En la matriz del laboratorio y en el modal del nombre de caso, **Ver evidencias** aparece solo cuando hay registros y abre la bandeja filtrada por el caso.
- Dentro de un laboratorio, el ID + variante del caso son únicos, y el mismo ID puede repetirse en otro laboratorio. La variante del caso es editable aunque tenga evidencias; si la combinación nueva no existe, se actualizan las evidencias vinculadas y se consolidan ejecuciones con el mismo código. Las evidencias se pueden editar individualmente después, y las nuevas heredan la variante actual del caso. El ID del caso permanece bloqueado si tiene evidencia vinculada.
- En la matriz, un caso se puede copiar para crear otro en el mismo laboratorio. El formulario copia sus campos, incluido el ID, permite cambiarlos y deja la variante vacía; la copia no duplica evidencias ni vínculo con Jira.
- Regla del estado de un caso de matriz: **Fallido** si al menos una evidencia está fallida; en ausencia de Fallido, **Bloqueado** si al menos una evidencia está bloqueada; **Aprobado** únicamente si hay evidencia y todas están Aprobadas y Confirmadas; en los demás casos queda **Pendiente**. Los casos sin evidencia están pendientes. Al volver de Evidencias al laboratorio, la vista consulta de nuevo estos estados.
- El resumen de ejecución del laboratorio incluye los seis indicadores de casos (totales, ejecutados, pasados, fallidos, bloqueados y pendientes) en una sola fila; en pantallas angostas se desplaza horizontalmente. Ejecutados, pasados, fallidos, bloqueados y pendientes muestran su porcentaje sobre el total de casos, junto al número y en tipografía menor; Casos totales solo muestra el número.
- La vista de laboratorio en iOS muestra los mismos seis indicadores, con porcentajes sobre el total y desplazamiento horizontal. Al tocar un indicador filtra los casos de la matriz; tocarlo otra vez o elegir Casos totales limpia el filtro.
- El resultado de una ejecución puede diferir del estado de revisión de una evidencia. Mantén ambos conceptos separados.
- En el Dashboard, el proyecto abarca todos sus laboratorios; al elegir laboratorio se acota a ese ID. Las tarjetas de resumen sirven como navegación a detalle cuando no hay filtros; con filtros aplicados son indicadores.
- Los filtros de fechas del Dashboard aplican a evidencias. Los pendientes de resultado son casos de matriz con cero evidencias.
- En el Dashboard, los administradores ven análisis por Función de negocio: casos fallidos, aprobados, bloqueados y pendientes, además de tasa de fallos por casos ejecutados. Las tarjetas Casos con evidencia, En revisión, Aprobadas, Fallidas, Bloqueadas y Pendientes de resultado filtran también este análisis. Estos conteos siguen el estado actual de matriz; los filtros de proyecto y laboratorio se aplican, pero el rango de fechas de evidencia no cambia esos estados. Cada caso de matriz cuenta una vez.
- El flujo de Evidencias general permite seleccionar el contexto. Desde el detalle de una matriz, la nueva evidencia hereda proyecto, laboratorio y caso.

## Flujos principales

### Evidencias

La bandeja permite buscar por caso, variante, nombre de evidencia y campos del documento, además de filtros avanzados. Una evidencia web admite hasta cinco imágenes: conserva una imagen principal y almacena las adicionales en `qa_evidence_images`. En el editor web se pueden seleccionar varias fotos o pegar capturas desde el portapapeles con Ctrl+V/Cmd+V; el usuario puede abrir la foto principal o cualquier miniatura en un visor con carrusel y recorrer todas las imágenes guardadas de esa evidencia. Los usuarios con permiso de edición pueden eliminar individualmente una foto guardada desde la papelera superpuesta en su previsualización o miniatura. Las imágenes adicionales se cifran y se sirven por rutas autenticadas, se incluyen en Word según la configuración de privacidad y se adjuntan a Jira; si se agregan tras una sincronización, la acción **Actualizar Jira** vuelve a quedar disponible. Las fotos, adjuntos y datos sensibles deben seguir el control de acceso y el cifrado del backend; no expongas rutas públicas directas a archivos.

### Plantillas OCR

- **Tipo 1:** aplica las reglas de plantilla desde la imagen.
- **Tipo 2:** aplica el mapeo a partir del texto OCR que el usuario puede revisar y corregir.
- **Tipo 3 · Regex:** extrae campos desde el texto OCR usando expresiones regulares.
- La vista previa OCR web e iOS debe usar el mismo resultado del backend. Conserva el texto corregido al aplicar los tipos 2 y 3.
- La mejora de contraste está activada por defecto en web e iOS; el usuario puede desactivarla para comparar.

### Reportes

- La exportación desde Evidencias genera un detalle de evidencias en Word o Excel y conserva sus controles de privacidad.
- El reporte creado desde **Reporte por proyecto o laboratorio** es un resumen de ejecución: encabezado con proyecto, laboratorio y fecha; conteos por estado; y matriz de casos con estado y cantidad de evidencias.
- El Excel de resumen incluye **Aprobado**, **Fallido**, **Bloqueado** y **Pendiente** en el conteo y porcentaje por estado, y la cantidad y porcentaje de casos ejecutados (casos con al menos una evidencia). La matriz agrega **Ticket Jira** como enlace clicable y deja **Evidencias** al final. Excel es el formato preseleccionado en los diálogos de reporte.
- Si el reporte cambia, conserva separados el resumen de ejecución y la exportación detallada de evidencias.

### Ejecuciones automatizadas Allure

- En el detalle de un laboratorio, Administrador y Editor QA pueden importar un ZIP de la carpeta generada por Allure. Se requiere `widgets/summary.json` y `data/test-cases`; el ZIP admite hasta 128 MB, el contenido descomprimido hasta 300 MB y cada archivo hasta 48 MB.
- Cada importación crea una ejecución histórica independiente del estado de la matriz y de las evidencias manuales. La vista presenta conteos, duración, filtros por estado/nombre/suite y detalle de pasos, errores, parámetros y adjuntos.
- En el listado de Funcionales, Casos conserva el total de la matriz y muestra debajo el total de pruebas Allure de la última importación. Los tres indicadores suman passed a Aprobado, failed y broken a Fallido, y skipped a Bloqueado. Estos agregados son visuales y no cambian los estados de la matriz.
- Los resultados y adjuntos importados se cifran con `DATA_KEY`; su lectura aplica la autorización del proyecto por team. Los adjuntos se sirven desde rutas autenticadas. El reporte HTML/JavaScript incluido no se ejecuta dentro del origen de EviTest.
- La URL externa Allure del laboratorio continúa disponible para reportes publicados. Para la importación, revisar `backend/allure-report.js`, migración `019-allure-runs` y endpoints `/api/functional-labs/:id/allure-runs`.

### Usuarios, roles y auditoría

- Roles existentes: Administrador, Editor QA y Lector. Las restricciones deben aplicarse tanto en UI como en API.
- El acceso a proyectos se organiza por Teams: cada usuario puede pertenecer a varios; cada proyecto pertenece a un único team. En Usuarios, el administrador puede crear teams y asignarlos a usuarios; no puede eliminarlos desde la aplicación. Funcionales y No Funcionales comparten el catálogo de proyectos. Al crear un laboratorio o una prueba no funcional se puede elegir un proyecto accesible o crear uno nuevo. El proyecto nuevo requiere team: se elige si el usuario es administrador o pertenece a varios teams, y se asigna implícitamente si pertenece a uno. Los proyectos existentes conservan su team y solo son visibles para sus miembros. El administrador tiene acceso global; las cuentas nuevas sin equipos no ven proyectos hasta ser asignadas. La migración inicial asigna `P-APP_IOS` a Ecommerce y los demás proyectos existentes a Fidelidad.
- Las APIs deben filtrar por team los proyectos, laboratorios, casos, evidencias y adjuntos, dashboard, pruebas no funcionales y reportes. No basta con ocultar proyectos en la interfaz.
- La presencia online es efímera y se mantiene en memoria; una sesión se considera activa durante la ventana de actividad definida por backend. El contador del menú y la columna online/offline para administradores reutilizan esa presencia.
- El log en vivo de aplicación es opt-in desde Auditoría y debe apagarse al salir de esa vista. Las métricas de DB no deben ejecutar consultas pesadas por cada fila de auditoría.
- La integración Jira crea una única tarea estándar por caso de matriz, asignada a la cuenta autenticada por `TOKEN_JIRA`/`JIRA_EMAIL` (el `accountId` se resuelve con `/myself`); el campo URL del ticket en el caso es de solo lectura y refleja la tarea creada. En la matriz, cada caso enlazado muestra **Abrir tarea Jira** y, al lado, la clave de su issue. En el envío inicial, la descripción incluye los datos del caso y las evidencias existentes, y sus imágenes originales y archivos se adjuntan a la tarea. Después del primer envío, las evidencias nuevas reactivan **Actualizar Jira**; la misma tarea conserva su descripción y cada evidencia nueva se publica en un comentario con sus datos y enlaces clicables a las imágenes y archivos adjuntados a la tarea. La sincronización usa una referencia por evidencia para que los reintentos no dupliquen comentarios ni adjuntos. Si el resultado agregado del caso es **Aprobado**, el envío o actualización busca una transición de flujo cuyo destino sea **Realizado** y la aplica; los casos ya enviados que se aprueban después permiten solicitar esa transición desde el mismo botón. El estado aplicado queda registrado con la sincronización. Cada laboratorio guarda su propia URL de proyecto o tablero Jira; EviTest extrae la clave del proyecto de esa URL, y varios laboratorios pueden usar la misma clave. El ID del tablero no se necesita al crear una tarea. Jira Cloud se configura en el backend con `TOKEN_JIRA`, `JIRA_EMAIL` y `JIRA_SITE_URL`. Los tokens con alcance requieren `read:jira-user`, `read:jira-work` y `write:jira-work`.

### Cliente iOS

- Usa el mismo backend y respeta `PUBLIC_ORIGIN`. Consulta `ios/README.md` antes de tocar instalación o captura.
- Con Push Notifications habilitado en la firma iOS, EviTest registra el token APNs después de obtener permiso y asociarlo a la sesión autenticada. El backend cifra el token, lo vincula a la cuenta y notifica solo instalaciones de cuentas habilitadas con acceso al proyecto cuando el estado agregado de un caso cambia a Aprobado, Fallido o Bloqueado. Errores o falta de configuración APNs no revierten escrituras de evidencias. La clave APNs permanece como secreto del backend; equipos personales de Apple no admiten la capacidad push.
- Los filtros de foto (invertir, sepia y limpiar fondo) producen una versión ajustada junto con el original.
- Los últimos tres números SMS se guardan localmente en el iPhone, no en la base de datos.
- La vista Proto muestra el contador online para administradores.

## Historial de producto

La conversación original empezó con el despliegue local de backend/web, la conexión iOS y el uso de `PUBLIC_ORIGIN` y `DATA_KEY`. Después el producto evolucionó en estas etapas; el historial Git conserva los cambios exactos por commit:

1. Captura, búsqueda y revisión de evidencias POS; OCR de boletas; exportación Word/Excel; login, roles y auditoría.
2. Matrices funcionales por proyecto/laboratorio, asociación de evidencias a casos y avance por Aprobado/Fallido/Pendiente.
3. Dashboard con filtros de proyecto/laboratorio y métricas de ejecución; renombrado por IDs estables, fechas y drill-down de indicadores.
4. Cliente iOS para capturas, reintentos, OCR compartido, plantillas por texto/regex, filtros de imagen, estado online y números SMS locales.
5. Adjuntos PDF/DOCX con descargas autenticadas, administración/auditoría, log en vivo y métricas de almacenamiento.
6. Preferencia de idioma por usuario (español, inglés y japonés en la aplicación web); ajustes de traducción, búsqueda, presencia y reportes resumen por estado.

Para ver los commits y sus detalles:

```sh
git log --oneline --decorate
git log --oneline -- frontend/ backend/ ios/
```

## Entorno local y validación

Desde la raíz, el flujo recomendado está en `README.md`. El comando habitual para levantar MySQL demo, API y web es:

```sh
docker compose --profile demo-db up --build -d --wait
```

No regeneres `DATA_KEY` para una base con datos cifrados, y no sustituyas valores reales de `PUBLIC_ORIGIN` sin consultar el entorno deseado. Los `.env` locales están excluidos de Git.

Comandos definidos actualmente:

```sh
npm run check
npm test
npm run test:api
npm run test:functional
```

La suite funcional requiere Docker. Antes de migrar o desplegar, verifica el entorno y los comandos documentados en el README; local, QA y producción no comparten automáticamente los datos.
