# Decisiones funcionales y técnicas

Registro breve de decisiones que conviene preservar al continuar EviTest. Si una decisión cambia, anota la fecha, el motivo y el impacto, y actualiza `DEVELOPMENT_CONTEXT.md`.

## Identidad de proyectos y laboratorios

- Proyecto y laboratorio se referencian por IDs estables; el nombre es editable y no es una clave.
- El nombre del laboratorio es único dentro de cada proyecto. Se permite el mismo nombre en otro proyecto; por ejemplo, Salesforce/REGRESION y otro-proyecto/REGRESION son combinaciones distintas. El ID del laboratorio sigue siendo la identidad técnica para casos y evidencias.
- El esquema actual cumple esa regla con `UNIQUE (project, cycle)` y la API comunica el conflicto al crear o renombrar. Una migración futura podría cambiar la restricción a `UNIQUE (project_id, cycle)`; antes debe comprobar duplicados y preservar asociaciones legacy.
- Los nombres de proyecto actualmente son únicos en `qa_projects`; cambiar eso requeriría otra decisión y migración.
- Renombrar no debe romper evidencias, matriz, ejecuciones ni métricas.

## Estado de caso de matriz

- Fallido: basta una evidencia Fallida.
- Aprobado: existe al menos una evidencia y todas están Aprobadas y Confirmadas.
- Pendiente: no hay evidencias o no se cumplen las condiciones anteriores.

## Evidencias y OCR

- Los documentos y archivos se descargan pasando por una ruta autenticada.
- El original de una foto se conserva al editarla; una imagen filtrada se guarda como versión ajustada.
- Los tipos de plantilla 1/2/3 representan extracción desde imagen, mapeo de texto OCR corregible y extracción por Regex.
- Web e iOS comparten el OCR servido por backend para reducir diferencias entre resultados.

## Dashboard y reportes

- Proyecto seleccionado agrega todos sus laboratorios; laboratorio seleccionado restringe a ese laboratorio.
- Los casos pendientes de resultado son aquellos sin evidencias.
- Los indicadores del Dashboard hacen drill-down sin filtros; con filtros activos solo muestran métricas.
- El análisis de calidad por Función de negocio está disponible solo para Administradores. Agrupa casos de matriz una sola vez por función y usa el estado actual de matriz (Fallido si alguna evidencia falla; Aprobado si todas están aprobadas y confirmadas; Pendiente en los demás casos). La tasa de fallos es fallidos / (fallidos + aprobados); pendientes quedan fuera del denominador. Los filtros de proyecto y laboratorio aplican; las fechas, que filtran evidencias, no modifican el estado actual de la matriz.
- Reporte por proyecto/laboratorio resume ejecución y matriz por estado. Exportación desde Evidencias conserva el detalle de evidencias.

## Presencia online e idioma

- Presencia online es temporal, calculada desde actividad de sesiones en memoria y sin polling intensivo por usuario.
- El idioma es preferencia persistente de cada usuario; la aplicación web admite español, inglés y japonés. Las pantallas nuevas deben incluir traducciones y conservar su estado al navegar.
- Los números recientes de SMS se guardan localmente en iOS (máximo tres) y no se envían a la base de datos.

## Teams y acceso a proyectos

- Un usuario puede pertenecer a varios teams; un proyecto pertenece a un solo team. Los roles globales (Administrador, Editor QA y Lector) siguen definiendo las acciones permitidas, y la membresía de team limita los proyectos visibles y operables.
- El Administrador conserva acceso global. Las cuentas nuevas sin equipos no ven proyectos hasta que se les asignen teams; las cuentas existentes se migran a Fidelidad para mantener acceso y el proyecto `P-APP_IOS` se asigna a Ecommerce. Los demás proyectos existentes se asignan a Fidelidad.
- El menú Usuarios permite crear teams y asignar uno o varios teams a cada usuario. Los teams no se pueden eliminar ni renombrar desde la aplicación.
- El proyecto queda asociado al team cuando un administrador crea su primer laboratorio. Un usuario con un solo team usa ese team implícitamente; si pertenece a varios, elige uno al crear un proyecto/laboratorio. Sin membresía no puede crear el proyecto ni el laboratorio. Los proyectos existentes conservan su team.
- El backend aplica el alcance por proyecto a matrices, evidencias y adjuntos, dashboard, pruebas no funcionales y reportes. El alcance no depende de los filtros de la web.
- Cada proyecto pertenece a un solo team. Se conserva la unicidad del nombre de laboratorio dentro del proyecto; cambiar de team no cambia el ID del proyecto ni sus laboratorios, casos o evidencias.
- Fecha: 2026-12-09. Motivo: separar datos por dominio (Fidelidad/Ecommerce) sin cambiar el catálogo de proyectos ni el modelo proyecto-laboratorio.

## Integración de casos con Jira

- Un caso de la matriz EviTest crea como máximo una tarea Jira estándar, asignada a la cuenta autenticada por `TOKEN_JIRA`/`JIRA_EMAIL` (el `accountId` se resuelve con `/myself`); no se requiere QAlity. El destino se obtiene de la URL de proyecto o tablero Jira guardada en cada laboratorio. EviTest extrae la clave del proyecto de la URL; varios laboratorios pueden apuntar al mismo proyecto. No se usa fallback global por `JIRA_PROJECT_KEY`, y el ID del tablero no es necesario para crear la tarea. El token con alcance requiere `read:jira-user`, `read:jira-work` y `write:jira-work`.
- El issue incluye el caso y las evidencias existentes: imágenes originales y archivos adjuntos. La URL mostrada en el caso es de solo lectura y se llena con la respuesta de Jira después de crear la tarea.
- Cada caso usa un marcador único en Jira para recuperar una creación cuyo resultado de red se haya perdido y evitar duplicados. Un envío queda bloqueado cuando la tarea y sus adjuntos se sincronizan correctamente; los fallos dejan disponible el reintento.
- Fecha: 2026-12-10. Motivo: enlazar casos y evidencias con Jira sin requerir QAlity Plus, asignar la tarea a la cuenta que crea la integración y determinar el destino por laboratorio.
