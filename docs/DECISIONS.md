# Decisiones funcionales y técnicas

Registro breve de decisiones que conviene preservar al continuar EviTest. Si una decisión cambia, anota la fecha, el motivo y el impacto, y actualiza `DEVELOPMENT_CONTEXT.md`.

## Identidad de proyectos y laboratorios

- Proyecto y laboratorio se referencian por IDs estables; el nombre es editable y no es una clave.
- El nombre del laboratorio es único dentro de cada proyecto. Se permite el mismo nombre en otro proyecto; por ejemplo, Salesforce/REGRESION y otro-proyecto/REGRESION son combinaciones distintas. El ID del laboratorio sigue siendo la identidad técnica para casos y evidencias.
- El esquema actual cumple esa regla con `UNIQUE (project, cycle)` y la API comunica el conflicto al crear o renombrar. Una migración futura podría cambiar la restricción a `UNIQUE (project_id, cycle)`; antes debe comprobar duplicados y preservar asociaciones legacy.
- Los nombres de proyecto actualmente son únicos en `qa_projects`; cambiar eso requeriría otra decisión y migración.
- Renombrar no debe romper evidencias, matriz, ejecuciones ni métricas.

## Estado de caso de matriz

- La combinación ID de caso + variante es única dentro del laboratorio (`UNIQUE(lab_id, case_id, variant)`); el mismo ID puede existir en otro laboratorio. La variante del caso se puede editar aunque tenga evidencias: si no existe ya esa combinación en otro caso del laboratorio, el cambio se propaga a todas sus evidencias vinculadas y se consolidan ejecuciones con el mismo código. Las evidencias se pueden editar individualmente después; las nuevas heredan la variante actual del caso. El ID del caso sigue bloqueado cuando existen evidencias vinculadas. Fecha: 2026-12-14. Motivo: permitir corregir y asignar variantes a todo el historial vinculado sin romper su asociación.
- Se puede copiar un caso desde la matriz para crear otro en el mismo laboratorio. La copia inicia con los campos editables del caso original, incluido el ID, pero con la variante vacía; no copia evidencias ni el vínculo Jira. Fecha: 2026-12-16. Motivo: reutilizar los datos del caso base al crear variantes sin replicar su historial de ejecución.
- Fallido: basta una evidencia Fallida.
- Bloqueado: si no hay evidencias Fallidas, basta una evidencia Bloqueada.
- Aprobado: existe al menos una evidencia y todas están Aprobadas y Confirmadas.
- Pendiente: no hay evidencias o no se cumplen las condiciones anteriores. Al cambiar el resultado de una evidencia, el laboratorio vuelve a calcular el estado del caso; la fila del caso y sus indicadores deben reflejarlo al volver desde Evidencias.
- El resumen del laboratorio muestra Casos totales, Casos ejecutados, Pasados, Fallidos, Bloqueados y Pendientes en una sola fila; en pantallas angostas se conserva la fila y se permite desplazamiento horizontal. Casos ejecutados y cada resultado muestran el porcentaje de casos sobre el total de la matriz junto al conteo, con tipografía menor; Casos totales muestra solo el conteo. Los porcentajes se redondean al entero más cercano y son 0% si la matriz no tiene casos.
- Fecha: 2026-12-14. Motivo: mostrar Bloqueado como resultado agregado del caso y reflejarlo en el resumen de laboratorio.
- iOS muestra el mismo resumen de ejecución de la matriz que la web: casos totales, ejecutados, pasados, fallidos, bloqueados y pendientes. Los resultados y los ejecutados incluyen porcentaje sobre el total; los indicadores filtran los casos al tocarlos y la fila se desplaza horizontalmente. Fecha: 2026-12-20. Motivo: permitir consultar avance y estados desde el laboratorio móvil.
- Con una firma iOS compatible y el permiso del usuario, iOS registra el dispositivo en APNs. Cuando el estado agregado de un caso cambia a Aprobado, Fallido o Bloqueado, se envía un push a las instalaciones registradas de usuarios activos con acceso al proyecto; no se repite si el caso se guarda de nuevo con el mismo estado. La clave APNs se configura solo en el backend. Fecha: 2026-12-20. Motivo: avisar al equipo cuando un caso llega a un estado de resultado final.

## Evidencias y OCR

- Los documentos y archivos se descargan pasando por una ruta autenticada.
- El original de una foto se conserva al editarla; una imagen filtrada se guarda como versión ajustada.
- Una evidencia web puede contener hasta cinco imágenes: una imagen principal compatible con el esquema existente y hasta cuatro fotos adicionales cifradas en `qa_evidence_images`. Se pueden seleccionar varias o pegar capturas desde el portapapeles; agregar fotos a una evidencia sincronizada reactiva la actualización del mismo ticket Jira. En los reportes Word las fotos adicionales respetan la misma selección de privacidad.
- En el editor web, los usuarios con permiso de edición pueden eliminar una imagen principal o adicional de forma individual desde su vista previa o miniatura; esto conserva el registro de evidencia y sus datos.
- Las fotos guardadas de una evidencia se pueden abrir en un visor tipo carrusel desde la imagen principal o una miniatura; el visor recorre la foto principal y las adicionales mediante controles, miniaturas y flechas del teclado, manteniendo los recursos bajo rutas autenticadas. Fecha: 2026-12-17. Motivo: revisar juntas todas las fotos asociadas a una evidencia sin abrirlas en pestañas separadas.
- Los tipos de plantilla 1/2/3 representan extracción desde imagen, mapeo de texto OCR corregible y extracción por Regex.
- Web e iOS comparten el OCR servido por backend para reducir diferencias entre resultados.

## Dashboard y reportes

- Proyecto seleccionado agrega todos sus laboratorios; laboratorio seleccionado restringe a ese laboratorio.
- Los casos pendientes de resultado son aquellos sin evidencias.
- Los indicadores del Dashboard hacen drill-down sin filtros; con filtros activos solo muestran métricas.
- El análisis de calidad por Función de negocio está disponible solo para Administradores. Agrupa casos de matriz una sola vez por función y usa el estado actual de matriz (Fallido si alguna evidencia falla; en su ausencia, Bloqueado si alguna evidencia está bloqueada; Aprobado si todas están aprobadas y confirmadas; Pendiente en los demás casos). Las tarjetas Casos con evidencia, En revisión, Aprobadas, Fallidas, Bloqueadas y Pendientes de resultado filtran también este análisis. En revisión incluye casos con al menos una evidencia pendiente de revisión; Pendientes de resultado son casos sin evidencia. La tasa de fallos es fallidos / (fallidos + aprobados); pendientes y bloqueados quedan fuera del denominador. Los filtros de proyecto y laboratorio aplican; las fechas, que filtran evidencias, no modifican el estado actual de la matriz.
- Reporte por proyecto/laboratorio resume ejecución y matriz por estado. Exportación desde Evidencias conserva el detalle de evidencias.

## Presencia online e idioma

- Presencia online es temporal, calculada desde actividad de sesiones en memoria y sin polling intensivo por usuario.
- El idioma es preferencia persistente de cada usuario; la aplicación web admite español, inglés y japonés. Las pantallas nuevas deben incluir traducciones y conservar su estado al navegar.
- Los números recientes de SMS se guardan localmente en iOS (máximo tres) y no se envían a la base de datos.

## Teams y acceso a proyectos

- Un usuario puede pertenecer a varios teams; un proyecto pertenece a un solo team. Los roles globales (Administrador, Editor QA y Lector) siguen definiendo las acciones permitidas, y la membresía de team limita los proyectos visibles y operables.
- El Administrador conserva acceso global. Las cuentas nuevas sin equipos no ven proyectos hasta que se les asignen teams; las cuentas existentes se migran a Fidelidad para mantener acceso y el proyecto `P-APP_IOS` se asigna a Ecommerce. Los demás proyectos existentes se asignan a Fidelidad.
- El menú Usuarios permite crear teams y asignar uno o varios teams a cada usuario. Los teams no se pueden eliminar ni renombrar desde la aplicación.
- Funcionales y No Funcionales comparten el catálogo de proyectos. Un proyecto nuevo se puede crear al guardar un laboratorio funcional o una prueba no funcional y debe asociarse a un team. Un usuario con un solo team lo usa implícitamente; si pertenece a varios, selecciona uno; sin membresía no puede crear el proyecto. Elegir un proyecto existente conserva su team. Fecha: 2026-12-15. Motivo: crear y reutilizar proyectos desde ambos flujos sin exponer sus datos a otros teams.
- El backend aplica el alcance por proyecto a matrices, evidencias y adjuntos, dashboard, pruebas no funcionales y reportes. El alcance no depende de los filtros de la web.
- Cada proyecto pertenece a un solo team. Se conserva la unicidad del nombre de laboratorio dentro del proyecto; cambiar de team no cambia el ID del proyecto ni sus laboratorios, casos o evidencias.
- Fecha: 2026-12-09. Motivo: separar datos por dominio (Fidelidad/Ecommerce) sin cambiar el catálogo de proyectos ni el modelo proyecto-laboratorio.

## Integración de casos con Jira

- Un caso de la matriz EviTest crea como máximo una tarea Jira estándar, asignada a la cuenta autenticada por `TOKEN_JIRA`/`JIRA_EMAIL` (el `accountId` se resuelve con `/myself`); no se requiere QAlity. El destino se obtiene de la URL de proyecto o tablero Jira guardada en cada laboratorio. EviTest extrae la clave del proyecto de la URL; varios laboratorios pueden apuntar al mismo proyecto. No se usa fallback global por `JIRA_PROJECT_KEY`, y el ID del tablero no es necesario para crear la tarea. El token con alcance requiere `read:jira-user`, `read:jira-work` y `write:jira-work`.
- El issue incluye el caso y las evidencias existentes: imágenes originales y archivos adjuntos. La URL mostrada en el caso es de solo lectura y se llena con la respuesta de Jira después de crear la tarea.
- Cada caso usa un marcador único en Jira para recuperar una creación cuyo resultado de red se haya perdido y evitar duplicados. Un envío queda bloqueado cuando la tarea y sus adjuntos se sincronizan correctamente; los fallos dejan disponible el reintento.
- Fecha: 2026-12-10. Motivo: enlazar casos y evidencias con Jira sin requerir QAlity Plus, asignar la tarea a la cuenta que crea la integración y determinar el destino por laboratorio.
- Una sincronización exitosa registra qué evidencias llegaron al ticket. Las evidencias creadas después quedan pendientes y reactivan **Actualizar Jira**; esa acción conserva la misma tarea, actualiza su descripción con el estado actual del caso y adjunta solo las evidencias nuevas. Los reintentos omiten adjuntos que Jira ya recibió. La migración `015-jira-evidence-sync` marca como sincronizadas las evidencias que ya pertenecían a tareas con estado enviado.
- Fecha: 2026-12-14. Motivo: permitir agregar evidencia a una tarea Jira existente sin crear tareas duplicadas.
- Al actualizar una tarea ya vinculada, las nuevas evidencias se publican como comentarios de Jira junto con sus datos y enlaces clicables a sus imágenes y archivos adjuntados. La descripción se conserva. La referencia estable por evidencia permite reintentar sin duplicar comentarios ni adjuntos. Fecha: 2026-12-21. Motivo: mantener el historial incremental de evidencia visible como comentarios y conservar intacta la descripción original del caso.
- Para cada caso con tarea Jira, la matriz muestra el enlace **Abrir tarea Jira** y junto a él la clave del ticket (por ejemplo, `DAME-561`). Fecha: 2026-12-21. Motivo: identificar el issue enlazado sin abrirlo.
- El Excel de resumen generado desde **Reportes** incluye una columna **Ticket Jira** con la URL clicable de cada caso vinculado. Los casos sin ticket muestran un guion. El resumen por estado incluye Aprobado, Fallido, Bloqueado y Pendiente, con su porcentaje sobre el total de casos, además de la cantidad y porcentaje de casos ejecutados (casos con al menos una evidencia). En la matriz, **Evidencias** queda al final. Excel es el formato preseleccionado en los diálogos de reporte. Fecha: 2026-12-23. Motivo: comparar la distribución y el avance de ejecución, y abrir los tickets desde la matriz exportada.
- Cuando el resultado agregado de un caso es **Aprobado**, al enviarlo o actualizarlo EviTest debe usar una transición disponible de Jira cuyo estado destino sea **Realizado**. Los tickets vinculados antes de la aprobación permiten solicitar la transición desde **Marcar Realizado en Jira**. Guardar el estado de Jira evita repetir la transición; si el flujo no ofrece ese destino, se informa el error y se conserva la opción de reintentar. La migración `017-jira-completion-status` agrega el estado sincronizado.
- Fecha: 2026-12-16. Motivo: reflejar en Jira que los casos aprobados por QA están realizados.

## Ejecuciones automatizadas Allure

- Los ZIP de reportes Allure se importan como ejecuciones inmutables asociadas a un laboratorio. La vista muestra resultados y adjuntos sin modificar los casos de matriz ni las evidencias manuales. Solo Administrador y Editor QA pueden importar; la lectura sigue los permisos por team.
- En el resumen de Funcionales, el total de pruebas Allure se muestra debajo del total de casos de matriz. Los tres indicadores visuales suman passed a Aprobado, failed/broken a Fallido y skipped a Bloqueado. No se modifica el estado persistido de los casos. Fecha: 2026-12-29. Motivo: consultar avance manual y automatizado en el mismo resumen sin fusionar sus datos persistidos.
- El ZIP debe contener `widgets/summary.json` y `data/test-cases`; se limita a 128 MB comprimido, 300 MB expandido y 48 MB por archivo. Resultados y adjuntos se cifran con `DATA_KEY`. El HTML/JavaScript del archivo no se ejecuta dentro del origen EviTest. Fecha: 2026-12-29. Motivo: visualizar corridas automatizadas con contexto de laboratorio sin mezclar sus estados con la ejecución manual.
