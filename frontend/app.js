const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
const main = $('#main')
const modal = $('#modal')
const dialog = $('#dialog-content')
const imageViewer = $('#evidence-image-viewer')
const roles = { admin: 'Administrador', editor: 'Editor QA', viewer: 'Lector' }
const views = { dashboard: 'Dashboard', evidences: 'Evidencias', functional: 'Pruebas funcionales',
  nonFunctional: 'No Funcionales', security: 'Seguridad',
  reports: 'Reportes', templates: 'Plantillas OCR', audit: 'Auditoría', users: 'Usuarios', account: 'Mi cuenta' }
const types = ['Boleta', 'Comprobante de pago', 'Nota de crédito', 'Otro', 'Loyalty members view', 'transaction amount view']
const results = ['Pendiente', 'Aprobado', 'Fallido', 'Bloqueado']
const groups = { caseId: 'Caso de prueba', type: 'Tipo de documento', date: 'Fecha del documento', status: 'Estado de ejecución' }
const fields = {
  name: 'Nombre de la evidencia', type: 'Tipo de documento', folio: 'Folio', date: 'Fecha del documento',
  time: 'Hora', total: 'Total', store: 'Tienda', terminal: 'Caja o terminal', payment: 'Medio de pago',
  originalFolio: 'Folio de venta original', project: 'Proyecto', cycle: 'Laboratorio', caseId: 'ID de caso',
  variant: 'Variante', execution: 'Ejecución', result: 'Resultado', environment: 'Ambiente',
  testUser: 'Usuario de prueba', observations: 'Observaciones', memberid: 'Member ID'
}
const english = {
  'Vista previa de evidencias': 'Evidence preview', 'Imagen anterior': 'Previous image',
  'Imagen siguiente': 'Next image', 'Todas las evidencias': 'All evidence images',
  'Abrir vista previa de imágenes': 'Open image preview', 'Abrir foto': 'Open photo',
  'Ver imagen': 'View image', 'Ver imagen original': 'View original image', 'Evidencia': 'Evidence', 'Cerrar': 'Close',
  'Calidad por función de negocio': 'Quality by business function',
  'Estado actual de casos por función. Los filtros de proyecto y laboratorio aplican; las fechas no alteran la matriz.':
    'Current case status by function. Project and lab filters apply; dates do not change matrix status.',
  'Fallidos por función de negocio': 'Failed cases by business function',
  'Tasa de fallos y casos ejecutados': 'Failure rate and executed cases',
  'Detalle por función de negocio': 'Business function details', 'Función de negocio': 'Business function',
  'Aprobados': 'Passed', 'Tasa de fallos': 'Failure rate', 'Sin función de negocio': 'No business function',
  'No hay casos funcionales para estos filtros.': 'No functional cases match these filters.',
  'Ver casos de esta función': 'View cases for this function', 'Casos de la función:': 'Cases for function:',
  'Abrir matriz': 'Open matrix', 'Matriz': 'Matrix',
  'GESTIÓN DE PRUEBAS': 'Test Management',
  'Dashboard': 'Dashboard', 'Evidencias': 'Evidence', 'Pruebas funcionales': 'Functional tests',
  'No Funcionales': 'Non-functional', 'Limpiar filtros': 'Clear filters',
  'Seguridad': 'Security', 'Reportes': 'Reports',
  'Plantillas OCR': 'OCR templates', 'Auditoría': 'Audit', 'Usuarios': 'Users', 'Mi cuenta': 'My account',
  'Administrador': 'Administrator', 'Editor QA': 'QA editor', 'Lector': 'Viewer',
  'Iniciar sesión': 'Sign in', 'Accede a tu espacio de pruebas.': 'Access your testing workspace.',
  'Correo electrónico': 'Email', 'Contraseña': 'Password', 'Ingresar': 'Sign in', 'Cerrar sesión': 'Sign out',
  'Espacio QA': 'QA workspace', 'Notificaciones': 'Notifications', 'Cargando…': 'Loading…',
  'Mi cuenta': 'My account', 'Perfil y preferencias de la aplicación.': 'Profile and application preferences.',
  'Perfil': 'Profile', 'Rol': 'Role', 'Preferencias': 'Preferences', 'Idioma de la aplicación': 'Application language',
  'Guardar preferencias': 'Save preferences', 'Preferencias guardadas.': 'Preferences saved.',
  'Cambiar contraseña': 'Change password', 'Contraseña actual': 'Current password', 'Nueva contraseña': 'New password',
  'Confirmar nueva contraseña': 'Confirm new password', 'Actualizar contraseña': 'Update password',
  'Las contraseñas nuevas no coinciden.': 'The new passwords do not match.', 'Contraseña actualizada.': 'Password updated.',
  'Resultados de las ejecuciones registradas en Evidencias.': 'Results for recorded test executions.',
  'Casos totales': 'Total cases', 'Casos en matrices': 'Cases in test matrices', 'Casos con evidencia': 'Cases with evidence',
  'Ejecuciones': 'Executions', 'En revisión': 'Under review', 'Aprobadas': 'Passed', 'Fallidas': 'Failed',
  'Bloqueadas': 'Blocked', 'Pendientes de resultado': 'Pending results', 'Proyecto': 'Project', 'Laboratorio': 'Lab',
  'Todos los proyectos': 'All projects', 'Todos los laboratorios': 'All labs', 'Todo el proyecto': 'Entire project',
  'Desde': 'From', 'Hasta': 'To', 'Filtrar': 'Filter', 'Limpiar': 'Clear',
  'Casos totales cuenta los casos de matriz y los casos con evidencia que no están asociados a una matriz. Casos con evidencia cuenta casos únicos con al menos una evidencia. Pendientes de resultado cuenta los casos de matriz sin evidencia. Las fechas filtran las evidencias.':
    'Total cases includes matrix cases and cases with evidence that are not linked to a matrix. Cases with evidence counts unique cases with at least one piece of evidence. Pending results counts matrix cases without evidence. Dates filter evidence.',
  'Caso': 'Test case', 'Nombre': 'Name', 'Proyecto / Laboratorio': 'Project / Lab', 'Estado': 'Status',
  'Ejecución': 'Execution', 'Fecha': 'Date', 'Resultado': 'Result', 'Revisión': 'Review', 'Confirmada': 'Confirmed',
  'No hay registros para estos filtros.': 'No records match these filters.', 'Anterior': 'Previous', 'Siguiente': 'Next',
  'Volver a ejecuciones': 'Back to executions', 'Detalle': 'Details', 'Pendiente': 'Pending', 'Aprobado': 'Passed',
  'Fallido': 'Failed', 'Bloqueado': 'Blocked', 'Bloqueados': 'Blocked', 'Activo': 'Active', 'Inactiva': 'Inactive', 'Activa': 'Active',
  'Activa': 'Active', 'Deshabilitada': 'Disabled', 'Sí': 'Yes', 'No': 'No', 'Guardar': 'Save', 'Cancelar': 'Cancel',
  'Eliminar': 'Delete', 'Editar': 'Edit', 'Buscar': 'Search', 'Ver': 'View', 'Abrir': 'Open', 'Crear': 'Create',
  'Nuevo': 'New', 'Acciones': 'Actions', 'Correo': 'Email', 'Cuenta': 'Account', 'Administrar': 'Manage',
  'Ver evidencias': 'View evidence',
  'Gestiona los accesos y permisos del espacio QA.': 'Manage access and permissions for the QA workspace.',
  'Nuevo usuario': 'New user', 'No hay usuarios.': 'No users.', 'Usuario guardado.': 'User saved.',
  'Teams': 'Teams', 'Crea equipos y administra a sus integrantes desde cada usuario.': 'Create teams and manage their members from each user.',
  'Nombre del team': 'Team name', 'Crear team': 'Create team', 'Guardar nombre': 'Save name',
  'Eliminar team': 'Delete team', 'usuarios': 'users', 'proyectos': 'projects', 'Asignar teams a usuario': 'Assign teams to user',
  'Usuario': 'User', 'Guardar teams': 'Save teams', 'Equipo del proyecto': 'Project team',
  'Teams asociados': 'Assigned teams', 'El usuario verá los proyectos de todos los teams seleccionados.': 'The user will see projects from every selected team.',
  'Crear proyecto nuevo': 'Create a new project', 'Nombre del nuevo proyecto': 'New project name',
  'Selecciona un proyecto existente o escribe un nombre para crear uno nuevo.': 'Select an existing project or enter a name to create a new one.',
  'El proyecto quedará asociado a un equipo. Solo sus miembros podrán verlo.': 'The project will be assigned to a team and visible only to its members.',
  'Sin usuarios asignados': 'No users assigned',
  'Proyecto': 'Project', 'Team': 'Team', 'Guardar asignación': 'Save assignment', 'Crear proyecto': 'Create project',
  'Sin equipo': 'No team', 'Selecciona un team': 'Select a team', 'Equipo': 'Team',
  'Equipo de un proyecto nuevo': 'Team for a new project',
  'Tipo de documento': 'Document type', 'Folio': 'Reference number', 'Fecha del documento': 'Document date',
  'Hora': 'Time', 'Total': 'Total', 'Tienda': 'Store', 'Caja o terminal': 'Register or terminal',
  'Medio de pago': 'Payment method', 'Proyecto': 'Project', 'Ciclo': 'Cycle', 'Variante': 'Variant',
  'Ambiente': 'Environment', 'Usuario de prueba': 'Test user', 'Observaciones': 'Notes',
  'Boleta': 'Receipt', 'Comprobante de pago': 'Payment receipt', 'Nota de crédito': 'Credit note', 'Otro': 'Other',
  'Pruebas': 'Tests', 'Funcionales': 'Functional', 'Laboratorio': 'Lab', 'Aprobada': 'Passed', 'Mixto': '',
  'Creado': 'Created', 'Casos': 'Cases', 'Avance': 'Progress', 'Allure': 'Allure', 'Pasados': 'Passed',
  'Fallidos': 'Failed', 'Pendientes': 'Pending', 'Casos ejecutados': 'Executed cases',
  'Origen': 'Source', 'App iOS': 'iOS app', 'Histórico': 'Historical', 'Matriz de prueba': 'Test matrix',
  'Enviar a Jira': 'Send to Jira', 'Actualizar Jira': 'Update Jira', 'Enviando…': 'Sending…', 'Enviado a Jira': 'Sent to Jira',
  'Marcar Realizado en Jira': 'Mark as Done in Jira', 'Realizado en Jira': 'Done in Jira',
  'Reintentar envío': 'Retry sending', 'Ver tarea Jira': 'Open Jira task',
  'Pega la URL del proyecto o del tablero Jira. EviTest obtiene la clave del proyecto desde la URL; puedes usar el mismo proyecto en varios laboratorios.':
    'Paste the Jira project or board URL. EviTest reads the project key from the URL; you can use the same project for multiple labs.',
  'Configura la URL del proyecto o tablero Jira en el laboratorio para habilitar el envío.':
    'Set the Jira project or board URL in this lab to enable sending.',
  'Se completa automáticamente cuando Jira confirma la creación de la tarea.':
    'Filled automatically when Jira confirms the task creation.',
  'Tarea enviada a Jira.': 'Task sent to Jira.',
  'Resumen de ejecución de la matriz': 'Test matrix execution summary', 'Volver a laboratorios': 'Back to labs',
  'Nombre de la evidencia': 'Evidence name', 'ID de caso': 'Case ID', 'Identificador': 'Identifier',
  'Últimas evidencias de pruebas.': 'Latest test evidence.', 'Últimas evidencias': 'Latest evidence',
  'Captura, revisa y encuentra las pruebas de tus ejecuciones POS.': 'Capture, review, and find evidence from your POS test runs.',
  'Todos': 'All', 'Seleccionar': 'Select', 'Adjuntar': 'Attach', 'Descargar': 'Download',
  'Subir': 'Upload', 'Vista previa': 'Preview', 'Reconocer OCR': 'Run OCR', 'Plantilla': 'Template',
  'Aplicar': 'Apply', 'Reintentar': 'Retry', 'Sin lectura': 'Not detected', 'Archivo': 'File',
  'Evidencias e imágenes': 'Evidence and images', 'Archivos adjuntos': 'Attachments', 'Tamaño total': 'Total size',
  'Matrices de prueba por proyecto.': 'Test matrices by project.', 'No hay laboratorios.': 'No labs.',
  'Nuevo laboratorio': 'New lab', 'Herramienta': 'Tool', 'Nombre de la prueba': 'Test name',
  'Reporte HTML': 'HTML report', 'Opcional. Archivos HTML de hasta 2 MB.': 'Optional. HTML files up to 2 MB.',
  'Guardar prueba': 'Save test', 'Prueba guardada.': 'Test saved.', 'Nueva prueba': 'New test',
  'Nombre del proyecto': 'Project name', 'Nombre del laboratorio': 'Lab name',
  'Revisa el rango de fechas.': 'Check the date range.',
  'Esta sección no está disponible. Recarga la página.': 'This section is unavailable. Reload the page.',
  'No se pudo completar la solicitud.': 'The request could not be completed.',
  'Resultados de OCR': 'OCR results', 'Texto reconocido': 'Recognized text',
  'Mejorar contraste para OCR': 'Enhance contrast for OCR', 'Ver log': 'View log', 'Apagar': 'Turn off',
  'Log en tiempo real': 'Live log', 'Fecha de creación': 'Created on', 'Fecha de la evidencia': 'Evidence date',
  'Hora de la evidencia': 'Evidence time', 'Formato inválido': 'Invalid format',
  'No se encontraron evidencias.': 'No evidence found.', 'No hay evidencias.': 'No evidence.',
  'Buscar proyecto o laboratorio': 'Search project or lab', 'Nombre del proyecto o laboratorio': 'Project or lab name',
  'No hay proyectos o laboratorios que coincidan.': 'No matching projects or labs.',
  'Estado de conexión': 'Connection status', 'En línea': 'Online', 'Desconectado': 'Offline',
  'Confirmar': 'Confirm', 'Rechazar': 'Reject', 'Pendiente de confirmación': 'Pending confirmation',
  'Aprobado y confirmado': 'Passed and confirmed', 'Español': 'Spanish', 'Tu cuenta': 'Your account',
  'Identificador de filtro inválido.': 'Invalid filter identifier.', 'Escribe una expresión regular válida.': 'Enter a valid regular expression.',
  'Idioma no válido.': 'Invalid language.', 'La contraseña actual no coincide.': 'The current password does not match.',
  'La nueva contraseña debe tener entre 12 y 200 caracteres.': 'The new password must be between 12 and 200 characters.',
  'Tu rol no tiene permiso para esta acción.': 'Your role is not allowed to perform this action.',
  'Correo o contraseña incorrectos.': 'Incorrect email or password.', 'Inicia sesión.': 'Please sign in.',
  'La sesión expiró. Inicia sesión.': 'Your session expired. Please sign in.',
  'La contraseña debe tener al menos 12 caracteres.': 'The password must be at least 12 characters.',
  'Nueva contraseña (opcional)': 'New password (optional)', 'Aún no tienes notificaciones.': 'You have no notifications yet.',
  'Marcar como leídas': 'Mark as read', 'Sin leer': 'Unread', 'Reconectando…': 'Reconnecting…',
  'Define los campos de tus boletas y notas de crédito.': 'Configure fields for receipts and credit notes.',
  'Consulta las plantillas disponibles para el OCR de evidencias.': 'View templates available for evidence OCR.',
  'Nueva plantilla': 'New template', 'Nueva plantilla OCR': 'New OCR template', 'Editar plantilla OCR': 'Edit OCR template',
  'Ver plantilla': 'View template', 'Activa': 'Active', 'Borrador': 'Draft', 'Activar': 'Enable', 'Desactivar': 'Disable',
  'Aún no hay plantillas.': 'No templates yet.', 'Aún no hay plantillas activas.': 'No active templates yet.',
  'Tipo de plantilla': 'Template type', 'Nombre de la plantilla': 'Template name', 'Imagen de prueba': 'Test image',
  'Sube una foto del documento.': 'Upload a photo of the document.', 'Imagen de referencia de la plantilla': 'Template reference image',
  'Campo': 'Field', 'Método de lectura': 'Reading method', 'Recuadro en la imagen': 'Image region',
  'Etiqueta en el texto': 'Text label', 'Posición relativa a una etiqueta': 'Position relative to a label',
  'Texto de la etiqueta': 'Label text', 'Ubicación del valor': 'Value location', 'A la derecha': 'To the right',
  'Debajo': 'Below', 'A la derecha o debajo': 'To the right or below', 'Zona de la etiqueta': 'Label area',
  'Todo el documento': 'Entire document', 'Encabezado': 'Header', 'Parte inferior': 'Bottom section',
  'Guardar etiqueta': 'Save label', 'Guardar posición': 'Save position', 'Etiquetas posibles': 'Possible labels',
  'Arrastra sobre la imagen para marcar solo el valor del campo.': 'Drag over the image to mark only the field value.',
  'Para folios, fechas, horas y totales, el valor puede estar a la derecha o en la línea siguiente.': 'For reference numbers, dates, times, and totals, the value can be to the right or on the next line.',
  'Campos configurados': 'Configured fields', 'Probar OCR': 'Test OCR', 'Guardar plantilla': 'Save template',
  'Obtener texto con OCR': 'Extract text with OCR', 'Texto reconocido': 'Recognized text',
  'Asignar selección': 'Assign selection', 'Expresión regular': 'Regular expression',
  'Asignar expresión regular': 'Assign regular expression', 'Palabras clave': 'Keywords',
  'Asignar palabras clave': 'Assign keywords', 'Expresión regular válida': 'Valid regular expression',
  'Escribe el patrón sin barras delimitadoras. Para extraer solo el valor, usa un grupo entre paréntesis o un grupo llamado «valor».': 'Enter the pattern without delimiters. To extract only the value, use a capture group or a group named "value".',
  'Escribe hasta cinco alternativas separadas por |, en orden de preferencia.': 'Enter up to five alternatives separated by |, in order of preference.',
  'Selecciona un valor del texto y elige su campo. Se guarda el texto que lo rodea para encontrar el valor en otros documentos.': 'Select a value in the text and choose its field. Surrounding text is saved to find the value in other documents.',
  'Aún no hay campos asignados.': 'No fields assigned yet.', 'Probar mapeo': 'Test mapping', 'La imagen supera los 36 megapíxeles.': 'The image exceeds 36 megapixels.',
  'Sube una imagen de prueba.': 'Upload a test image.', 'Esta plantilla no tiene una imagen guardada.': 'This template has no saved image.',
  'Esta plantilla no tiene una imagen de referencia disponible.': 'This template has no reference image available.',
  'No se pudo abrir la imagen de referencia.': 'Could not open the reference image.', 'No se pudo abrir la imagen de prueba.': 'Could not open the test image.',
  'Imagen de prueba': 'Test image', 'Leyendo imagen…': 'Reading image…', 'Aplicando expresiones regulares…': 'Applying regular expressions…',
  'Aplicando plantilla…': 'Applying template…', 'Leyendo texto…': 'Reading text…', 'No se detectó texto en la imagen.': 'No text detected in the image.',
  'No se detectaron resultados.': 'No results detected.', 'Sin resultados.': 'No results.', 'Lectura general · Revisar': 'General reading · Review',
  'Baja confianza · Revisar': 'Low confidence · Review', 'Borde punteado para la etiqueta y continuo para el valor.': 'Dashed outline for the label and solid outline for the value.',
  'Recortar y ajustar': 'Crop and adjust', 'Rotar a la izquierda': 'Rotate left', 'Rotar a la derecha': 'Rotate right',
  'Recortar arriba': 'Crop top', 'Recortar abajo': 'Crop bottom', 'Recortar izquierda': 'Crop left', 'Recortar derecha': 'Crop right',
  'Brillo': 'Brightness', 'Contraste': 'Contrast', 'Imagen de referencia': 'Reference image',
  'Tipo 1 · Manual': 'Type 1 · Manual', 'Tipo 2 · Desde texto': 'Type 2 · From text', 'Tipo 3 · Regex': 'Type 3 · Regex',
  'Evidencias': 'Evidence', 'Últimas evidencias de pruebas.': 'Latest test evidence.', 'Buscar': 'Search',
  'Nueva evidencia': 'New evidence', 'Revisar evidencia': 'Review evidence', 'Toma una foto o selecciona un archivo.': 'Take a photo or choose a file.',
  'Esta evidencia no tiene imagen adjunta.': 'This evidence has no attached image.', 'Usar cámara': 'Use camera', 'Tomar foto': 'Take photo',
  'Cerrar cámara': 'Close camera', 'Subir imagen': 'Upload image', 'Editar desde el original': 'Edit from original',
  'Subir fotos': 'Upload photos', 'Máximo de fotos alcanzado': 'Photo limit reached', 'Quitar': 'Remove',
  'Eliminar foto': 'Delete photo', '¿Eliminar esta foto de la evidencia?': 'Delete this photo from the evidence?',
  'Foto eliminada de la evidencia.': 'Photo deleted from the evidence.',
  'Foto principal eliminada. Abre una miniatura para ver las otras fotos.': 'Main photo deleted. Open a thumbnail to view the other photos.',
  'Haz clic aquí y pega una captura con Ctrl+V o Cmd+V. Puedes agregar hasta 5 fotos a esta evidencia.': 'Click here and paste a screenshot with Ctrl+V or Cmd+V. You can add up to 5 photos to this evidence.',
  'Cada foto adicional puede tener hasta 8 MB.': 'Each additional photo can be up to 8 MB.',
  'Una evidencia puede tener hasta 5 imágenes en total.': 'An evidence record can contain up to 5 images in total.',
  'Marcar zona sensible': 'Mark sensitive area', 'Deshacer zona': 'Undo area', 'Terminar marcado': 'Finish marking',
  'Arrastra sobre la imagen para cubrir una zona en Word. El original queda disponible dentro de la aplicación.': 'Drag over the image to cover an area in Word. The original remains available in the application.',
  'Leer texto con OCR': 'Read text with OCR', 'Plantilla OCR': 'OCR template', 'Selecciona una plantilla': 'Select a template',
  'Aplicar plantilla': 'Apply template', 'Reemplazar PDF o Word': 'Replace PDF or Word file', 'Subir PDF o Word': 'Upload PDF or Word file',
  'Ningún archivo seleccionado': 'No file selected', 'Máximo 10 MB. Se guarda cifrado. Puedes guardar la evidencia sin subir imagen.': 'Maximum 10 MB. Stored encrypted. You can save evidence without an image.',
  'Datos del documento': 'Document details', 'Ejecución de prueba': 'Test execution', 'Usa el mismo proyecto, laboratorio, caso, variante y número de ejecución para asociar varias evidencias.': 'Use the same project, lab, case, variant, and execution number to link multiple pieces of evidence.',
  'Adjunto actual:': 'Current attachment:', 'Descargar': 'Download', 'Sin archivo adjunto.': 'No attachment.',
  'Confirmar evidencia': 'Confirm evidence', 'Guardar pendiente': 'Save as pending', 'Eliminar evidencia': 'Delete evidence',
  'Evidencia guardada para revisión.': 'Evidence saved for review.', 'Evidencia confirmada.': 'Evidence confirmed.',
  'Revisa o completa el texto reconocido antes de aplicar la plantilla.': 'Review or complete the recognized text before applying the template.',
  'Revisa estos valores:': 'Review these values:', 'Sin lectura en la plantilla:': 'Not detected by the template:',
  'Revisa los valores sugeridos por la lectura general:': 'Review the values suggested by the general reading:',
  'Revisa los datos sugeridos antes de confirmar.': 'Review the suggested details before confirming.',
  'No se detectó texto legible. Ingresa los datos manualmente.': 'No readable text was detected. Enter the details manually.',
  'La imagen sigue disponible.': 'The image is still available.', 'La cámara no está disponible. Usa «Subir imagen» para continuar.': 'The camera is unavailable. Use "Upload image" to continue.',
  'Para la vista en vivo usa HTTPS. Puedes abrir la cámara del dispositivo o subir una imagen.': 'Live view requires HTTPS. You can open the device camera or upload an image.',
  'Vuelve a marcar las zonas sensibles después de ajustar la imagen.': 'Mark sensitive areas again after adjusting the image.',
  'No se pudieron cargar las plantillas. Puedes usar la lectura general.': 'Could not load templates. You can use general text recognition.',
  'Selecciona una imagen de hasta 14 MB.': 'Select an image up to 14 MB.', 'La imagen supera los 14 MB.': 'The image exceeds 14 MB.',
  'Sube una imagen o un PDF/Word antes de guardar.': 'Upload an image or a PDF/Word file before saving.',
  'Toma la foto o cierra la cámara antes de guardar.': 'Take the photo or close the camera before saving.',
  'El adjunto no puede superar 10 MB.': 'The attachment cannot exceed 10 MB.',
  'Renombrar proyecto': 'Rename project', 'Nombre del proyecto': 'Project name', 'Nombre del laboratorio': 'Lab name',
  'Volver a laboratorios': 'Back to labs', 'Matrices de prueba por proyecto.': 'Test matrices by project.',
  'Todos los proyectos': 'All projects', 'Todos los laboratorios': 'All labs', 'Revisa el rango de fechas.': 'Check the date range.',
  'Registrar evidencia': 'Record evidence', 'Elige un proyecto, un laboratorio y un caso para registrar la evidencia.': 'Choose a project, lab, and test case to record evidence.',
  'Buscar evidencia': 'Search evidence', 'Caso, variante, nombre, folio, proyecto, tienda, total...': 'Case, variant, name, reference number, project, store, total...',
  'Sin variante': 'No variant', 'Fecha desde': 'From date', 'Fecha hasta': 'To date', 'Filtros avanzados': 'Advanced filters',
  'Bandeja de evidencias': 'Evidence inbox', 'Evidencia': 'Evidence', 'Exportar': 'Export',
  'Seleccionar esta página': 'Select this page', 'No se encontraron evidencias.': 'No evidence found.',
  'No se encontraron reportes.': 'No reports found.', 'Encuentra y descarga los archivos generados para tus pruebas.': 'Find and download files generated for your tests.',
  'Reporte por proyecto o laboratorio': 'Report by project or lab', 'Reporte': 'Report', 'Formato': 'Format',
  'Agrupación': 'Group by', 'Todas': 'All', 'Creado desde': 'Created from', 'Creado hasta': 'Created to',
  'Estado de ejecución': 'Execution status',
  'Resumen de ejecución': 'Execution summary',
  'Nombre': 'Name', 'Acciones': 'Actions', 'Renombrar': 'Rename', 'Renombrar reporte': 'Rename report',
  'Guardar nombre': 'Save name', 'Nombre del reporte': 'Report name', 'Generar reporte': 'Generate report',
  'Evidencias': 'Evidence', 'Seleccionadas (': 'Selected (', 'Resultados filtrados': 'Filtered results',
  'Privacidad de las imágenes': 'Image privacy', 'Incluir solo imágenes con zonas ocultas': 'Include only images with masked areas',
  'Incluir imágenes revisadas': 'Include reviewed images', 'Omitir todas las imágenes': 'Omit all images',
  'Las zonas marcadas siempre se cubren. Usa imágenes revisadas para incluir también las que no requieren zonas ocultas.': 'Marked areas are always covered. Choose reviewed images to also include images that do not need masking.',
  'Reporte listo': 'Report ready', 'El archivo está disponible en la bandeja de reportes.': 'The file is available in the reports list.',
  'Descargar reporte': 'Download report', 'Reporte QA': 'QA report', 'Word (.docx)': 'Word (.docx)', 'Excel (.xlsx)': 'Excel (.xlsx)',
  'Caso de prueba': 'Test case', 'Aún no tienes notificaciones.': 'You have no notifications yet.',
  'Últimas evidencias de pruebas.': 'Latest test evidence.', 'Captura, revisa y encuentra las pruebas de tus ejecuciones POS.': 'Capture, review, and find evidence from your POS test runs.',
  'La búsqueda no devolvió resultados.': 'The search returned no results.', 'No se encontraron resultados.': 'No results found.',
  'El reporte no se pudo generar': 'The report could not be generated', 'Reporte eliminado': 'Report deleted',
  'Nombre del reporte actualizado.': 'Report name updated.', 'Selecciona un proyecto': 'Select a project',
  'Todo el proyecto': 'Entire project', 'Selecciona un proyecto y laboratorio válidos.': 'Select a valid project and lab.',
  'Crea un laboratorio en Funcionales para generar un reporte por proyecto.': 'Create a lab under Functional tests to generate a project report.',
  'Casos en matrices': 'Cases in test matrices', 'Casos con evidencia': 'Cases with evidence',
  'Revisa los filtros avanzados para acotar la búsqueda.': 'Use advanced filters to narrow your search.',
  'La evidencia no tiene imagen adjunta.': 'This evidence has no attached image.', 'Evidencia guardada para revisión.': 'Evidence saved for review.',
  'Registro de pruebas de seguridad.': 'Security test log.', 'Registro de pruebas no funcionales.': 'Non-functional test log.',
  'Define los campos de tus boletas y notas de crédito.': 'Configure fields for receipts and credit notes.',
  'Consulta las plantillas disponibles para el OCR de evidencias.': 'View templates available for evidence OCR.',
  'Revisa la actividad de los usuarios y los cambios en el espacio QA.': 'Review user activity and changes in the QA workspace.',
  'Uso de la base de datos': 'Database usage', 'Actualizado al abrir auditoría · estimación de almacenamiento': 'Updated when audit opens · storage estimate',
  'Tabla con mayor tamaño': 'Largest table', 'Más registros estimados': 'Most estimated rows',
  'El recuento de filas y el espacio por tabla son estimaciones del motor InnoDB; se actualizan como máximo cada minuto. El tamaño incluye datos e índices. Las imágenes se guardan en Evidencias e imágenes y los PDF/Word en Archivos adjuntos.': 'Row counts and per-table storage are InnoDB estimates, refreshed at most once per minute. Size includes data and indexes. Images are stored in Evidence and images; PDF/Word files are stored in Attachments.',
  'Aún no hay actividad.': 'No activity yet.', 'Todavía no hay pruebas registradas.': 'No tests have been recorded yet.',
  'Nueva prueba': 'New test', 'Nueva evidencia': 'New evidence', 'Nombre de la prueba': 'Test name',
  'Función de negocio': 'Business function', 'Template de correo': 'Email template', 'Canal': 'Channel',
  'URL del ticket en Jira': 'Jira ticket URL', 'URL del proyecto en Jira': 'Jira project URL',
  'Resultado esperado': 'Expected result', 'Pasos': 'Steps', 'Guardar caso': 'Save case', 'Agregar caso': 'Add case',
  'Editar caso': 'Edit case', 'Copiar': 'Copy', 'Copiar caso': 'Copy test case', 'Crear copia': 'Create copy',
  'El ID de caso identifica las evidencias vinculadas y no se puede cambiar mientras tenga evidencias.': 'The case ID identifies linked evidence and cannot be changed while evidence is linked.',
  'Nombre del caso': 'Case name', 'Nombre del laboratorio': 'Lab name',
  'Ciclo': 'Cycle', 'Volver a laboratorios': 'Back to labs', 'Nuevo laboratorio': 'New lab',
  'Reporte': 'Report', 'Reportes': 'Reports', 'Buscar evidencia': 'Search evidence', 'Bandeja de evidencias': 'Evidence inbox',
  'Filtros avanzados': 'Advanced filters', 'Fecha desde': 'From date', 'Fecha hasta': 'To date',
  'Formato': 'Format', 'Agrupación': 'Group by', 'Todas': 'All', 'Acciones': 'Actions', 'Nombre': 'Name',
  'Evidencias': 'Evidence', 'Evidencia': 'Evidence', 'Exportar': 'Export', 'Buscar': 'Search', 'Limpiar': 'Clear',
  'Encuentra y descarga los archivos generados para tus pruebas.': 'Find and download files generated for your tests.',
  'No se encontraron reportes.': 'No reports found.', 'No se encontraron evidencias.': 'No evidence found.',
  'Reporte por proyecto o laboratorio': 'Report by project or lab', 'Generar reporte': 'Generate report',
  'El archivo está disponible en la bandeja de reportes.': 'The file is available in the reports list.',
  'Reporte listo': 'Report ready', 'Descargar reporte': 'Download report', 'Reporte QA': 'QA report',
  'Renombrar reporte': 'Rename report', 'Guardar nombre': 'Save name', 'Nombre del reporte': 'Report name',
  'Nombre del reporte actualizado.': 'Report name updated.', 'Privacidad de las imágenes': 'Image privacy',
  'Incluir solo imágenes con zonas ocultas': 'Include only images with masked areas',
  'Incluir imágenes revisadas': 'Include reviewed images', 'Omitir todas las imágenes': 'Omit all images',
  'Las zonas marcadas siempre se cubren. Usa imágenes revisadas para incluir también las que no requieren zonas ocultas.': 'Marked areas are always covered. Choose reviewed images to include images that do not need masking.',
  'Resultados filtrados': 'Filtered results', 'Selecciona un proyecto': 'Select a project', 'Selecciona un laboratorio': 'Select a lab',
  'Todo el proyecto': 'Entire project', 'Selecciona un proyecto y laboratorio válidos.': 'Select a valid project and lab.',
  'Crea un laboratorio en Funcionales para generar un reporte por proyecto.': 'Create a lab under Functional tests to generate a project report.',
  'Selecciona entre 1 y 5 imágenes.': 'Select between 1 and 5 images.',
  'Guardar para revisión': 'Save for review', 'Confirmar imágenes': 'Confirm images',
  'Elige un proyecto, un laboratorio y un caso para registrar la evidencia.': 'Choose a project, lab, and test case to record evidence.',
  'Buscar evidencia': 'Search evidence', 'Caso, variante, nombre, folio, proyecto, tienda, total...': 'Case, variant, name, reference number, project, store, total...',
  'Sin variante': 'No variant', 'No se encontraron resultados.': 'No results found.'
}
const japanese = {
  'Vista previa de evidencias': '証拠のプレビュー', 'Imagen anterior': '前の画像',
  'Imagen siguiente': '次の画像', 'Todas las evidencias': 'すべての証拠画像',
  'Abrir vista previa de imágenes': '画像プレビューを開く', 'Abrir foto': '写真を開く',
  'Ver imagen': '画像を表示', 'Ver imagen original': '元の画像を表示', 'Evidencia': '証拠', 'Cerrar': '閉じる',
  'Calidad por función de negocio': '業務機能別の品質',
  'Estado actual de casos por función. Los filtros de proyecto y laboratorio aplican; las fechas no alteran la matriz.':
    '業務機能ごとの現在のケース状態です。プロジェクトとラボのフィルターが適用されます。日付はマトリックスの状態に影響しません。',
  'Fallidos por función de negocio': '業務機能別の失敗ケース',
  'Tasa de fallos y casos ejecutados': '失敗率と実行済みケース数',
  'Detalle por función de negocio': '業務機能別の詳細', 'Función de negocio': '業務機能',
  'Aprobados': '合格', 'Tasa de fallos': '失敗率', 'Sin función de negocio': '業務機能なし',
  'No hay casos funcionales para estos filtros.': '条件に一致する機能テストケースはありません。',
  'Ver casos de esta función': 'この機能のケースを表示', 'Casos de la función:': '業務機能のケース：',
  'Abrir matriz': 'マトリックスを開く', 'Matriz': 'マトリックス',
  'GESTIÓN DE PRUEBAS': 'テスト管理',
  'Dashboard': 'ダッシュボード', 'Evidencias': '証拠', 'Pruebas funcionales': '機能テスト',
  'No Funcionales': '非機能テスト', 'Limpiar filtros': 'フィルターをクリア', 'Seguridad': 'セキュリティ',
  'Reportes': 'レポート', 'Plantillas OCR': 'OCRテンプレート', 'Auditoría': '監査', 'Usuarios': 'ユーザー',
  'Mi cuenta': 'マイアカウント', 'Administrador': '管理者', 'Editor QA': 'QA編集者', 'Lector': '閲覧者',
  'Iniciar sesión': 'ログイン', 'Accede a tu espacio de pruebas.': 'テストスペースにアクセス',
  'Correo electrónico': 'メールアドレス', 'Contraseña': 'パスワード', 'Ingresar': 'ログイン',
  'Cerrar sesión': 'ログアウト', 'Espacio QA': 'QAスペース', 'Notificaciones': '通知', 'Cargando…': '読み込み中…',
  'Perfil y preferencias de la aplicación.': 'プロフィールとアプリの設定', 'Perfil': 'プロフィール', 'Rol': '役割',
  'Preferencias': '設定', 'Idioma de la aplicación': 'アプリの表示言語', 'Guardar preferencias': '設定を保存',
  'Preferencias guardadas.': '設定を保存しました。', 'Cambiar contraseña': 'パスワードを変更',
  'Contraseña actual': '現在のパスワード', 'Nueva contraseña': '新しいパスワード',
  'Confirmar nueva contraseña': '新しいパスワードを確認', 'Actualizar contraseña': 'パスワードを更新',
  'Las contraseñas nuevas no coinciden.': '新しいパスワードが一致しません。', 'Contraseña actualizada.': 'パスワードを更新しました。',
  'Resultados de las ejecuciones registradas en Evidencias.': '証拠に記録されたテスト実行の結果',
  'Casos totales': 'テストケース総数', 'Casos en matrices': 'マトリックス内のケース', 'Casos con evidencia': '証拠付きケース',
  'Ejecuciones': '実行', 'En revisión': '確認中', 'Aprobadas': '合格', 'Fallidas': '失敗', 'Bloqueadas': 'ブロック',
  'Pendientes de resultado': '結果待ち', 'Proyecto': 'プロジェクト', 'Laboratorio': 'ラボ',
  'Todos los proyectos': 'すべてのプロジェクト', 'Todos los laboratorios': 'すべてのラボ', 'Todo el proyecto': 'プロジェクト全体',
  'Desde': '開始日', 'Hasta': '終了日', 'Filtrar': '絞り込む', 'Limpiar': 'クリア',
  'Casos totales cuenta los casos de matriz y los casos con evidencia que no están asociados a una matriz. Casos con evidencia cuenta casos únicos con al menos una evidencia. Pendientes de resultado cuenta los casos de matriz sin evidencia. Las fechas filtran las evidencias.':
    '合計ケース数には、マトリックス内のケースとマトリックスに関連付けられていない証拠付きケースが含まれます。証拠付きケース数は、証拠が1件以上あるケースの数です。結果待ちには証拠のないマトリックス内のケースが含まれます。日付は証拠を絞り込みます。',
  'Caso': 'ケース', 'Nombre': '名前', 'Proyecto / Laboratorio': 'プロジェクト / ラボ', 'Estado': '状態',
  'Ejecución': '実行', 'Fecha': '日付', 'Resultado': '結果', 'Revisión': '確認', 'Confirmada': '確認済み',
  'No hay registros para estos filtros.': '条件に一致する記録はありません。', 'Anterior': '前へ', 'Siguiente': '次へ',
  'Volver a ejecuciones': '実行一覧に戻る', 'Detalle': '詳細', 'Pendiente': '保留中', 'Aprobado': '合格',
  'Fallido': '失敗', 'Bloqueado': 'ブロック', 'Bloqueados': 'ブロック', 'Activo': '有効', 'Inactiva': '無効', 'Activa': '有効',
  'Deshabilitada': '無効', 'Sí': 'はい', 'No': 'いいえ', 'Guardar': '保存', 'Cancelar': 'キャンセル',
  'Eliminar': '削除', 'Editar': '編集', 'Buscar': '検索', 'Ver': '表示', 'Abrir': '開く', 'Crear': '作成',
  'Nuevo': '新規', 'Acciones': '操作', 'Correo': 'メール', 'Cuenta': 'アカウント', 'Administrar': '管理',
  'Gestiona los accesos y permisos del espacio QA.': 'QAスペースのアクセスと権限を管理します。',
  'Nuevo usuario': '新しいユーザー', 'No hay usuarios.': 'ユーザーはいません。', 'Usuario guardado.': 'ユーザーを保存しました。',
  'Teams': 'チーム', 'Crea equipos y administra a sus integrantes desde cada usuario.': 'チームを作成し、ユーザーごとにメンバーを管理します。',
  'Nombre del team': 'チーム名', 'Crear team': 'チームを作成', 'Guardar nombre': '名前を保存', 'Eliminar team': 'チームを削除',
  'usuarios': 'ユーザー', 'proyectos': 'プロジェクト', 'Asignar teams a usuario': 'ユーザーにチームを割り当て',
  'Usuario': 'ユーザー', 'Guardar teams': 'チームを保存', 'Equipo del proyecto': 'プロジェクトのチーム',
  'Teams asociados': '所属チーム', 'El usuario verá los proyectos de todos los teams seleccionados.': 'ユーザーには選択したすべてのチームのプロジェクトが表示されます。',
  'Crear proyecto nuevo': '新しいプロジェクトを作成', 'Nombre del nuevo proyecto': '新しいプロジェクト名',
  'Selecciona un proyecto existente o escribe un nombre para crear uno nuevo.': '既存のプロジェクトを選択するか、新しい名前を入力して作成します。',
  'El proyecto quedará asociado a un equipo. Solo sus miembros podrán verlo.': 'プロジェクトはチームに割り当てられ、そのメンバーだけに表示されます。',
  'Sin usuarios asignados': 'ユーザーは割り当てられていません', 'Team': 'チーム', 'Guardar asignación': '割り当てを保存',
  'Crear proyecto': 'プロジェクトを作成', 'Sin equipo': 'チームなし', 'Selecciona un team': 'チームを選択', 'Equipo': 'チーム',
  'Equipo de un proyecto nuevo': '新しいプロジェクトのチーム', 'Tipo de documento': '書類の種類', 'Folio': '伝票番号',
  'Fecha del documento': '書類の日付', 'Hora': '時刻', 'Total': '合計', 'Tienda': '店舗', 'Caja o terminal': 'レジ / 端末',
  'Medio de pago': '支払方法', 'Ciclo': 'サイクル', 'Variante': 'バリエーション', 'Ambiente': '環境',
  'Usuario de prueba': 'テストユーザー', 'Observaciones': '備考', 'Boleta': 'レシート', 'Comprobante de pago': '支払証明書',
  'Nota de crédito': 'クレジットノート', 'Otro': 'その他', 'Pruebas': 'テスト', 'Funcionales': '機能テスト', 'Aprobada': '合格',
  'Mixto': '混在', 'Creado': '作成日', 'Casos': 'ケース', 'Avance': '進捗', 'Pasados': '合格', 'Pendientes': '保留中',
  'Casos ejecutados': '実行済みケース', 'Origen': '送信元', 'App iOS': 'iOSアプリ', 'Histórico': '履歴',
  'Matriz de prueba': 'テストマトリックス', 'Ver evidencias': '証拠を表示', 'Enviar a Jira': 'Jiraに送信', 'Actualizar Jira': 'Jiraを更新', 'Enviando…': '送信中…', 'Enviado a Jira': 'Jiraに送信済み',
  'Marcar Realizado en Jira': 'Jiraで完了にする', 'Realizado en Jira': 'Jiraで完了済み',
  'Reintentar envío': '再送信', 'Ver tarea Jira': 'Jiraのタスクを表示',
  'Pega la URL del proyecto o del tablero Jira. EviTest obtiene la clave del proyecto desde la URL; puedes usar el mismo proyecto en varios laboratorios.':
    'JiraプロジェクトまたはボードのURLを貼り付けてください。EviTestはURLからプロジェクトキーを取得します。同じプロジェクトを複数のラボで使用できます。',
  'Configura la URL del proyecto o tablero Jira en el laboratorio para habilitar el envío.': '送信を有効にするには、ラボでJiraプロジェクトまたはボードのURLを設定してください。',
  'Se completa automáticamente cuando Jira confirma la creación de la tarea.': 'Jiraでタスクが作成されると自動入力されます。',
  'Tarea enviada a Jira.': 'タスクをJiraに送信しました。', 'Resumen de ejecución de la matriz': 'マトリックス実行サマリー',
  'Volver a laboratorios': 'ラボ一覧に戻る', 'Nombre de la evidencia': '証拠名', 'ID de caso': 'ケースID',
  'Identificador': '識別子', 'Últimas evidencias de pruebas.': '最新のテスト証拠。', 'Últimas evidencias': '最新の証拠',
  'Captura, revisa y encuentra las pruebas de tus ejecuciones POS.': 'POSテスト実行の証拠を記録、確認、検索します。',
  'Todos': 'すべて', 'Seleccionar': '選択', 'Adjuntar': '添付', 'Descargar': 'ダウンロード', 'Subir': 'アップロード',
  'Vista previa': 'プレビュー', 'Reconocer OCR': 'OCRを実行', 'Plantilla': 'テンプレート', 'Aplicar': '適用',
  'Reintentar': '再試行', 'Sin lectura': '読み取りなし', 'Archivo': 'ファイル', 'Evidencias e imágenes': '証拠と画像',
  'Archivos adjuntos': '添付ファイル', 'Tamaño total': '合計サイズ', 'Matrices de prueba por proyecto.': 'プロジェクト別テストマトリックス。',
  'No hay laboratorios.': 'ラボはありません。', 'Nuevo laboratorio': '新しいラボ', 'Herramienta': 'ツール',
  'Nombre de la prueba': 'テスト名', 'Reporte HTML': 'HTMLレポート', 'Opcional. Archivos HTML de hasta 2 MB.': '任意。HTMLファイルは最大2 MBです。',
  'Guardar prueba': 'テストを保存', 'Prueba guardada.': 'テストを保存しました。', 'Nueva prueba': '新しいテスト',
  'Nombre del proyecto': 'プロジェクト名', 'Nombre del laboratorio': 'ラボ名', 'Revisa el rango de fechas.': '日付範囲を確認してください。',
  'Esta sección no está disponible. Recarga la página.': 'このセクションは利用できません。ページを再読み込みしてください。',
  'No se pudo completar la solicitud.': 'リクエストを完了できませんでした。', 'Resultados de OCR': 'OCR結果', 'Texto reconocido': '認識されたテキスト',
  'Mejorar contraste para OCR': 'OCRのコントラストを強調', 'Ver log': 'ログを表示', 'Apagar': '停止', 'Log en tiempo real': 'リアルタイムログ',
  'Fecha de creación': '作成日', 'Fecha de la evidencia': '証拠の日付', 'Hora de la evidencia': '証拠の時刻',
  'Formato inválido': '形式が正しくありません', 'No se encontraron evidencias.': '証拠が見つかりません。', 'No hay evidencias.': '証拠はありません。',
  'Buscar proyecto o laboratorio': 'プロジェクトまたはラボを検索', 'Nombre del proyecto o laboratorio': 'プロジェクト名またはラボ名',
  'No hay proyectos o laboratorios que coincidan.': '一致するプロジェクトまたはラボはありません。',
  'Estado de conexión': '接続状態', 'En línea': 'オンライン', 'Desconectado': 'オフライン', 'Confirmar': '確認',
  'Rechazar': '却下', 'Pendiente de confirmación': '確認待ち', 'Aprobado y confirmado': '合格・確認済み',
  'Español': 'スペイン語', 'Tu cuenta': '自分のアカウント', 'Idioma no válido.': '言語が無効です。',
  'La contraseña actual no coincide.': '現在のパスワードが一致しません。',
  'La nueva contraseña debe tener entre 12 y 200 caracteres.': '新しいパスワードは12〜200文字で入力してください。',
  'Tu rol no tiene permiso para esta acción.': 'この操作を行う権限がありません。', 'Correo o contraseña incorrectos.': 'メールアドレスまたはパスワードが正しくありません。',
  'Inicia sesión.': 'ログインしてください。', 'La sesión expiró. Inicia sesión.': 'セッションの有効期限が切れました。ログインしてください。',
  'La contraseña debe tener al menos 12 caracteres.': 'パスワードは12文字以上で入力してください。', 'Nueva contraseña (opcional)': '新しいパスワード（任意）',
  'Aún no tienes notificaciones.': '通知はありません。', 'Marcar como leídas': '既読にする', 'Sin leer': '未読', 'Reconectando…': '再接続中…',
  'Define los campos de tus boletas y notas de crédito.': 'レシートとクレジットノートの項目を設定します。',
  'Consulta las plantillas disponibles para el OCR de evidencias.': '証拠のOCRに使用できるテンプレートを確認します。',
  'Nueva plantilla': '新しいテンプレート', 'Nueva plantilla OCR': '新しいOCRテンプレート', 'Editar plantilla OCR': 'OCRテンプレートを編集',
  'Ver plantilla': 'テンプレートを表示', 'Borrador': '下書き', 'Activar': '有効にする', 'Desactivar': '無効にする',
  'Aún no hay plantillas.': 'テンプレートはまだありません。', 'Aún no hay plantillas activas.': '有効なテンプレートはありません。',
  'Tipo de plantilla': 'テンプレートの種類', 'Nombre de la plantilla': 'テンプレート名', 'Imagen de prueba': 'テスト画像',
  'Sube una foto del documento.': '書類の写真をアップロードしてください。', 'Imagen de referencia de la plantilla': 'テンプレートの参照画像',
  'Campo': '項目', 'Método de lectura': '読み取り方法', 'Recuadro en la imagen': '画像内の範囲', 'Etiqueta en el texto': 'テキスト内のラベル',
  'Posición relativa a una etiqueta': 'ラベルからの相対位置', 'Texto de la etiqueta': 'ラベルのテキスト', 'Ubicación del valor': '値の位置',
  'A la derecha': '右側', 'Debajo': '下側', 'A la derecha o debajo': '右側または下側', 'Zona de la etiqueta': 'ラベルの範囲',
  'Todo el documento': '書類全体', 'Encabezado': 'ヘッダー', 'Parte inferior': '下部', 'Guardar etiqueta': 'ラベルを保存',
  'Guardar posición': '位置を保存', 'Etiquetas posibles': 'ラベル候補', 'Campos configurados': '設定済み項目', 'Probar OCR': 'OCRをテスト',
  'Guardar plantilla': 'テンプレートを保存', 'Obtener texto con OCR': 'OCRでテキストを抽出', 'Asignar selección': '選択範囲を割り当て',
  'Expresión regular': '正規表現', 'Asignar expresión regular': '正規表現を割り当て', 'Palabras clave': 'キーワード',
  'Asignar palabras clave': 'キーワードを割り当て', 'Expresión regular válida': '有効な正規表現', 'Aún no hay campos asignados.': '項目はまだ割り当てられていません。',
  'Probar mapeo': 'マッピングをテスト', 'Sube una imagen de prueba.': 'テスト画像をアップロードしてください。',
  'Esta plantilla no tiene una imagen guardada.': 'このテンプレートには保存済みの画像がありません。',
  'No se pudo abrir la imagen de referencia.': '参照画像を開けませんでした。', 'No se pudo abrir la imagen de prueba.': 'テスト画像を開けませんでした。',
  'Leyendo imagen…': '画像を読み取り中…', 'Aplicando expresiones regulares…': '正規表現を適用中…', 'Aplicando plantilla…': 'テンプレートを適用中…',
  'Leyendo texto…': 'テキストを読み取り中…', 'No se detectó texto en la imagen.': '画像からテキストを検出できませんでした。',
  'No se detectaron resultados.': '結果を検出できませんでした。', 'Sin resultados.': '結果はありません。',
  'Lectura general · Revisar': '全体読み取り · 要確認', 'Baja confianza · Revisar': '信頼度が低い · 要確認',
  'Recortar y ajustar': '切り抜き・調整', 'Rotar a la izquierda': '左に回転', 'Rotar a la derecha': '右に回転',
  'Recortar arriba': '上を切り抜く', 'Recortar abajo': '下を切り抜く', 'Recortar izquierda': '左を切り抜く', 'Recortar derecha': '右を切り抜く',
  'Brillo': '明るさ', 'Contraste': 'コントラスト', 'Imagen de referencia': '参照画像', 'Tipo 1 · Manual': 'タイプ1 · 手動',
  'Tipo 2 · Desde texto': 'タイプ2 · テキストから', 'Tipo 3 · Regex': 'タイプ3 · 正規表現', 'Nueva evidencia': '新しい証拠',
  'Revisar evidencia': '証拠を確認', 'Toma una foto o selecciona un archivo.': '写真を撮影するか、ファイルを選択してください。',
  'Esta evidencia no tiene imagen adjunta.': 'この証拠には画像が添付されていません。', 'Usar cámara': 'カメラを使う', 'Tomar foto': '写真を撮る',
  'Cerrar cámara': 'カメラを閉じる', 'Subir imagen': '画像をアップロード', 'Editar desde el original': '元画像から編集',
  'Subir fotos': '写真をアップロード', 'Máximo de fotos alcanzado': '写真の上限に達しました', 'Quitar': '削除',
  'Eliminar foto': '写真を削除', '¿Eliminar esta foto de la evidencia?': 'この証拠から写真を削除しますか？',
  'Foto eliminada de la evidencia.': '証拠から写真を削除しました。',
  'Foto principal eliminada. Abre una miniatura para ver las otras fotos.': 'メイン写真を削除しました。他の写真はサムネイルから開けます。',
  'Haz clic aquí y pega una captura con Ctrl+V o Cmd+V. Puedes agregar hasta 5 fotos a esta evidencia.': 'ここをクリックしてCtrl+VまたはCmd+Vでスクリーンショットを貼り付けます。この証拠には最大5枚の写真を追加できます。',
  'Cada foto adicional puede tener hasta 8 MB.': '追加の写真は各8 MBまでです。',
  'Una evidencia puede tener hasta 5 imágenes en total.': '1件の証拠に追加できる画像は合計5枚までです。',
  'Marcar zona sensible': '機密領域をマーク', 'Deshacer zona': '領域を元に戻す', 'Terminar marcado': 'マークを完了',
  'Leer texto con OCR': 'OCRでテキストを読み取る', 'Plantilla OCR': 'OCRテンプレート', 'Selecciona una plantilla': 'テンプレートを選択',
  'Aplicar plantilla': 'テンプレートを適用', 'Reemplazar PDF o Word': 'PDFまたはWordを置き換える', 'Subir PDF o Word': 'PDFまたはWordをアップロード',
  'Ningún archivo seleccionado': 'ファイルが選択されていません', 'Datos del documento': '書類データ', 'Ejecución de prueba': 'テスト実行',
  'Adjunto actual:': '現在の添付ファイル：', 'Sin archivo adjunto.': '添付ファイルはありません。', 'Confirmar evidencia': '証拠を確認',
  'Guardar pendiente': '保留として保存', 'Eliminar evidencia': '証拠を削除', 'Evidencia confirmada.': '証拠を確認済みにしました。',
  'Renombrar proyecto': 'プロジェクト名を変更', 'Registrar evidencia': '証拠を登録', 'Buscar evidencia': '証拠を検索',
  'Caso, variante, nombre, folio, proyecto, tienda, total...': 'ケース、バリエーション、名前、伝票番号、プロジェクト、店舗、合計…',
  'Sin variante': 'バリエーションなし', 'Bandeja de evidencias': '証拠一覧', 'Filtros avanzados': '詳細フィルター',
  'Fecha desde': '開始日', 'Fecha hasta': '終了日', 'Formato': '形式', 'Agrupación': 'グループ化', 'Todas': 'すべて',
  'Evidencia': '証拠', 'Exportar': 'エクスポート', 'Seleccionar esta página': 'このページを選択', 'No se encontraron reportes.': 'レポートが見つかりません。',
  'Encuentra y descarga los archivos generados para tus pruebas.': 'テストで生成されたファイルを検索してダウンロードします。',
  'Reporte por proyecto o laboratorio': 'プロジェクトまたはラボ別レポート', 'Reporte': 'レポート', 'Agrupación': 'グループ化',
  'Creado desde': '作成開始日', 'Creado hasta': '作成終了日', 'Estado de ejecución': '実行状態', 'Resumen de ejecución': '実行サマリー',
  'Renombrar': '名前を変更', 'Renombrar reporte': 'レポート名を変更', 'Nombre del reporte': 'レポート名', 'Generar reporte': 'レポートを作成',
  'Resultados filtrados': '絞り込み結果', 'Privacidad de las imágenes': '画像のプライバシー', 'Reporte listo': 'レポートの準備ができました',
  'El archivo está disponible en la bandeja de reportes.': 'ファイルはレポート一覧から利用できます。', 'Descargar reporte': 'レポートをダウンロード',
  'Caso de prueba': 'テストケース', 'La búsqueda no devolvió resultados.': '検索結果はありません。', 'Selecciona un proyecto': 'プロジェクトを選択',
  'Selecciona un laboratorio': 'ラボを選択', 'Selecciona un proyecto y laboratorio válidos.': '有効なプロジェクトとラボを選択してください。',
  'Revisa los filtros avanzados para acotar la búsqueda.': '詳細フィルターを確認して検索範囲を絞ってください。',
  'Registro de pruebas de seguridad.': 'セキュリティテスト記録。', 'Registro de pruebas no funcionales.': '非機能テスト記録。',
  'Revisa la actividad de los usuarios y los cambios en el espacio QA.': 'QAスペースのユーザー操作と変更を確認します。',
  'Uso de la base de datos': 'データベース使用量', 'Actualizado al abrir auditoría · estimación de almacenamiento': '監査画面を開いたときに更新 · ストレージの推定値',
  'Tabla con mayor tamaño': '最大サイズのテーブル', 'Más registros estimados': '推定レコード数が最多', 'Aún no hay actividad.': 'アクティビティはありません。',
  'Todavía no hay pruebas registradas.': 'テストはまだ登録されていません。', 'Función de negocio': 'ビジネス機能',
  'Template de correo': 'メールテンプレート', 'Canal': 'チャネル', 'URL del ticket en Jira': 'JiraチケットURL',
  'URL del proyecto en Jira': 'JiraプロジェクトURL', 'Resultado esperado': '期待される結果', 'Pasos': '手順',
  'Guardar caso': 'ケースを保存', 'Agregar caso': 'ケースを追加', 'Editar caso': 'ケースを編集',
  'Copiar': 'コピー', 'Copiar caso': 'テストケースをコピー', 'Crear copia': 'コピーを作成',
  'El ID de caso identifica las evidencias vinculadas y no se puede cambiar mientras tenga evidencias.': 'ケースIDは関連付けられた証拠を特定するため、証拠がある場合は変更できません。',
  'Nombre del caso': 'ケース名',
  'Selecciona un laboratorio': 'ラボを選択', 'Selecciona entre 1 y 5 imágenes.': '画像を1〜5枚選択してください。',
  'Guardar para revisión': '確認用に保存', 'Confirmar imágenes': '画像を確認', 'Elige un proyecto, un laboratorio y un caso para registrar la evidencia.': '証拠を登録するプロジェクト、ラボ、ケースを選択してください。',
  'Escribe una expresión regular válida.': '有効な正規表現を入力してください。', 'Identificador de filtro inválido.': 'フィルター識別子が無効です。',
  'No se pudo completar la solicitud.': 'リクエストを完了できませんでした。', 'Formato inválido': '形式が正しくありません。',
  'Español': 'スペイン語', 'English': '英語', '日本語': '日本語', 'Loyalty members view': '会員一覧',
  'transaction amount view': '取引金額表示', 'Member ID': '会員ID', 'Allure': 'Allure', 'Fallidos': '失敗',
  'Arrastra sobre la imagen para marcar solo el valor del campo.': '画像上をドラッグして、項目の値だけを指定してください。',
  'Para folios, fechas, horas y totales, el valor puede estar a la derecha o en la línea siguiente.': '伝票番号、日付、時刻、合計値は右側または次の行に表示される場合があります。',
  'Escribe el patrón sin barras delimitadoras. Para extraer solo el valor, usa un grupo entre paréntesis o un grupo llamado «valor».': '区切りのスラッシュを付けずにパターンを入力してください。値だけを抽出するには、キャプチャグループまたは「valor」という名前のグループを使用します。',
  'Escribe hasta cinco alternativas separadas por |, en orden de preferencia.': '優先順に「|」で区切って、最大5つの候補を入力してください。',
  'Selecciona un valor del texto y elige su campo. Se guarda el texto que lo rodea para encontrar el valor en otros documentos.': 'テキスト内の値を選択して項目を指定します。周囲のテキストを保存し、他の書類でも値を検索できるようにします。',
  'La imagen supera los 36 megapíxeles.': '画像が36メガピクセルを超えています。',
  'Esta plantilla no tiene una imagen de referencia disponible.': 'このテンプレートには参照画像がありません。',
  'Borde punteado para la etiqueta y continuo para el valor.': 'ラベルは点線、値は実線で囲まれます。',
  'Arrastra sobre la imagen para cubrir una zona en Word. El original queda disponible dentro de la aplicación.': '画像上をドラッグしてWord内で隠す領域を指定します。元画像はアプリ内で引き続き利用できます。',
  'Máximo 10 MB. Se guarda cifrado. Puedes guardar la evidencia sin subir imagen.': '最大10 MB。暗号化して保存します。画像なしで証拠を保存することもできます。',
  'Usa el mismo proyecto, laboratorio, caso, variante y número de ejecución para asociar varias evidencias.': '複数の証拠を関連付けるには、同じプロジェクト、ラボ、ケース、バリエーション、実行番号を使用してください。',
  'Evidencia guardada para revisión.': '証拠を確認用に保存しました。', 'Revisa o completa el texto reconocido antes de aplicar la plantilla.': 'テンプレートを適用する前に、認識されたテキストを確認または補完してください。',
  'Revisa estos valores:': '次の値を確認してください：', 'Sin lectura en la plantilla:': 'テンプレートで読み取れません：',
  'Revisa los valores sugeridos por la lectura general:': '全体読み取りで提案された値を確認してください：',
  'Revisa los datos sugeridos antes de confirmar.': '確認する前に、提案されたデータを確認してください。',
  'No se detectó texto legible. Ingresa los datos manualmente.': '読み取り可能なテキストが見つかりません。データを手動で入力してください。',
  'La imagen sigue disponible.': '画像は引き続き利用できます。', 'La cámara no está disponible. Usa «Subir imagen» para continuar.': 'カメラを利用できません。「画像をアップロード」から続行してください。',
  'Para la vista en vivo usa HTTPS. Puedes abrir la cámara del dispositivo o subir una imagen.': 'ライブ表示にはHTTPSが必要です。端末のカメラを起動するか、画像をアップロードできます。',
  'Vuelve a marcar las zonas sensibles después de ajustar la imagen.': '画像を調整した後、機密領域を再度指定してください。',
  'No se pudieron cargar las plantillas. Puedes usar la lectura general.': 'テンプレートを読み込めませんでした。全体読み取りを使用できます。',
  'Selecciona una imagen de hasta 14 MB.': '14 MB以下の画像を選択してください。', 'La imagen supera los 14 MB.': '画像が14 MBを超えています。',
  'Sube una imagen o un PDF/Word antes de guardar.': '保存する前に画像またはPDF/Wordをアップロードしてください。',
  'Toma la foto o cierra la cámara antes de guardar.': '保存する前に撮影するか、カメラを閉じてください。', 'El adjunto no puede superar 10 MB.': '添付ファイルは10 MB以下にしてください。',
  'Seleccionadas (': '選択済み (', 'Incluir solo imágenes con zonas ocultas': 'マスク済み領域のある画像のみ含める',
  'Incluir imágenes revisadas': '確認済みの画像を含める', 'Omitir todas las imágenes': 'すべての画像を除外',
  'Las zonas marcadas siempre se cubren. Usa imágenes revisadas para incluir también las que no requieren zonas ocultas.': '指定領域は常にマスクされます。マスクが不要な画像も含めるには、確認済み画像を選択してください。',
  'Reporte QA': 'QAレポート', 'Word (.docx)': 'Word (.docx)', 'Excel (.xlsx)': 'Excel (.xlsx)',
  'No se encontraron resultados.': '結果が見つかりません。', 'El reporte no se pudo generar': 'レポートを作成できませんでした',
  'Reporte eliminado': 'レポートを削除しました', 'Nombre del reporte actualizado.': 'レポート名を更新しました。',
  'Crea un laboratorio en Funcionales para generar un reporte por proyecto.': 'プロジェクト別レポートを作成するには、機能テストでラボを作成してください。',
  'La evidencia no tiene imagen adjunta.': 'この証拠には画像が添付されていません。',
  'El recuento de filas y el espacio por tabla son estimaciones del motor InnoDB; se actualizan como máximo cada minuto. El tamaño incluye datos e índices. Las imágenes se guardan en Evidencias e imágenes y los PDF/Word en Archivos adjuntos.': '行数とテーブル容量はInnoDBによる推定値で、最大1分ごとに更新されます。サイズにはデータとインデックスが含まれます。画像は「証拠と画像」に、PDF/Wordは「添付ファイル」に保存されます。'
}
const translationState = new WeakMap()
const attributeTranslationState = new WeakMap()
function translateText(node) {
  const old = translationState.get(node)
  const source = old && node.nodeValue === old.rendered ? old.source : node.nodeValue
  const trimmed = source.trim()
  if (!trimmed) return
  const language = user?.language || 'es'
  const dictionary = language === 'en' ? english : language === 'ja' ? japanese : undefined
  let translated = dictionary ? (dictionary[trimmed] ?? trimmed) : trimmed
  if (language === 'en') {
    let match = trimmed.match(/^Casos de la función: (.+)$/)
    if (match) translated = 'Cases for function: ' + match[1]
    match = trimmed.match(/^Página (\d+) de (\d+) · (\d+) registros$/)
    if (match) translated = `Page ${match[1]} of ${match[2]} · ${match[3]} records`
    match = trimmed.match(/^Ver (\d+)$/)
    if (match) translated = `View ${match[1]}`
    match = trimmed.match(/^(\d+) evidencias?$/)
    if (match) translated = `${match[1]} evidence record${match[1] === '1' ? '' : 's'}`
    match = trimmed.match(/^Exportar \((\d+)\)$/)
    if (match) translated = `Export (${match[1]})`
    match = trimmed.match(/^Seleccionadas \((\d+)\)$/)
    if (match) translated = `Selected (${match[1]})`
    match = trimmed.match(/^(\d+) imágenes seleccionadas$/)
    if (match) translated = `${match[1]} images selected`
    for (const [prefix, replacement] of [['Proyecto ', 'Project '], ['Laboratorio ', 'Lab '], ['Plantilla OCR · ', 'OCR template · '], ['Nueva plantilla OCR · ', 'New OCR template · '], ['Seleccionar ', 'Select ']]) {
      if (trimmed.startsWith(prefix)) { translated = replacement + trimmed.slice(prefix.length); break }
    }
  } else if (language === 'ja') {
    let match = trimmed.match(/^Casos de la función: (.+)$/)
    if (match) translated = '業務機能のケース：' + match[1]
    match = trimmed.match(/^Página (\d+) de (\d+) · (\d+) registros$/)
    if (match) translated = `${match[2]}ページ中${match[1]}ページ · ${match[3]}件`
    match = trimmed.match(/^Ver (\d+)$/)
    if (match) translated = `${match[1]}件を表示`
    match = trimmed.match(/^(\d+) evidencias?$/)
    if (match) translated = `${match[1]}件の証拠`
    match = trimmed.match(/^Exportar \((\d+)\)$/)
    if (match) translated = `エクスポート (${match[1]})`
    match = trimmed.match(/^Seleccionadas \((\d+)\)$/)
    if (match) translated = `選択済み (${match[1]})`
    match = trimmed.match(/^(\d+) imágenes seleccionadas$/)
    if (match) translated = `${match[1]}枚の画像を選択中`
    for (const [prefix, replacement] of [
      ['Proyecto ', 'プロジェクト '], ['Laboratorio ', 'ラボ '], ['Plantilla OCR · ', 'OCRテンプレート · '],
      ['Nueva plantilla OCR · ', '新しいOCRテンプレート · '], ['Seleccionar ', '選択：']
    ]) {
      if (trimmed.startsWith(prefix)) { translated = replacement + trimmed.slice(prefix.length); break }
    }
  }
  const rendered = source.slice(0, source.length - source.trimStart().length) + translated
    + source.slice(source.trimEnd().length)
  translationState.set(node, { source, rendered })
  if (node.nodeValue !== rendered) node.nodeValue = rendered
}
function translateAttribute(element, name) {
  const states = attributeTranslationState.get(element) || new Map()
  const old = states.get(name)
  const currentValue = element.getAttribute(name)
  const source = old && currentValue === old.rendered ? old.source : currentValue
  const dictionary = user?.language === 'en' ? english : user?.language === 'ja' ? japanese : undefined
  const rendered = dictionary ? (dictionary[source] ?? source) : source
  states.set(name, { source, rendered })
  attributeTranslationState.set(element, states)
  if (currentValue !== rendered) element.setAttribute(name, rendered)
}
function translateTree(root) {
  if (!root) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) translateText(walker.currentNode)
  const elements = root.nodeType === Node.ELEMENT_NODE ? [root, ...root.querySelectorAll('*')] : [...root.querySelectorAll?.('*') || []]
  for (const element of elements) for (const name of ['placeholder', 'title', 'aria-label', 'data-label']) {
    if (element.hasAttribute(name)) translateAttribute(element, name)
  }
}
function applyLanguage(root = document.querySelector('#workspace')) {
  document.documentElement.lang = user?.language || 'es'
  document.title = user?.language === 'en' ? 'EviTest · Test Management'
    : user?.language === 'ja' ? 'EviTest · テスト管理' : 'EviTest · Gestión de pruebas'
  translateTree(root)
}
const languageObserver = new MutationObserver(records => {
  for (const record of records) {
    if (record.type === 'characterData') translateText(record.target)
    else if (record.type === 'attributes') translateAttribute(record.target, record.attributeName)
    else for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) translateTree(node)
  }
})
languageObserver.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
  attributeFilter: ['placeholder', 'title', 'aria-label', 'data-label'] })
const paths = {
  brand: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="m8 12 3 3 5-6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  dashboard: '<path d="M4 19h16M7 15v-4m5 4V5m5 10V8"/>',
  functional: '<path d="M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8"/>',
  nonFunctional: '<path d="M3 17a9 9 0 1 1 18 0M12 17l4-6M3 17h4m10 0h4"/><circle cx="12" cy="17" r="1"/>',
  report: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  shield: '<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10zM9 12l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-15a3 3 0 1 1 0 6m2 3c2 0 3 2 3 4v2"/>',
  logout: '<path d="M10 4H4v16h6m4-4 4-4-4-4m4 4H9"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6"/>',
  bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20a2 2 0 0 0 4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  export: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 18 6-6 4 4 3-3 5 5"/>'
}
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>'
const clearFiltersButton = (id, active) => '<button type="button" id="' + id + '" class="clear-filters-button' + (active ? ' is-active' : '')
  + '"' + (active ? ' aria-label="Limpiar filtros" title="Limpiar filtros"' : '') + '>' + icon('close')
  + '<span>' + (active ? 'Limpiar filtros' : 'Limpiar') + '</span></button>'
for (const target of $$('[data-icon]')) target.innerHTML = icon(target.dataset.icon)

let user
let current = 'evidences'
let page = 1
let filters = {}
let reportFilters = {}
let dashboardFilters = {}
let dashboardPage = 1
let dashboardMetric = ''
let dashboardBusinessFunction = ''
const listPages = { nonFunctional: 1, security: 1, reports: 1, audit: 1, users: 1 }
let activeLab = ''
let functionalSearch = ''
let matrixCaseFilter = 'all'
let evidenceMatrixContext
let selected = new Set()
let pendingEditor
let cleanup
let toastTimer
let loadRevision = 0
let runtimeLogStream
let runtimeLoggingOn = false
const canEdit = () => user?.role !== 'viewer'
const admin = () => user?.role === 'admin'

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char])
}

async function api(path, options = {}) {
  const response = await fetch('/api' + path, {
    method: options.method,
    body: options.data instanceof FormData ? options.data : JSON.stringify(options.data),
    headers: { 'X-EviTest-Client': 'web', ...(options.data && !(options.data instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }
  })
  if (!response.ok) {
    if (response.status === 401 && path !== '/login') showLogin()
    const { error } = await response.json().catch(() => ({}))
    throw new Error(error || 'No se pudo completar la solicitud.')
  }
  if (response.status === 204) return undefined
  const result = await response.json()
  if (Array.isArray(result) && response.headers.has('X-Page')) {
    return { items: result, page: Number(response.headers.get('X-Page')),
      pageSize: Number(response.headers.get('X-Page-Size')), total: Number(response.headers.get('X-Total-Count')) }
  }
  return result
}

const data = form => Object.fromEntries(new FormData(form))
const query = values => new URLSearchParams(Object.entries(values).filter(([, value]) => value != null && value !== ''))
const reportLink = id => '/api/reports/' + id + '/file'
const imageLink = (id, version) => '/api/evidences/' + id + '/image/' + version
const locale = () => user?.language === 'en' ? 'en-CA' : user?.language === 'ja' ? 'ja-JP' : 'es-CL'
const stamp = value => value ? new Date(value.replace(' ', 'T') + 'Z').toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) : '—'
const dateStamp = value => value ? new Date(value.replace(' ', 'T') + 'Z').toLocaleDateString(locale()) : '—'
const localDateValue = value => {
  const date = value || new Date()
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
const byteSize = value => {
  const bytes = Number(value) || 0
  if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toLocaleString(locale(), { maximumFractionDigits: 1 }) + ' GB'
  if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toLocaleString(locale(), { maximumFractionDigits: 1 }) + ' MB'
  return (bytes / 1024).toLocaleString(locale(), { maximumFractionDigits: 1 }) + ' KB'
}

function toast(message, error = false) {
  const target = $('#toast')
  target.textContent = message
  target.hidden = false
  target.toggleAttribute('data-error', error)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { target.hidden = true }, 5200)
}

function bind(form, action, errorTarget) {
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const buttons = $$('button', form).filter(button => button.type === 'submit')
    buttons.forEach(button => { button.disabled = true })
    if (errorTarget) errorTarget.textContent = ''
    try { await action(event) } catch (error) {
      if (errorTarget) errorTarget.textContent = error.message
      else toast(error.message, true)
    } finally {
      buttons.forEach(button => { button.disabled = false })
    }
  })
}

function act(handler) {
  return async event => {
    const button = event.currentTarget
    button.disabled = true
    try { await handler(event) } catch (error) { toast(error.message, true) }
    finally { button.disabled = false }
  }
}

function showLogin() {
  user = undefined
  document.documentElement.lang = 'es'
  document.title = 'EviTest · Gestión de pruebas'
  $('#online-count').hidden = true
  loadRevision++
  closeDialog()
  if (pendingEditor) {
    pendingEditor.abort()
    pendingEditor = undefined
  }
  main.replaceChildren()
  selected.clear()
  filters = {}
  reportFilters = {}
  evidenceMatrixContext = undefined
  page = 1
  $('#workspace').hidden = true
  $('#login').hidden = false
}
async function enter(account) {
  user = account
  $('#login').hidden = true
  $('#workspace').hidden = false
  $('#avatar').textContent = user.email[0].toUpperCase()
  $('#user-email').textContent = user.email
  $('#user-role').textContent = roles[user.role]
  $$('[data-admin]').forEach(item => { item.hidden = !admin() })
  $$('[data-editor]').forEach(item => { item.hidden = !canEdit() })
  applyLanguage($('#workspace'))
  await load('evidences')
  refreshNotifications()
  const evidence = new URL(location.href).searchParams.get('evidence')
  if (evidence) await openEvidence(evidence)
}

bind($('#login-form'), async () => {
  await enter(await api('/login', { method: 'POST', data: data($('#login-form')) }))
  $('#login-form').reset()
}, $('#login-error'))
$('#logout').onclick = act(async () => {
  await stopRuntimeLogging()
  await api('/logout', { method: 'POST' })
  if (location.search) history.replaceState(null, '', '/')
  showLogin()
})
$('#profile').onclick = () => load('account')
for (const button of $$('[data-view]')) button.onclick = () => {
  if (button.dataset.view === 'evidences') evidenceMatrixContext = undefined
  return load(button.dataset.view)
}

function closeDialog() {
  closeImageViewer()
  cleanup?.()
  cleanup = undefined
  if (modal.open) modal.close()
  dialog.replaceChildren()
}

function closeImageViewer() {
  if (imageViewer.open) imageViewer.close()
  imageViewer.replaceChildren()
}

function showEvidenceImages(images, startIndex = 0) {
  if (!images.length) return
  let current = Math.max(0, Math.min(startIndex, images.length - 1))
  const render = () => {
    const image = images[current]
    imageViewer.innerHTML = '<header class="evidence-viewer-head"><h2>Vista previa de evidencias</h2>'
      + '<button type="button" class="icon-button" data-viewer-close aria-label="Cerrar">' + icon('close') + '</button></header>'
      + '<div class="evidence-viewer-stage"><button type="button" data-viewer-prev aria-label="Imagen anterior"'
      + (images.length < 2 ? ' disabled' : '') + '>‹</button><img src="' + escape(image.src) + '" alt="Evidencia '
      + (current + 1) + ' de ' + images.length + '"><button type="button" data-viewer-next aria-label="Imagen siguiente"'
      + (images.length < 2 ? ' disabled' : '') + '>›</button></div>'
      + '<p class="evidence-viewer-count">' + (current + 1) + ' / ' + images.length + '</p>'
      + (image.originalSrc ? '<p class="evidence-viewer-original"><a href="' + escape(image.originalSrc)
        + '" target="_blank" rel="noopener">Ver imagen original</a></p>' : '')
      + (images.length > 1 ? '<nav class="evidence-viewer-thumbnails" aria-label="Todas las evidencias">'
        + images.map((entry, index) => '<button type="button" data-viewer-image="' + index + '" aria-label="Ver imagen '
          + (index + 1) + '" aria-current="' + (index === current) + '"><img src="' + escape(entry.src) + '" alt=""></button>').join('')
        + '</nav>' : '')
    imageViewer.querySelector('[data-viewer-close]').onclick = closeImageViewer
    imageViewer.querySelector('[data-viewer-prev]').onclick = () => { current = (current - 1 + images.length) % images.length; render() }
    imageViewer.querySelector('[data-viewer-next]').onclick = () => { current = (current + 1) % images.length; render() }
    imageViewer.querySelectorAll('[data-viewer-image]').forEach(button => {
      button.onclick = () => { current = Number(button.dataset.viewerImage); render() }
    })
  }
  render()
  if (!imageViewer.open) imageViewer.showModal()
  imageViewer.focus({ preventScroll: true })
}

imageViewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' && imageViewer.open) {
    event.preventDefault()
    imageViewer.querySelector('[data-viewer-prev]')?.click()
  } else if (event.key === 'ArrowRight' && imageViewer.open) {
    event.preventDefault()
    imageViewer.querySelector('[data-viewer-next]')?.click()
  }
})
imageViewer.addEventListener('click', event => {
  if (event.target === imageViewer) closeImageViewer()
})
imageViewer.addEventListener('close', () => imageViewer.replaceChildren())
modal.addEventListener('cancel', event => {
  event.preventDefault()
  closeDialog()
})

function openDialog(title, contents, narrow = false) {
  closeDialog()
  modal.classList.toggle('narrow', narrow)
  dialog.innerHTML = '<header class="dialog-head"><h2>' + escape(title) + '</h2><button class="icon-button" id="close-dialog" aria-label="Cerrar">' + icon('close') + '</button></header>' + contents
  $('#close-dialog').onclick = closeDialog
  modal.showModal()
}

function heading(title, subtitle, actions = '') {
  return '<header class="heading"><div><h1>' + title + '</h1><p>' + subtitle + '</p></div>' + actions + '</header>'
}

function control(name, value = '', options, settings = {}) {
  const { label = fields[name] || name, required = false, type = 'text', placeholder = '', full = false,
    maxLength = type === 'password' ? 200 : 120 } = settings
  const common = ' name="' + name + '" ' + (required ? 'required' : '')
  const values = Array.isArray(options) ? Object.fromEntries(options.map(item => [item, item])) : options
  const input = values
    ? '<select' + common + '>' + Object.entries(values).map(([key, text]) =>
      '<option value="' + escape(key) + '"' + (key === value ? ' selected' : '') + '>' + escape(text) + '</option>').join('') + '</select>'
    : type === 'textarea'
      ? '<textarea maxlength="4000"' + common + '>' + escape(value) + '</textarea>'
      : '<input type="' + type + '"' + common + ' maxlength="' + maxLength + '" value="' + escape(value) + '" placeholder="' + escape(placeholder) + '">'
  return '<label' + (full ? ' class="full"' : '') + '>' + escape(label) + input + '</label>'
}

const createProjectChoice = '__create_project__'
function projectPicker(projects, selected = '', separateName = false) {
  const choices = Object.fromEntries(projects.map(project => [project.name, project.name]))
  choices[createProjectChoice] = 'Crear proyecto nuevo'
  return control(separateName ? 'projectChoice' : 'project', selected,
    { '': 'Selecciona un proyecto', ...choices },
    { label: 'Proyecto', required: true })
}

function projectCreationFields(teams, selectTeam, selectedTeam = '', separateName = false) {
  const teamOptions = { '': 'Selecciona un team', ...Object.fromEntries(teams.map(team => [team.id, team.name])) }
  return '<div class="full grid" id="new-project-fields" hidden>'
    + control(separateName ? 'project' : 'projectName', '', undefined, { label: 'Nombre del nuevo proyecto' })
    + (selectTeam ? control('teamId', selectedTeam, teamOptions, { label: 'Equipo del proyecto' }) : '')
    + '<p class="helper full">El proyecto quedará asociado a un equipo. Solo sus miembros podrán verlo.</p></div>'
}

function bindProjectCreation(form, canCreate, { separateName = false } = {}) {
  const choice = form.elements[separateName ? 'projectChoice' : 'project']
  const fields = $('#new-project-fields', form)
  const name = form.elements[separateName ? 'project' : 'projectName']
  const team = form.elements.teamId
  const submit = form.querySelector('[type=submit]')
  const update = () => {
    const creating = choice.value === createProjectChoice
    fields.hidden = !creating
    if (name) name.required = creating
    if (team) team.required = creating
    submit.disabled = creating && !canCreate
  }
  choice.addEventListener('change', update)
  update()
}

function resolveProjectSelection(form, values, { separateName = false } = {}) {
  const choice = form.elements[separateName ? 'projectChoice' : 'project']
  if (!choice) return values
  const isNew = choice.value === createProjectChoice
  values.project = isNew
    ? form.elements[separateName ? 'project' : 'projectName'].value.trim()
    : choice.value
  if (separateName) delete values.projectChoice
  delete values.projectName
  if (!isNew) delete values.teamId
  return values
}

const options = (items, text = 'Todos') => ({ '': text, ...Object.fromEntries(items.map(item => [item, item])) })
function pill(value, count) {
  const style = ['Confirmada', 'Aprobado', 'Ejecutado', 'En línea', 'Online'].includes(value) ? 'ok'
    : ['Pendiente', 'En revisión'].includes(value) ? 'pending'
      : value === 'Bloqueado' ? 'blocked' : ['Fallido', 'Fallado'].includes(value) ? 'error' : ''
  return '<span class="pill ' + style + '">' + escape(count === undefined ? value : value + ': ' + count) + '</span>'
}
function table(head, rows, empty) {
  if (!rows.length) return '<p class="empty">' + empty + '</p>'
  return '<div class="table-wrap"><table><thead><tr>' + head.map(value => '<th scope="col">' + value + '</th>').join('')
    + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'
}

function pageControls(key, page, total, pageSize) {
  const pages = Math.ceil(total / pageSize)
  return pages > 1 ? '<div class="pagination"><button id="' + key + '-prev"' + (page <= 1 ? ' disabled' : '')
    + '>Anterior</button><span>Página ' + page + ' de ' + pages + ' · ' + total + ' registros</span><button id="'
    + key + '-next"' + (page >= pages ? ' disabled' : '') + '>Siguiente</button></div>' : ''
}

function bindPageControls(key, stateKey, view) {
  if ($('#' + key + '-prev')) $('#' + key + '-prev').onclick = () => { listPages[stateKey]--; load(view) }
  if ($('#' + key + '-next')) $('#' + key + '-next').onclick = () => { listPages[stateKey]++; load(view) }
}

async function load(view = current, options = {}) {
  const previousScrollY = options.preserveScroll ? window.scrollY : 0
  if (current === 'audit' && view !== 'audit') await stopRuntimeLogging()
  const route = {
    dashboard: '/dashboard?' + query({ ...dashboardFilters, page: dashboardPage, metric: dashboardMetric,
      businessFunction: dashboardBusinessFunction }),
    functional: '/functional-labs' + (activeLab ? '/' + activeLab : ''),
    nonFunctional: '/test-records/non-functional?' + query({ page: listPages.nonFunctional }),
    security: '/test-records/security?' + query({ page: listPages.security }),
    evidences: '/evidences?' + query({ ...filters, page }),
    reports: '/reports?' + query({ ...reportFilters, page: listPages.reports }),
    audit: '/audit?' + query({ page: listPages.audit }), users: '/users?' + query({ page: listPages.users }),
    templates: '/ocr-templates', account: '/me'
  }[view]
  if (!route || !Object.hasOwn(views, view)) {
    toast('Esta sección no está disponible. Recarga la página.', true)
    return
  }
  const revision = ++loadRevision
  current = view
  if (view !== 'evidences') evidenceMatrixContext = undefined
  $('#breadcrumb').textContent = views[view]
  for (const button of $$('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
  if (view !== 'evidences' || !$('#filters')) main.innerHTML = '<p role="status">Cargando…</p>'
  try {
    const response = await api(route)
    if (view === 'users') response.teams = await api('/teams')
    if (revision !== loadRevision) return
    ;({ dashboard: renderDashboard, functional: activeLab ? renderLab : renderLabs,
      nonFunctional: response => renderTestRecords('non-functional', views.nonFunctional, response),
      security: response => renderTestRecords('security', views.security, response),
      evidences: renderEvidence, reports: renderReports, audit: renderAudit, users: renderUsers,
      templates: renderTemplates, account: renderAccount })[view](response)
    applyLanguage($('#workspace'))
    if (options.preserveScroll) requestAnimationFrame(() => window.scrollTo({ top: previousScrollY }))
  } catch (error) {
    if (revision === loadRevision && user && view === 'evidences') {
      if (!$('#filters')) renderEvidence({ items: [], total: 0 })
      $('#evidence-content')?.replaceChildren()
      const message = $('#evidence-alert')
      message.textContent = error.message
      message.hidden = false
      message.setAttribute('role', 'alert')
    } else if (revision === loadRevision && user) main.innerHTML = '<p role="alert">' + escape(error.message) + '</p>'
  }
}

function testReportUrl(section, id) {
  return '/api/test-records/' + section + '/' + encodeURIComponent(id) + '/report'
}

function testRecordPayload(form, values) {
  const file = $('#test-record-file', form)?.files[0]
  if (file && (!/\.html?$/i.test(file.name) || file.size > 2 * 1024 * 1024)) {
    throw new Error('Adjunta un archivo HTML de hasta 2 MB.')
  }
  const body = new FormData()
  body.append('data', JSON.stringify(values))
  if (file) body.append('report', file)
  return body
}

function renderTestRecords(section, title, { categories, items, total, page, pageSize }) {
  const nonFunctional = section === 'non-functional'
  const rows = items.map((item, index) => '<tr><td>'
    + (nonFunctional ? '<button class="link" data-non-functional="' + escape(item.id) + '">' + escape(item.name) + '</button>' : escape(item.name))
    + '</td><td>' + escape(item.project)
    + '</td><td>' + escape(nonFunctional ? item.tool : item.category) + '</td><td>' + pill(item.result)
    + '</td><td class="cell-nowrap">' + stamp(item.created) + '</td><td>'
    + (item.hasReport ? '<div class="actions"><button data-test-report="' + index + '">Ver HTML</button>'
      + (nonFunctional ? '<a class="button" download href="'
        + escape(testReportUrl(section, item.id)) + '?view=download">Descargar original</a>' : '') + '</div>' : '—') + '</td></tr>')
  main.innerHTML = heading(title, section === 'security' ? 'Registro de pruebas de seguridad.' : 'Registro de pruebas no funcionales.',
    canEdit() ? '<button class="primary" id="new-test-record">Nueva prueba</button>' : '')
    + '<section class="panel">' + table(['Nombre', 'Proyecto', nonFunctional ? 'Herramienta' : 'Tipo',
      nonFunctional ? 'Estado' : 'Resultado', 'Fecha', 'Reporte'], rows,
      'Todavía no hay pruebas registradas.') + pageControls('test-records', page, total, pageSize) + '</section>'
  bindPageControls('test-records', section === 'non-functional' ? 'nonFunctional' : 'security',
    section === 'non-functional' ? 'nonFunctional' : 'security')
  if (canEdit()) $('#new-test-record').onclick = () => testRecordDialog(section, categories)
  for (const button of $$('[data-non-functional]', main)) {
    button.onclick = act(() => openNonFunctionalRecord(button.dataset.nonFunctional))
  }
  for (const button of $$('[data-test-report]', main)) {
    button.onclick = () => {
      const item = items[button.dataset.testReport]
      openTestReport(item.name, testReportUrl(section, item.id))
    }
  }
}

async function openNonFunctionalRecord(id) {
  const path = '/test-records/non-functional/' + id
  const revision = loadRevision
  const item = await api(path)
  if (revision !== loadRevision) return
  const report = testReportUrl('non-functional', id)
  openDialog(item.name, '<form class="dialog-body grid" id="non-functional-form">'
    + '<p><strong>Proyecto</strong><br>' + escape(item.project) + '</p>'
    + '<p><strong>Herramienta</strong><br>' + escape(item.tool) + '</p>'
    + (canEdit() && item.result === 'Pendiente'
      ? control('result', item.result, ['Pendiente', 'Ejecutado', 'Fallado'], { label: 'Estado' })
      : '<p><strong>Estado</strong><br>' + pill(item.result) + '</p>')
    + (canEdit() ? control('observations', item.observations, undefined, { type: 'textarea', full: true })
      : '<div class="full"><strong>Observaciones</strong><p class="case-text">' + escape(item.observations || '—') + '</p></div>')
    + (canEdit() && !item.hasReport ? '<label class="full">Reporte HTML<input id="test-record-file" type="file" accept=".html,.htm,text/html"></label>' : '')
    + '<div class="actions full">'
    + (canEdit() ? '<button type="submit" class="primary">Guardar cambios</button>' : '')
    + (item.hasReport ? '<button type="button" id="non-functional-report">Ver HTML</button>'
      + '<a class="button" download href="' + escape(report) + '?view=download">Descargar original</a>' : '')
    + '</div><p class="full error-text" id="non-functional-error" role="alert"></p></form>', true)
  const form = $('#non-functional-form')
  if (canEdit()) bind(form, async () => {
    const values = data(form)
    const payload = $('#test-record-file', form)?.files.length ? testRecordPayload(form, values) : values
    await api(path, { method: 'PATCH', data: payload })
    if (!form.isConnected) return
    await load('nonFunctional')
    if (form.isConnected && current === 'nonFunctional') await openNonFunctionalRecord(id)
  }, $('#non-functional-error'))
  if (item.hasReport) $('#non-functional-report').onclick = () => openTestReport(item.name, report,
    act(() => openNonFunctionalRecord(id)))
}

function openTestReport(name, url, onBack) {
  const original = url + '?view=original'
  openDialog(name, '<div class="dialog-body">'
    + (onBack ? '<button id="back-to-non-functional" type="button">Volver a la prueba</button>' : '')
    + '<div class="actions test-report-options" hidden><button id="report-summary" aria-pressed="true">Resumen</button>'
    + '<button id="report-original" aria-pressed="false">HTML original</button></div>'
    + '<iframe class="test-report-frame" sandbox title="Reporte HTML" src="' + escape(url) + '"></iframe></div>')
  const iframe = $('.test-report-frame', dialog)
  const summaryButton = $('#report-summary')
  const originalButton = $('#report-original')
  if (onBack) $('#back-to-non-functional').onclick = onBack
  const show = originalView => {
    iframe.setAttribute('sandbox', originalView ? 'allow-scripts' : '')
    iframe.src = originalView ? original : url
    summaryButton.setAttribute('aria-pressed', String(!originalView))
    originalButton.setAttribute('aria-pressed', String(originalView))
  }
  summaryButton.onclick = () => show(false)
  originalButton.onclick = () => show(true)
  fetch(original, { method: 'HEAD' }).then(response => {
    if (response.ok && iframe.isConnected) $('.test-report-options', dialog).hidden = false
  }).catch(() => {})
}

async function testRecordDialog(section, categories) {
  const nonFunctional = section === 'non-functional'
  const dashboard = await api('/dashboard')
  const teams = nonFunctional ? await api('/teams') : []
  const projects = dashboard.projectOptions
  const canCreateInTeam = user.role === 'admin' || teams.length > 0
  const showTeam = nonFunctional && (user.role === 'admin' || teams.length > 1)
  const initialProjectChoice = nonFunctional && !projects.length && canCreateInTeam ? createProjectChoice : ''
  const defaultTeam = teams.length === 1 ? teams[0].id : ''
  openDialog('Nueva prueba', '<form class="dialog-body grid" id="test-record-form">'
    + (nonFunctional
      ? projectPicker(projects, initialProjectChoice) + projectCreationFields(teams, showTeam, defaultTeam)
      : control('project', '', Object.fromEntries(projects.map(project => [project.name, project.name])),
        { label: 'Proyecto', required: true }))
    + control('name', '', undefined, { label: 'Nombre de la prueba', required: true })
    + (nonFunctional ? '<p><strong>Herramienta</strong><br>k6</p><p><strong>Estado</strong><br>' + pill('Pendiente') + '</p>'
      + control('observations', '', undefined, { type: 'textarea', full: true })
      : control('category', categories[0], categories, { label: 'Tipo de prueba' }) + control('result', 'Pendiente', results))
    + '<label class="full">Reporte HTML<input id="test-record-file" type="file" accept=".html,.htm,text/html"></label>'
    + '<p class="helper full">Opcional. Archivos HTML de hasta 2 MB.</p>'
    + '<div class="actions full"><button class="primary" type="submit">Guardar prueba</button></div>'
    + '<p class="full error-text" id="test-record-error" role="alert"></p></form>', true)
  const form = $('#test-record-form')
  if (nonFunctional) bindProjectCreation(form, canCreateInTeam)
  bind(form, async () => {
    const values = nonFunctional ? resolveProjectSelection(form, data(form)) : data(form)
    const body = testRecordPayload(form, nonFunctional ? { ...values, category: categories[0] } : values)
    await api('/test-records/' + section, { method: 'POST', data: body })
    if (!form.isConnected) return
    closeDialog()
    toast('Prueba guardada.')
    listPages[nonFunctional ? 'nonFunctional' : 'security'] = 1
    await load()
  }, $('#test-record-error'))
}

function showExecution({ project, cycle, caseId, variant, execution, executionId, matrixCaseId }, matrixContext) {
  evidenceMatrixContext = matrixContext
  filters = { project, cycle, caseId, variant, ...(execution ? { execution } : {}),
    ...(variant === '' ? { noVariant: '1' } : {}), ...(executionId ? { executionId } : { matrixCaseId }) }
  selected.clear()
  page = 1
  return load('evidences')
}

function businessFunctionAnalytics(rows = []) {
  if (!rows.length) return '<section class="panel business-function-analytics"><h2>Calidad por función de negocio</h2>'
    + '<p class="empty">No hay casos funcionales para estos filtros.</p></section>'
  const number = value => Number(value || 0).toLocaleString(locale())
  const maxCases = Math.max(1, ...rows.map(row => row.totalCases))
  const values = rows.map(row => ({ ...row,
    executedCases: row.failedCases + row.approvedCases,
    failureRate: row.failedCases + row.approvedCases
      ? row.failedCases / (row.failedCases + row.approvedCases) * 100 : 0
  }))
  const filterButton = (row, classes, contents) => '<button type="button" class="' + classes
    + '" data-business-function="' + escape(row.businessFunction) + '" title="Ver casos de esta función">' + contents + '</button>'
  const stackedRows = values.map(row => {
    let x = 0
    const rect = (className, count) => {
      const width = count / maxCases * 100
      const output = '<rect class="' + className + '" x="' + x.toFixed(3) + '" y="1" width="' + width.toFixed(3) + '" height="10" rx="2"></rect>'
      x += width
      return output
    }
    const label = row.businessFunction + ': ' + row.failedCases + ' fallidos, ' + row.approvedCases
      + ' aprobados, ' + row.blockedCases + ' bloqueados, ' + row.pendingCases + ' pendientes'
    return filterButton(row, 'business-function-row', '<span class="business-function-name">' + escape(row.businessFunction)
      + '</span><svg class="business-function-bars" viewBox="0 0 100 12" role="img" aria-label="' + escape(label) + '">'
      + rect('business-bar-failed', row.failedCases) + rect('business-bar-approved', row.approvedCases)
      + rect('business-bar-blocked', row.blockedCases) + rect('business-bar-pending', row.pendingCases)
      + '</svg><strong>' + number(row.failedCases) + ' / '
      + number(row.totalCases) + '</strong>')
  }).join('')
  const rateRows = [...values].sort((a, b) => (b.executedCases > 0) - (a.executedCases > 0)
    || b.failureRate - a.failureRate || b.executedCases - a.executedCases || a.businessFunction.localeCompare(b.businessFunction))
    .map(row => filterButton(row, 'business-function-row business-rate-row', '<span class="business-function-name">'
      + escape(row.businessFunction) + '</span><svg class="business-rate-bars" viewBox="0 0 100 12" role="img" aria-label="'
      + escape(row.executedCases ? Math.round(row.failureRate) + '% de ' + row.executedCases + ' casos ejecutados' : 'Sin casos ejecutados')
      + '"><rect class="business-rate-track" x="0" y="1" width="100" height="10" rx="2"></rect><rect class="business-rate-fill" x="0" y="1" width="'
      + row.failureRate.toFixed(3) + '" height="10" rx="2"></rect></svg><strong>'
      + (row.executedCases ? Math.round(row.failureRate) + '%' : '—') + '</strong><small>'
      + number(row.failedCases) + ' / ' + number(row.executedCases) + '</small>'))
    .join('')
  const tableRows = values.map(row => '<tr><td>' + filterButton(row, 'business-function-table-link', escape(row.businessFunction))
    + '</td><td>' + number(row.failedCases) + '</td><td>' + number(row.approvedCases) + '</td><td>'
    + number(row.blockedCases) + '</td><td>' + number(row.pendingCases) + '</td><td>' + number(row.executedCases) + '</td><td>'
    + (row.executedCases ? Math.round(row.failureRate) + '%' : '—') + '</td></tr>')
  return '<section class="panel business-function-analytics"><div class="section-heading"><h2>Calidad por función de negocio</h2></div>'
    + '<p class="helper">El indicador seleccionado, los filtros de proyecto y laboratorio se aplican a la calidad por función. Las fechas no alteran la matriz.</p>'
    + '<div class="business-function-charts"><section class="business-function-chart"><h3>Casos por estado y función de negocio</h3>'
    + '<div class="business-function-legend"><span><i class="business-legend-failed"></i>Fallidos</span>'
    + '<span><i class="business-legend-approved"></i>Aprobados</span><span><i class="business-legend-blocked"></i>Bloqueados</span>'
    + '<span><i class="business-legend-pending"></i>Pendientes</span></div>'
    + '<div class="business-function-list">' + stackedRows + '</div></section>'
    + '<section class="business-function-chart"><h3>Tasa de fallos y casos ejecutados</h3>'
    + '<p class="helper">Tasa = fallidos / casos ejecutados. Los pendientes no forman parte del denominador.</p>'
    + '<div class="business-function-list">' + rateRows + '</div></section></div>'
    + '<h3 class="business-function-table-title">Detalle por función de negocio</h3>'
    + table(['Función de negocio', 'Fallidos', 'Aprobados', 'Bloqueados', 'Pendientes', 'Casos ejecutados', 'Tasa de fallos'], tableRows,
      'No hay casos funcionales para estos filtros.') + '</section>'
}

function renderDashboard({ projectOptions, labs, totalCases, plannedCases, cases, total, detailTotal = total, inReview,
  resultCounts, page: shownPage, items, metric = '', businessFunctions, businessFunction = '' }) {
  dashboardPage = shownPage
  const stats = [['totalCases', 'Casos totales', totalCases], ['plannedCases', 'Casos en matrices', plannedCases],
    ['cases', 'Casos con evidencia', cases], ['executions', 'Ejecuciones', total], ['inReview', 'En revisión', inReview],
    ['approved', 'Aprobadas', resultCounts.Aprobado], ['failed', 'Fallidas', resultCounts.Fallido],
    ['blocked', 'Bloqueadas', resultCounts.Bloqueado], ['pendingCases', 'Pendientes de resultado', resultCounts.Pendiente]]
  const canDrilldown = !metric && !Object.values(dashboardFilters).some(Boolean)
  const caseMode = ['totalCases', 'plannedCases', 'cases', 'pendingCases'].includes(metric)
  const rows = items.map((item, i) => caseMode
    ? '<tr><td data-label="Caso">' + escape(item.caseId) + (item.variant ? '<small>' + escape(item.variant) + '</small>' : '') + '</td>'
      + '<td data-label="Nombre">' + escape(item.name || '—') + '</td><td data-label="Proyecto / Laboratorio">' + escape(item.project) + '<small>' + escape(item.cycle) + '</small></td>'
      + '<td data-label="Estado">' + (item.outcome === 'Mixto' ? '—' : pill(item.outcome)) + '</td>'
      + (businessFunction ? '<td data-label="Matriz"><button type="button" class="link" data-open-business-lab="'
        + escape(item.labId) + '">Abrir matriz</button></td>' : '') + '</tr>'
    : '<tr><td class="cell-nowrap" data-label="Caso"><button class="link" data-execution="' + i + '">'
    + escape(item.caseId) + '</button>' + (item.variant ? '<small>' + escape(item.variant) + '</small>' : '') + '</td>'
    + '<td data-label="Nombre">' + escape(item.name || '—') + '</td><td data-label="Proyecto">' + escape(item.project) + '<small>' + escape(item.cycle) + '</small></td>'
    + '<td data-label="Ejecución">' + escape(item.execution) + '</td><td data-label="Fecha">' + escape(item.lastDate || '—') + '</td>'
    + '<td data-label="Resultado"><div class="stat-pills">' + item.results.filter(result => result !== 'Mixto').map(result => pill(result)).join('') + '</div></td>'
    + '<td data-label="Revisión">' + pill(item.inReview ? 'En revisión' : 'Confirmada') + '</td>'
    + '</tr>')
  const pages = Math.ceil(detailTotal / 24)
  main.innerHTML = heading('Dashboard', 'Resultados de las ejecuciones registradas en Evidencias.')
    + '<section class="panel"><form id="dashboard-filters" class="filter-bar">'
    + control('projectId', dashboardFilters.projectId || '', {
      '': 'Todos los proyectos', ...Object.fromEntries(projectOptions.map(item => [item.id, item.name]))
    }, { label: 'Proyecto' })
    + control('labId', '', { '': 'Todos los laboratorios' }, { label: 'Laboratorio' })
    + control('from', dashboardFilters.from, undefined, { label: 'Desde', type: 'date' })
    + control('to', dashboardFilters.to, undefined, { label: 'Hasta', type: 'date' })
    + '<div class="actions"><button class="primary">Filtrar</button>' + clearFiltersButton('dashboard-reset',
      Object.values(dashboardFilters).some(Boolean) || Boolean(metric)) + '</div></form>'
    + '<p class="helper">Casos totales cuenta los casos de matriz y los casos con evidencia que no están asociados a una matriz. Casos con evidencia cuenta casos únicos con al menos una evidencia. Pendientes de resultado cuenta los casos de matriz sin evidencia. Las fechas filtran las evidencias.</p></section>'
    + '<dl class="dashboard-stats dashboard-summary">' + stats.map(([key, label, value]) => '<div class="panel' + (metric === key ? ' selected' : '') + '"><dt>'
      + '<button class="matrix-stat-button dashboard-metric-button" data-metric="' + key + '"' + (canDrilldown ? '' : ' disabled') + '><span>' + label + '</span><strong>' + value + '</strong></button>'
      + '</dt></div>').join('') + '</dl>'
    + (admin() ? businessFunctionAnalytics(businessFunctions || []) : '')
    + '<section id="dashboard-detail" class="panel"><div class="section-heading"><h2>' + (businessFunction ? 'Casos de la función: ' + escape(businessFunction)
      : metric ? stats.find(item => item[0] === metric)?.[1] || 'Detalle' : 'Ejecuciones') + '</h2>'
    + (metric ? '<button type="button" id="dashboard-clear-metric">Volver a ejecuciones</button>' : '') + '</div>'
    + table(caseMode ? ['Caso', 'Nombre', 'Proyecto / Laboratorio', 'Estado', ...(businessFunction ? ['Matriz'] : [])]
      : ['Caso', 'Nombre', 'Proyecto / Laboratorio', 'Ejecución', 'Fecha', 'Resultado', 'Revisión'], rows, 'No hay registros para estos filtros.')
    + (pages > 1 ? '<div class="actions pagination"><button id="dashboard-prev"' + (shownPage === 1 ? ' disabled' : '')
      + '>Anterior</button><span>Página ' + shownPage + ' de ' + pages + ' · ' + detailTotal + ' registros</span><button id="dashboard-next"'
      + (shownPage >= pages ? ' disabled' : '') + '>Siguiente</button></div>' : '') + '</section>'
  const form = $('#dashboard-filters')
  for (const button of $$('[data-metric]')) button.onclick = () => {
    if (button.disabled) return
    dashboardMetric = button.dataset.metric
    dashboardBusinessFunction = ''
    dashboardPage = 1
    load()
  }
  if ($('#dashboard-clear-metric')) $('#dashboard-clear-metric').onclick = () => {
    dashboardMetric = ''
    dashboardBusinessFunction = ''
    dashboardPage = 1
    load()
  }
  for (const button of $$('[data-business-function]')) button.onclick = () => {
    dashboardBusinessFunction = button.dataset.businessFunction
    dashboardMetric = 'plannedCases'
    dashboardPage = 1
    load()
  }
  for (const button of $$('[data-open-business-lab]')) button.onclick = () => {
    activeLab = button.dataset.openBusinessLab
    load('functional')
  }
  const updateLabs = selected => {
    const projectId = form.elements.projectId.value
    const matches = projectId ? labs.filter(lab => lab.projectId === projectId) : labs
    form.elements.labId.replaceChildren(new Option(projectId ? 'Todo el proyecto' : 'Todos los laboratorios', ''),
      ...matches.map(lab => new Option(projectId ? lab.cycle
        : projectOptions.find(item => item.id === lab.projectId)?.name + ' / ' + lab.cycle, lab.id)))
    form.elements.labId.value = matches.some(lab => lab.id === selected) ? selected : ''
  }
  form.elements.projectId.onchange = () => updateLabs(form.elements.labId.value)
  updateLabs(dashboardFilters.labId)
  bind(form, () => {
    const values = data(form)
    if (values.from && values.to && values.from > values.to) throw new Error('Revisa el rango de fechas.')
    dashboardFilters = values
    dashboardMetric = ''
    dashboardBusinessFunction = ''
    dashboardPage = 1
    return load()
  })
  $('#dashboard-reset').onclick = () => {
    dashboardFilters = {}
    dashboardMetric = ''
    dashboardBusinessFunction = ''
    dashboardPage = 1
    load()
  }
  if (pages > 1) {
    $('#dashboard-prev').onclick = () => { dashboardPage--; load() }
    $('#dashboard-next').onclick = () => { dashboardPage++; load() }
  }
  for (const button of $$('[data-execution]')) button.onclick = () => showExecution(items[button.dataset.execution])
}

const exampleAllure = 'https://cencosud.pages.cencosud.net/fidelidad/chile/fidcl_quality_assurance_automation/'
const allureLegend = 'Los resultados de Allure quedan fuera del conteo. Los casos creados en la matriz cuentan en el Dashboard y aparecen en Evidencias al adjuntarles una evidencia.'
const allureControl = value => control('allureUrl', value, undefined,
  { label: 'URL de Allure', type: 'url', maxLength: 2048, placeholder: exampleAllure, full: true })
function externalAnchor(value, label) {
  if (!value?.startsWith('https://')) return ''
  return '<a href="' + escape(value) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>'
}
const allureAnchor = value => externalAnchor(value, 'Abrir reporte Allure')
const jiraProjectAnchor = value => externalAnchor(value, 'Abrir proyecto en Jira')
const jiraTicketAnchor = value => externalAnchor(value, 'Abrir ticket en Jira')
const jiraControl = (name, value, label) => control(name, value, undefined, { label, type: 'url', maxLength: 2048, full: true })
const jiraTicketField = value => '<label class="full">URL del ticket en Jira<input name="jiraTicketUrl" type="url" readonly value="'
  + escape(value || '') + '" placeholder="Se completa automáticamente cuando Jira confirma la creación de la tarea."></label>'
  + (value ? '<small class="full">' + externalAnchor(value, 'Abrir tarea en Jira') + '</small>'
    : '<small class="full">Se completa automáticamente cuando Jira confirma la creación de la tarea.</small>')

function renderLabs(labs) {
  const editable = canEdit()
  const normalizedSearch = functionalSearch.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
  const matches = labs.map((lab, index) => ({ lab, index })).filter(({ lab }) => {
    const text = (lab.project + ' ' + lab.cycle).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
    return !normalizedSearch || text.includes(normalizedSearch)
  })
  const rows = matches.map(({ lab, index }) => '<tr><td data-label="Laboratorio"><button class="link" data-lab="' + escape(lab.id) + '">'
    + escape(lab.cycle) + '</button></td><td data-label="Proyecto">' + escape(lab.project)
    + (lab.jiraProjectUrl ? '<small>' + jiraProjectAnchor(lab.jiraProjectUrl) + '</small>' : '') + '</td>'
    + '<td data-label="Creado">' + dateStamp(lab.created) + '</td><td data-label="Casos">' + lab.caseCount + '</td><td data-label="Avance"><div class="stat-pills">'
    + pill('Aprobado', lab.approvedCount) + pill('Fallido', lab.failedCount) + pill('Bloqueado', lab.blockedCount)
    + pill('Pendiente', lab.pendingCount)
    + '</div></td><td data-label="Allure">'
    + (lab.allureUrl ? allureAnchor(lab.allureUrl) + '<small>' + allureLegend + '</small>' : '—') + '</td>'
    + (editable ? '<td><div class="actions"><button data-edit-lab="' + index + '">Editar</button>'
      + '<button class="danger" data-delete-lab="' + index + '">Eliminar</button></div></td>' : '') + '</tr>')
  main.innerHTML = heading('Pruebas funcionales', 'Matrices de prueba por proyecto.',
    editable ? '<button class="primary" id="new-lab">Nuevo laboratorio</button>' : '')
    + '<section class="panel"><form id="functional-search" class="toolbar evidence-search-toolbar"><label class="grow">Buscar proyecto o laboratorio'
    + '<input name="q" value="' + escape(functionalSearch) + '" placeholder="Nombre del proyecto o laboratorio"></label><button type="submit">Buscar</button>'
    + '<button type="button" id="clear-functional-search">Limpiar</button></form>'
    + table(['Laboratorio', 'Proyecto', 'Creado', 'Casos', 'Avance', 'Allure', ...(editable ? ['Acciones'] : [])],
      rows, normalizedSearch ? 'No hay proyectos o laboratorios que coincidan.' : 'Todavía no hay laboratorios.') + '</section>'
  bind($('#functional-search'), () => {
    functionalSearch = data($('#functional-search')).q.trim()
    renderLabs(labs)
  })
  $('#clear-functional-search').onclick = () => { functionalSearch = ''; renderLabs(labs) }
  for (const button of $$('[data-lab]')) button.onclick = () => {
    activeLab = button.dataset.lab
    matrixCaseFilter = 'all'
    load()
  }
  if (!editable) return
  $('#new-lab').onclick = () => labDialog()
  for (const button of $$('[data-edit-lab]')) button.onclick = () => labDialog(labs[button.dataset.editLab])
  for (const button of $$('[data-delete-lab]')) button.onclick = () => deleteLab(labs[button.dataset.deleteLab])
}

function deleteLab(lab) {
  confirmDelete('/functional-labs/' + lab.id, 'Eliminar laboratorio', {
    message: 'Se eliminarán el laboratorio y sus casos. Las evidencias registradas seguirán disponibles.',
    confirmationText: 'ELIMINAR',
    onDeleted: () => { activeLab = '' }
  })
}

async function labDialog(lab) {
  const [dashboard, teams] = lab ? [undefined, []] : await Promise.all([api('/dashboard'), api('/teams')])
  const projects = dashboard?.projectOptions || []
  const canCreateInTeam = user.role === 'admin' || teams.length > 0
  const showTeam = !lab && (user.role === 'admin' || teams.length > 1)
  const defaultTeam = teams.length === 1 ? teams[0].id : ''
  const initialProjectChoice = createProjectChoice
  openDialog(lab ? 'Editar laboratorio' : 'Nuevo laboratorio',
    '<form class="dialog-body grid" id="lab-form">'
    + (lab ? control('project', lab.project, undefined, { required: true })
      : projectPicker(projects, initialProjectChoice, true) + projectCreationFields(teams, showTeam, defaultTeam, true))
    + (!lab && !canCreateInTeam ? '<p class="helper full">Necesitas que un administrador te asigne a un team para crear proyectos y laboratorios.</p>' : '')
    + control('cycle', lab?.cycle, undefined, { label: 'Nombre del laboratorio', required: true })
    + jiraControl('jiraProjectUrl', lab?.jiraProjectUrl, 'URL del proyecto en Jira')
    + '<p class="helper full">Pega la URL del proyecto o del tablero Jira. EviTest obtiene la clave del proyecto desde la URL; puedes usar el mismo proyecto en varios laboratorios.</p>'
    + allureControl(lab?.allureUrl) + '<div class="actions full"><button type="submit" class="primary">Guardar</button>'
    + '<button type="button" id="use-example-allure">Usar URL de Fidelidad Chile</button></div>'
    + '<p class="full error" id="lab-error" role="alert"></p></form>', true)
  const form = $('#lab-form')
  if (lab) form.elements.project.readOnly = true
  if (!lab) bindProjectCreation(form, canCreateInTeam, { separateName: true })
  $('#use-example-allure').onclick = () => { form.elements.allureUrl.value = exampleAllure }
  bind(form, async () => {
    const values = lab ? data(form) : resolveProjectSelection(form, data(form), { separateName: true })
    if (lab) delete values.project
    const response = await api('/functional-labs' + (lab ? '/' + lab.id : ''),
      { method: lab ? 'PUT' : 'POST', data: values })
    activeLab = response.id
    closeDialog()
    await load('functional')
  }, $('#lab-error'))
}

function projectDialog(project) {
  openDialog('Renombrar proyecto', '<form class="dialog-body grid" id="project-form">'
    + control('name', project.name, undefined, { label: 'Nombre del proyecto', required: true, full: true })
    + '<div class="actions full"><button class="primary">Guardar</button></div>'
    + '<p class="full error" id="project-error" role="alert"></p></form>', true)
  const form = $('#project-form')
  bind(form, async () => {
    await api('/projects/' + project.id, { method: 'PUT', data: data(form) })
    closeDialog()
    await load()
  }, $('#project-error'))
}

function renderLab(lab) {
  const outcomeCounts = lab.cases.reduce((counts, item) => {
    if (item.outcome === 'Aprobado') counts.approved++
    else if (item.outcome === 'Fallido') counts.failed++
    else if (item.outcome === 'Bloqueado') counts.blocked++
    else counts.pending++
    return counts
  }, { approved: 0, failed: 0, blocked: 0, pending: 0 })
  const totalCount = lab.cases.length
  const executedCount = lab.cases.filter(item => Number(item.evidenceCount) > 0).length
  const percentage = count => totalCount ? Math.round(count * 100 / totalCount) : 0
  const summaryStats = [
    ['all', 'Casos totales', totalCount],
    ['executed', 'Casos ejecutados', executedCount, percentage(executedCount)],
    ['Aprobado', 'Pasados', outcomeCounts.approved, percentage(outcomeCounts.approved)],
    ['Fallido', 'Fallidos', outcomeCounts.failed, percentage(outcomeCounts.failed)],
    ['Bloqueado', 'Bloqueados', outcomeCounts.blocked, percentage(outcomeCounts.blocked)],
    ['Pendiente', 'Pendientes', outcomeCounts.pending, percentage(outcomeCounts.pending)]
  ]
  const visibleCases = lab.cases.map((item, index) => ({ item, index }))
    .filter(({ item }) => matrixCaseFilter === 'all' || (matrixCaseFilter === 'executed'
      ? Number(item.evidenceCount) > 0 : item.outcome === matrixCaseFilter))
  const rows = visibleCases.map(({ item, index }) => {
    const pendingJiraEvidenceCount = Number(item.jiraPendingEvidenceCount || 0)
    const jiraNeedsCompletion = item.outcome === 'Aprobado' && item.jiraSyncStatus === 'sent'
      && item.jiraStatus !== 'Realizado'
    const jiraDisabled = item.jiraSyncStatus === 'sending'
      || (item.jiraSyncStatus === 'sent' && pendingJiraEvidenceCount === 0 && !jiraNeedsCompletion) || !lab.jiraProjectUrl
    const jiraLabel = item.jiraSyncStatus === 'sending' ? 'Enviando…'
      : item.jiraSyncStatus === 'failed' ? 'Reintentar envío'
        : item.jiraSyncStatus === 'sent' ? pendingJiraEvidenceCount ? 'Actualizar Jira'
          : jiraNeedsCompletion ? 'Marcar Realizado en Jira'
            : item.jiraStatus === 'Realizado' ? 'Realizado en Jira' : 'Enviado a Jira'
          : 'Enviar a Jira'
    const jiraTaskLink = item.jiraIssueUrl
      ? '<small class="jira-ticket-link">' + externalAnchor(item.jiraIssueUrl, 'Abrir tarea Jira')
        + (item.jiraIssueKey ? '<span class="jira-issue-key">' + escape(item.jiraIssueKey) + '</span>' : '') + '</small>' : ''
    return '<tr><td data-label="Caso">' + escape(item.caseId)
    + '<small>' + escape(item.variant) + '</small></td><td data-label="Nombre"><button class="link" data-case-view="' + index + '">'
    + escape(item.name) + '</button>' + jiraTaskLink
    + (item.jiraTicketUrl && item.jiraTicketUrl !== item.jiraIssueUrl
      ? '<small>' + jiraTicketAnchor(item.jiraTicketUrl) + '</small>' : '')
    + (canEdit() ? '<div><button type="button" class="case-copy-button" data-case-copy="' + index + '">Copiar caso</button></div>' : '')
    + '</td><td data-label="Estado">' + pill(item.outcome) + '</td><td data-label="Evidencias">' + (item.evidenceCount
      ? '<button type="button" class="evidence-view-button" data-case-evidence="' + index
        + '"><span>Ver evidencias</span><span class="evidence-view-count">(' + item.evidenceCount + ')</span></button>' : '0')
    + '</td>' + (canEdit() ? '<td><div class="actions"><button data-case-upload="' + index + '">Subir evidencia</button>'
      + '<button data-case-edit="' + index + '">Editar</button>'
      + '<button data-case-jira="' + index + '"' + (jiraDisabled ? ' disabled' : '')
      + (!lab.jiraProjectUrl ? ' title="Configura la URL del proyecto o tablero Jira en el laboratorio para habilitar el envío."'
        : item.jiraSyncError ? ' title="' + escape(item.jiraSyncError) + '"'
          : pendingJiraEvidenceCount ? ' title="' + pendingJiraEvidenceCount + ' evidencia(s) nueva(s) para enviar a Jira."' : '') + '>'
      + jiraLabel
      + '</button><button class="danger" data-case-delete="' + index + '">Eliminar</button></div></td>' : '') + '</tr>'
  })
  main.innerHTML = heading(escape(lab.cycle), 'Proyecto ' + escape(lab.project),
    '<button id="back-labs" class="action-highlight">Volver a laboratorios</button>')
    + '<section class="panel"><h2>Resumen de ejecución de la matriz</h2><dl class="dashboard-stats matrix-summary">'
    + summaryStats
      .map(([filter, label, value, percent]) => '<div class="panel matrix-summary-card matrix-stat-' + filter
        + (matrixCaseFilter === filter ? ' selected' : '') + '"><dt>'
        + '<button type="button" class="matrix-stat-button" data-matrix-filter="' + filter + '" aria-pressed="'
        + (matrixCaseFilter === filter) + '"><span>' + label + '</span><strong>' + value
        + (percent === undefined ? '' : '<small class="matrix-stat-percent">' + percent + '%</small>')
        + '</strong></button></dt></div>').join('')
    + '</dl></section>'
    + '<section class="panel functional-matrix"><div class="heading"><h2>Matriz de prueba</h2><div class="actions">'
    + jiraProjectAnchor(lab.jiraProjectUrl) + allureAnchor(lab.allureUrl)
    + (canEdit() ? '<button id="edit-lab">Editar laboratorio</button><button id="rename-project">Renombrar proyecto</button><button id="delete-lab" class="danger">Eliminar laboratorio</button>'
      + '<button class="primary" id="new-case">Agregar caso</button>' : '')
    + '</div></div>' + (lab.allureUrl ? '<p class="helper">' + allureLegend + '</p>' : '')
    + (!lab.jiraProjectUrl ? '<p class="helper">Configura la URL del proyecto o tablero Jira en el laboratorio para habilitar el envío.</p>' : '')
    + table(['Caso', 'Nombre', 'Estado', 'Evidencias', ...(canEdit() ? ['Acciones'] : [])], rows,
      lab.cases.length ? 'No hay casos para este estado.' : 'Agrega el primer caso a la matriz.') + '</section>'
  $('#back-labs').onclick = () => { activeLab = ''; load() }
  for (const button of $$('[data-matrix-filter]')) button.onclick = () => {
    matrixCaseFilter = button.dataset.matrixFilter
    renderLab(lab)
  }
  for (const button of $$('[data-case-view]')) button.onclick = () => caseDialog(lab, lab.cases[button.dataset.caseView])
  for (const button of $$('[data-case-evidence]')) button.onclick = () =>
    openCaseEvidence(lab, lab.cases[button.dataset.caseEvidence])
  if (!canEdit()) return
  const path = '/functional-labs/' + lab.id
  $('#edit-lab').onclick = () => labDialog(lab)
  $('#rename-project').onclick = () => projectDialog({ id: lab.projectId, name: lab.project })
  $('#delete-lab').onclick = () => deleteLab(lab)
  $('#new-case').onclick = () => caseDialog(lab)
  for (const button of $$('[data-case-upload]')) button.onclick = () => attachMatrixEvidence(lab, lab.cases[button.dataset.caseUpload])
  for (const button of $$('[data-case-edit]')) button.onclick = () => caseDialog(lab, lab.cases[button.dataset.caseEdit])
  for (const button of $$('[data-case-copy]')) {
    button.onclick = () => {
      const source = lab.cases[button.dataset.caseCopy]
      caseDialog(lab, { ...source, id: undefined, variant: '', evidenceCount: 0,
        jiraTicketUrl: '', jiraIssueUrl: '', jiraIssueKey: '', jiraSyncStatus: undefined, jiraSyncError: undefined })
    }
  }
  for (const button of $$('[data-case-jira]')) button.onclick = async () => {
    const item = lab.cases[button.dataset.caseJira]
    button.disabled = true
    button.textContent = 'Enviando…'
    try {
      const result = await api(path + '/cases/' + item.id + '/jira', { method: 'POST', data: {} })
      const count = Number(result.evidenceCount || 0)
      const updated = result.action === 'updated'
      toast(result.jiraStatus === 'Realizado' ? (user?.language === 'en'
        ? 'Jira task ' + result.issueKey + ' is now Done.'
        : user?.language === 'ja' ? 'Jiraタスク ' + result.issueKey + ' を完了にしました。'
          : 'La tarea Jira ' + result.issueKey + ' quedó en estado Realizado.')
        : result.issueKey ? (user?.language === 'en'
        ? updated ? 'Jira task ' + result.issueKey + ' updated with ' + count + ' new evidence item' + (count === 1 ? '.' : 's.')
          : 'Jira task ' + result.issueKey + ' was created and linked to this case.'
        : user?.language === 'ja' ? updated ? 'Jiraタスク ' + result.issueKey + ' に新しい証拠を ' + count + ' 件追加しました。'
          : 'Jiraタスク ' + result.issueKey + ' を作成し、このケースに関連付けました。'
          : updated ? 'La tarea Jira ' + result.issueKey + ' se actualizó con ' + count + ' evidencia(s) nueva(s).'
            : 'Jira creó la tarea ' + result.issueKey + ' y quedó vinculada al caso.')
        : user?.language === 'ja' ? 'タスクをJiraに送信しました。' : 'Tarea enviada a Jira.')
    } catch (error) { toast(error.message, true) }
    await load('functional', { preserveScroll: true })
  }
  for (const button of $$('[data-case-delete]')) button.onclick = () => {
    const item = lab.cases[button.dataset.caseDelete]
    confirmDelete(path + '/cases/' + item.id, 'Eliminar caso', {
      message: 'Se eliminará el caso de la matriz. Las evidencias registradas seguirán disponibles.'
    })
  }
}

function attachMatrixEvidence(lab, item) {
  editor(undefined, { project: lab.project, cycle: lab.cycle, caseId: item.caseId, variant: item.variant,
    name: item.name, matrixCaseId: item.id })
}

async function chooseMatrixCase() {
  const revision = loadRevision
  const labs = await api('/functional-labs')
  if (revision !== loadRevision) return
  if (!labs.length) {
    toast('Crea un laboratorio y agrega un caso en Pruebas funcionales.')
    return load('functional')
  }
  const projects = Object.fromEntries(labs.map(lab => [lab.projectId, lab.project]))
  openDialog('Elegir caso de la matriz', '<div class="dialog-body stack">'
    + control('projectId', '', { '': 'Selecciona un proyecto', ...projects }, { label: 'Proyecto' })
    + control('lab', '', { '': 'Selecciona un laboratorio' }, { label: 'Laboratorio' })
    + '<div id="matrix-choices" class="stack"></div></div>', true)
  const project = $('[name=projectId]', dialog)
  const select = $('[name=lab]', dialog)
  const target = $('#matrix-choices')
  let selection = 0
  select.disabled = true
  project.onchange = () => {
    selection++
    select.replaceChildren(new Option('Selecciona un laboratorio', ''),
      ...labs.filter(lab => lab.projectId === project.value).map(lab => new Option(lab.cycle, lab.id)))
    select.disabled = !project.value
    target.replaceChildren()
  }
  select.onchange = async () => {
    const id = select.value
    const request = ++selection
    target.replaceChildren()
    if (!id) return
    target.textContent = 'Cargando casos…'
    let lab
    try { lab = await api('/functional-labs/' + id) } catch (error) {
      if (select.isConnected && request === selection) target.textContent = error.message
      return
    }
    if (!select.isConnected || request !== selection) return
    target.innerHTML = (lab.cases.length ? lab.cases.map((item, index) => '<button data-pick-case="' + index + '">'
      + escape([item.caseId, item.variant, item.name].filter(Boolean).join(' · ')) + '</button>').join('')
      : '<p>El laboratorio aún no tiene casos.</p>') + '<button id="matrix-create-case">Crear caso en este laboratorio</button>'
    for (const button of $$('[data-pick-case]', target)) button.onclick = () => attachMatrixEvidence(lab, lab.cases[button.dataset.pickCase])
    $('#matrix-create-case', target).onclick = () => caseDialog(lab, undefined, item => attachMatrixEvidence(lab, item))
  }
}

function caseEvidenceAction(item) {
  return Number(item?.evidenceCount) > 0
    ? '<button type="button" class="evidence-view-button" id="case-view-evidence"><span>Ver evidencias</span>'
      + '<span class="evidence-view-count">(' + item.evidenceCount + ')</span></button>' : ''
}

function openCaseEvidence(lab, item) {
  closeDialog()
  return showExecution({ ...lab, ...item, matrixCaseId: item.id }, { lab, item })
}

function bindCaseEvidence(lab, item) {
  const button = $('#case-view-evidence')
  if (button) button.onclick = () => openCaseEvidence(lab, item)
}

function caseDialog(lab, item, onCreate) {
  if (!canEdit()) {
    openDialog(item.name, '<div class="dialog-body grid">'
      + '<p><strong>Función de negocio</strong><br>' + escape(item.businessFunction || '—') + '</p>'
      + '<p><strong>Template de correo</strong><br>' + escape(item.emailTemplate || '—') + '</p>'
      + '<p><strong>Canal</strong><br>' + escape(item.channel || '—') + '</p>'
      + '<div class="full"><h3>Pasos</h3><p class="case-text">' + escape(item.steps || '—') + '</p></div>'
      + '<div class="full"><h3>Resultado esperado</h3><p class="case-text">' + escape(item.expected || '—') + '</p></div>'
      + jiraTicketField(item.jiraTicketUrl)
      + (Number(item.evidenceCount) > 0 ? '<div class="actions full">' + caseEvidenceAction(item) + '</div>' : '') + '</div>', true)
    bindCaseEvidence(lab, item)
    return
  }
  const editing = Boolean(item?.id)
  const copying = Boolean(item && !editing)
  openDialog(editing ? 'Editar caso' : copying ? 'Copiar caso' : 'Agregar caso', '<form class="dialog-body grid" id="case-form">'
    + control('caseId', item?.caseId, undefined, { required: true }) + control('variant', item?.variant)
    + control('name', item?.name, undefined, { label: 'Nombre del caso', required: true, full: true })
    + control('businessFunction', item?.businessFunction, undefined, { label: 'Función de negocio' })
    + control('emailTemplate', item?.emailTemplate, undefined, { label: 'Template de correo' })
    + control('channel', item?.channel, undefined, { label: 'Canal' })
    + jiraTicketField(item?.jiraTicketUrl)
    + control('steps', item?.steps, undefined, { label: 'Pasos', type: 'textarea', full: true })
    + control('expected', item?.expected, undefined, { label: 'Resultado esperado', type: 'textarea', full: true })
    + '<div class="actions full">' + caseEvidenceAction(editing ? item : undefined)
    + '<button class="primary">' + (copying ? 'Crear copia' : 'Guardar caso') + '</button></div>'
    + '<p class="full error" id="case-error" role="alert"></p></form>', true)
  const form = $('#case-form')
  bindCaseEvidence(lab, item)
  if (editing && item?.evidenceCount) {
    form.elements.caseId.readOnly = true
  }
  bind(form, async () => {
    const values = data(form)
    delete values.jiraTicketUrl
    const saved = await api('/functional-labs/' + lab.id + '/cases' + (editing ? '/' + item.id : ''),
      { method: editing ? 'PUT' : 'POST', data: values })
    closeDialog()
    if (onCreate) return onCreate({ ...values, id: saved.id })
    await load('functional')
  }, $('#case-error'))
}

function renderEvidence({ items, total }) {
  const matrixContext = evidenceMatrixContext
  const captureHint = matrixContext
    ? [matrixContext.lab.project, matrixContext.lab.cycle, matrixContext.item.caseId, matrixContext.item.variant].filter(Boolean).join(' / ')
    : 'Elige un proyecto, un laboratorio y un caso para registrar la evidencia.'
  const advanced = ['project', 'cycle', 'caseId', 'variant', 'execution'].map(name =>
    control(name, filters[name], undefined, { placeholder: name === 'caseId' ? 'TC-002' : '' })).join('')
    + ['name', 'folio', 'store', 'total', 'payment', 'terminal'].map(name => control(name, filters[name])).join('')
    + '<label class="template-active"><input type="checkbox" name="noVariant" value="1"'
    + (filters.noVariant === '1' ? ' checked' : '') + '>Sin variante</label>'
    + control('type', filters.type || '', options(types))
    + control('result', filters.result || '', options(results))
    + control('status', filters.status || '', options(['Pendiente', 'Confirmada']), { label: 'Revisión' })
    + control('from', filters.from, undefined, { label: 'Fecha desde', type: 'date' })
    + control('to', filters.to, undefined, { label: 'Fecha hasta', type: 'date' })
  const rows = items.map(item => '<tr><td class="item-select">' + (canEdit() ? '<input type="checkbox" data-select="' + item.id + '" aria-label="Seleccionar ' + escape(item.name) + '"' + (selected.has(item.id) ? ' checked' : '') + '>' : '')
    + '</td><td class="item-name"><button class="link" data-open="' + item.id + '">' + escape(item.name) + '</button><small>' + escape(item.type) + '</small></td>'
    + '<td data-label="Folio">' + escape(item.folio || '—') + '</td><td data-label="Caso"><strong>' + escape(item.caseId) + '</strong><small>' + escape([item.variant, item.project].filter(Boolean).join(' · ')) + '</small></td>'
    + '<td data-label="Fecha">' + escape(item.date || '—') + '</td><td data-label="Archivo">' + (item.attachment
      ? '<a data-evidence-download href="/api/evidences/' + encodeURIComponent(item.id) + '/attachment">Descargar</a>' : '—')
    + '</td><td data-label="Resultado">' + pill(item.result) + '</td><td data-label="Revisión">' + pill(item.status) + '</td></tr>')
  const advancedOpen = Object.entries(filters).some(([key, value]) => key !== 'q' && value)
  main.innerHTML = heading('Evidencias', 'Últimas evidencias de pruebas.',
    matrixContext ? '<button id="back-to-lab">Volver al laboratorio</button>' : '')
    + (canEdit() ? '<section class="hero"><span class="hero-mark">' + icon('camera') + '</span><div><h2>Registrar evidencia</h2><p>'
      + escape(captureHint) + '</p></div><div class="actions"><button id="matrix-evidence" class="primary">'
      + icon('plus') + 'Nueva evidencia</button></div></section>' : '')
    + '<section class="panel"><form id="filters"><div class="toolbar evidence-search-toolbar"><label class="grow">Buscar evidencia<input name="q" value="' + escape(filters.q) + '" placeholder="Caso, variante, nombre, folio, proyecto, tienda, total..."></label><button type="submit">Buscar</button>' + clearFiltersButton('clear-filters', Object.values(filters).some(Boolean)) + '</div>'
    + '<details' + (advancedOpen ? ' open' : '') + '><summary>' + 'Filtros avanzados</summary><div class="grid filters">' + advanced + '</div></details></form></section>'
    + '<section class="panel evidence-panel"><div class="heading"><div><h2>Bandeja de evidencias</h2><p>' + total + ' ' + (total === 1 ? 'evidencia' : 'evidencias') + '</p></div>'
    + (canEdit() ? '<button id="export" type="button">' + icon('export') + '<span>Exportar</span></button>' : '') + '</div>'
    + '<p id="evidence-alert" class="error-text" role="status" hidden></p><div id="evidence-content">'
    + table([canEdit() && items.length ? '<input type="checkbox" id="select-all" aria-label="Seleccionar esta página">' : '', 'Evidencia', 'Folio', 'Caso de prueba', 'Fecha', 'Archivo', 'Resultado', 'Revisión'], rows, 'No se encontraron evidencias.')
    + (total > 24 ? '<div class="pagination"><button id="prev"' + (page === 1 ? ' disabled' : '') + '>Anterior</button><span>Página ' + page + ' de ' + Math.ceil(total / 24) + '</span><button id="next"' + (page * 24 >= total ? ' disabled' : '') + '>Siguiente</button></div>' : '') + '</div></section>'
  if ($('#back-to-lab')) $('#back-to-lab').onclick = () => {
    activeLab = matrixContext.lab.id
    return load('functional')
  }
  const form = $('#filters')
  bind(form, () => {
    const values = data(form)
    if (['project', 'cycle', 'caseId', 'variant', 'execution', 'noVariant'].every(key =>
      (values[key] || '') === (filters[key] || ''))) {
      if (filters.executionId) values.executionId = filters.executionId
      if (filters.matrixCaseId) values.matrixCaseId = filters.matrixCaseId
    }
    filters = values
    selected.clear()
    page = 1
    return load()
  })
  $('#clear-filters').onclick = () => { filters = {}; selected.clear(); page = 1; load() }
  if ($('#prev')) $('#prev').onclick = () => { page--; load() }
  if ($('#next')) $('#next').onclick = () => { page++; load() }
  for (const button of $$('[data-open]')) button.onclick = act(() => openEvidence(button.dataset.open))
  if (!canEdit()) return
  $('#matrix-evidence').onclick = matrixContext
    ? () => attachMatrixEvidence(matrixContext.lab, matrixContext.item) : act(chooseMatrixCase)
  $('#export').onclick = () => exportDialog()
  const boxes = $$('[data-select]')
  function countSelection() {
    const count = selected.size
    $('#export span').textContent = count ? 'Exportar (' + count + ')' : 'Exportar'
    const all = $('#select-all')
    if (all) {
      all.checked = boxes.every(box => box.checked)
      all.indeterminate = !all.checked && boxes.some(box => box.checked)
    }
  }
  for (const box of boxes) box.onchange = () => {
    if (box.checked) selected.add(box.dataset.select)
    else selected.delete(box.dataset.select)
    countSelection()
  }
  if ($('#select-all')) $('#select-all').onchange = event => {
    for (const box of boxes) {
      box.checked = event.currentTarget.checked
      if (box.checked) selected.add(box.dataset.select)
      else selected.delete(box.dataset.select)
    }
    countSelection()
  }
  countSelection()
}

function reportDialog(title, scopeControls, resolveScope, afterCreate, summary = false) {
  openDialog(title, '<form class="stack" id="export-form">'
    + control('name', summary ? 'Resumen de ejecución' : 'Reporte QA', undefined, { label: 'Nombre del reporte', required: true })
    + scopeControls
    + control('format', 'xlsx', { docx: 'Word (.docx)', xlsx: 'Excel (.xlsx)' }, { label: 'Formato' })
    + (summary ? '' : control('group', 'caseId', { caseId: groups.caseId, type: groups.type, date: groups.date }, { label: 'Agrupar por' })
      + '<div id="privacy">'
      + control('privacy', 'masked', { masked: 'Incluir solo imágenes con zonas ocultas', adjusted: 'Incluir imágenes revisadas', omit: 'Omitir todas las imágenes' }, { label: 'Privacidad de las imágenes' })
      + '<p class="helper">Las zonas marcadas siempre se cubren. Usa imágenes revisadas para incluir también las que no requieren zonas ocultas.</p></div>')
    + '<button class="primary" type="submit">' + icon('export') + 'Generar reporte</button><p id="export-error" class="error-text" role="alert"></p></form>', true)
  const form = $('#export-form')
  if ($('#privacy')) form.elements.format.onchange = () => { $('#privacy').hidden = form.elements.format.value === 'xlsx' }
  bind(form, async () => {
    const values = data(form)
    const { name, format, group, privacy } = values
    const reportData = summary ? { name, format, summary: true, ...resolveScope(values) }
      : { name, format, group, privacy, ...resolveScope(values) }
    const { id } = await api('/reports', { method: 'POST', data: reportData })
    if (form.isConnected) {
      openDialog('Reporte listo', '<div class="stack"><p>El archivo está disponible en la bandeja de reportes.</p><a class="button primary" href="' + reportLink(id) + '">' + icon('export') + 'Descargar reporte</a></div>', true)
    }
    afterCreate?.()
    refreshNotifications()
  }, $('#export-error'))
  return form
}

function exportDialog() {
  const scopes = selected.size
    ? { selected: 'Seleccionadas (' + selected.size + ')', filtered: 'Resultados filtrados' }
    : { filtered: 'Resultados filtrados' }
  reportDialog('Generar reporte', control('scope', selected.size ? 'selected' : 'filtered', scopes, { label: 'Evidencias' }),
    values => values.scope === 'selected' ? { ids: [...selected] } : { filters })
}

async function projectReportDialog() {
  const revision = loadRevision
  const labs = await api('/functional-labs')
  if (revision !== loadRevision) return
  if (!labs.length) {
    toast('Crea un laboratorio en Funcionales para generar un reporte por proyecto.')
    return
  }
  const projects = [...new Set(labs.map(lab => lab.project))]
  const form = reportDialog('Reporte por proyecto o laboratorio',
    control('project', '', options(projects, 'Selecciona un proyecto'), { required: true })
    + control('lab', '', { '': 'Todo el proyecto' }, { label: 'Laboratorio' }),
    ({ project, lab }) => {
      const selectedLab = labs.find(item => item.id === lab && item.project === project)
      if (!projects.includes(project) || (lab && !selectedLab)) throw new Error('Selecciona un proyecto y laboratorio válidos.')
      return { filters: selectedLab ? { projectId: selectedLab.projectId, labId: selectedLab.id }
        : { projectId: labs.find(item => item.project === project).projectId } }
    },
    () => { if (current === 'reports') load() }, true)
  const projectSelect = form.elements.project
  const labSelect = form.elements.lab
  function updateLabs() {
    labSelect.replaceChildren(new Option('Todo el proyecto', ''),
      ...labs.filter(lab => lab.project === projectSelect.value).map(lab => new Option(lab.cycle, lab.id)))
    labSelect.disabled = !projectSelect.value
  }
  projectSelect.onchange = updateLabs
  updateLabs()
}

function renderReports({ items, total, page, pageSize }) {
  const rows = items.map(item => '<tr><td><strong>' + escape(item.name) + '</strong><small>' + stamp(item.created) + '</small></td><td>'
    + escape(item.format.toUpperCase()) + '</td><td>' + escape(groups[item.group_by]) + '</td><td>' + item.items + '</td><td><div class="actions">'
    + '<a class="button" href="' + reportLink(item.id) + '">Descargar</a>'
    + (canEdit() ? '<button data-rename-report="' + item.id + '">Renombrar</button>' : '')
    + (admin() ? '<button class="danger" data-remove-report="' + item.id + '">Eliminar</button>' : '') + '</div></td></tr>')
  main.innerHTML = heading('Reportes', 'Encuentra y descarga los archivos generados para tus pruebas.',
    canEdit() ? '<button class="primary" id="project-report">' + icon('plus') + 'Reporte por proyecto o laboratorio</button>' : '')
    + '<section class="panel"><form id="report-filters" class="stack"><div class="grid filters report-filter-grid">'
    + control('q', reportFilters.q, undefined, { label: 'Nombre' })
    + control('format', reportFilters.format || '', { '': 'Todos', docx: 'Word', xlsx: 'Excel' }, { label: 'Formato' })
    + control('from', reportFilters.from, undefined, { label: 'Creado desde', type: 'date' })
    + control('to', reportFilters.to, undefined, { label: 'Creado hasta', type: 'date' })
    + '<div class="actions report-filter-actions"><button type="submit">Buscar</button>'
    + clearFiltersButton('clear-reports', Object.values(reportFilters).some(Boolean)) + '</div></div></form></section>'
    + '<section class="panel">' + table(['Reporte', 'Formato', 'Agrupación', 'Evidencias', 'Acciones'], rows, 'No se encontraron reportes.')
    + pageControls('reports', page, total, pageSize) + '</section>'
  bindPageControls('reports', 'reports', 'reports')
  const form = $('#report-filters')
  if (canEdit()) $('#project-report').onclick = act(projectReportDialog)
  bind(form, () => { reportFilters = data(form); listPages.reports = 1; return load() })
  $('#clear-reports').onclick = () => { reportFilters = {}; listPages.reports = 1; load() }
  for (const button of $$('[data-rename-report]')) button.onclick = () => renameReport(items.find(item => item.id === button.dataset.renameReport))
  for (const button of $$('[data-remove-report]')) button.onclick = () => confirmDelete('/reports/' + button.dataset.removeReport, 'Eliminar reporte')
}

function renameReport(item) {
  openDialog('Renombrar reporte', '<form class="stack" id="rename-report">'
    + control('name', item.name, undefined, { label: 'Nombre', required: true })
    + '<button class="primary" type="submit">Guardar nombre</button><p class="error-text" id="rename-error" role="alert"></p></form>', true)
  const form = $('#rename-report')
  bind(form, async () => {
    await api('/reports/' + item.id, { method: 'PATCH', data: data(form) })
    closeDialog()
    load()
    refreshNotifications()
    toast('Nombre del reporte actualizado.')
  }, $('#rename-error'))
}

function confirmDelete(path, title, { message = 'Esta acción es permanente.', onDeleted, confirmationText } = {}) {
  const expectedText = confirmationText && (user?.language === 'en' ? 'DELETE' : user?.language === 'ja' ? '削除' : confirmationText)
  const confirmationLabel = user?.language === 'en' ? 'Type DELETE to confirm'
    : user?.language === 'ja' ? '確認するには「削除」と入力してください' : 'Escribe ELIMINAR para confirmar'
  openDialog(title, '<div class="stack"><p>' + escape(message) + '</p>'
    + (expectedText ? '<label>' + escape(confirmationLabel) + '<input id="delete-confirmation" autocomplete="off" spellcheck="false"></label>' : '')
    + '<div class="actions"><button id="cancel-delete">Cancelar</button><button class="danger" id="confirm-delete"'
    + (expectedText ? ' disabled' : '') + '>Eliminar</button></div></div>', true)
  $('#cancel-delete').onclick = closeDialog
  if (expectedText) $('#delete-confirmation').oninput = event => {
    const normalized = user?.language === 'en' ? event.target.value.trim().toUpperCase()
      : user?.language === 'ja' ? event.target.value.trim() : event.target.value.trim().toLocaleUpperCase('es-CL')
    $('#confirm-delete').disabled = normalized !== expectedText
  }
  $('#confirm-delete').onclick = act(async () => {
    await api(path, { method: 'DELETE' })
    onDeleted?.()
    selected.delete(path.split('/').at(-1))
    closeDialog()
    page = 1
    load()
    refreshNotifications()
    toast('Elemento eliminado.')
  })
}

function renderAudit({ items, total, page, pageSize, metrics = { totalBytes: 0, tables: [] } }) {
  runtimeLoggingOn = Boolean(metrics.liveLogsEnabled)
  const actionNames = {
    'evidence.create.image': 'Evidencia creada · imagen',
    'evidence.create.file': 'Evidencia creada · archivo',
    'evidence.create.image_file': 'Evidencia creada · imagen y archivo',
    'evidence.attachment.upload': 'Archivo adjunto cargado'
  }
  const sourceNames = { web: 'Web', ios: 'App iOS', api: 'API', unknown: 'Histórico' }
  const rows = items.map(item => '<tr><td class="cell-nowrap">' + stamp(item.created) + '</td><td>' + escape(item.email || '—') + '</td><td>'
    + escape(sourceNames[item.source] || item.source || 'Histórico') + '</td><td>'
    + escape(actionNames[item.action] || item.action) + '</td><td>' + escape(item.entity || '—') + '</td></tr>')
  const tables = metrics.tables || []
  const bySize = [...tables].sort((a, b) => b.totalBytes - a.totalBytes)
  const byRows = [...tables].sort((a, b) => b.rowCount - a.rowCount)
  const tableNames = { qa_evidence: 'Evidencias e imágenes', qa_evidence_attachments: 'Archivos adjuntos' }
  const tableRows = bySize.map(item => '<tr><td>' + escape(tableNames[item.name] || item.name) + '</td><td>'
    + Number(item.rowCount || 0).toLocaleString(locale()) + '</td><td>' + byteSize(item.dataBytes) + '</td><td>'
    + byteSize(item.indexBytes) + '</td><td><strong>' + byteSize(item.totalBytes) + '</strong></td></tr>')
  const largest = bySize[0]
  const mostRows = byRows[0]
  main.innerHTML = heading('Auditoría', 'Revisa la actividad de los usuarios y los cambios en el espacio QA.')
    + '<section class="panel"><div class="section-heading"><h2>Uso de la base de datos</h2><span class="helper">Actualizado al abrir auditoría · estimación de almacenamiento</span></div>'
    + '<dl class="dashboard-stats"><div class="panel"><dt>Tamaño total</dt><dd>' + byteSize(metrics.totalBytes) + '</dd></div>'
    + '<div class="panel"><dt>Tabla con mayor tamaño</dt><dd>' + escape(largest ? tableNames[largest.name] || largest.name : '—') + '</dd></div>'
    + '<div class="panel"><dt>Más registros estimados</dt><dd>' + escape(mostRows ? tableNames[mostRows.name] || mostRows.name : '—') + '</dd></div></dl>'
    + '<p class="helper">El recuento de filas y el espacio por tabla son estimaciones del motor InnoDB; se actualizan como máximo cada minuto. El tamaño incluye datos e índices. Las imágenes se guardan en Evidencias e imágenes y los PDF/Word en Archivos adjuntos.</p>'
    + table(['Tabla', 'Filas aprox.', 'Datos', 'Índices', 'Total'], tableRows, 'No hay tablas para mostrar.') + '</section>'
    + '<section id="runtime-log-panel" class="panel"><div class="section-heading"><div><h2>Log en tiempo real</h2><span id="runtime-log-status" class="pill ' + (metrics.liveLogsEnabled ? 'ok' : '') + '">'
    + (metrics.liveLogsEnabled ? 'Activo' : 'Apagado') + '</span></div><button type="button" id="toggle-runtime-log" class="'
    + (metrics.liveLogsEnabled ? 'danger' : '') + '" aria-pressed="' + Boolean(metrics.liveLogsEnabled) + '">'
    + (metrics.liveLogsEnabled ? 'Apagar' : 'Ver log') + '</button></div><p class="helper">Solo registra solicitudes y mensajes del proceso de la aplicación mientras LOG está activo. No almacena datos en la base de datos; conserva hasta 500 líneas en memoria. No incluye logs de MySQL ni del proxy web.</p>'
    + '<pre id="runtime-log-output" class="runtime-log-output" aria-live="polite">' + (metrics.liveLogsEnabled ? 'Conectando al flujo…' : 'Activa LOG para comenzar a registrar.') + '</pre></section>'
    + '<section class="panel">' + table(['Fecha', 'Usuario', 'Origen', 'Acción', 'Identificador'], rows, 'Aún no hay actividad.')
    + pageControls('audit', page, total, pageSize) + '</section>'
  bindPageControls('audit', 'audit', 'audit')
  $('#toggle-runtime-log').onclick = async () => {
    const enable = $('#toggle-runtime-log').getAttribute('aria-pressed') !== 'true'
    try {
      await api('/audit/logging', { method: 'POST', data: { enabled: enable } })
      runtimeLoggingOn = enable
      if (enable) connectRuntimeLogStream()
      else stopRuntimeLogStream()
      $('#toggle-runtime-log').setAttribute('aria-pressed', String(enable))
      $('#toggle-runtime-log').textContent = enable ? 'Apagar' : 'Ver log'
      $('#toggle-runtime-log').classList.toggle('danger', enable)
      $('#runtime-log-status').textContent = enable ? 'Activo' : 'Apagado'
      $('#runtime-log-status').classList.toggle('ok', enable)
      if (!enable) $('#runtime-log-output').textContent = 'Registro detenido.'
    } catch (error) { toast(error.message, true) }
  }
  if (metrics.liveLogsEnabled) connectRuntimeLogStream()
}

function connectRuntimeLogStream() {
  if (runtimeLogStream) return
  const output = $('#runtime-log-output')
  if (!output) return
  output.textContent = ''
  runtimeLogStream = new EventSource('/api/audit/logs')
  runtimeLogStream.onmessage = event => {
    const line = JSON.parse(event.data)
    const target = $('#runtime-log-output')
    if (!target) return
    target.textContent += '[' + new Date(line.time).toLocaleTimeString(locale()) + '] [' + line.level.toUpperCase() + '] ' + line.message + '\n'
    const lines = target.textContent.split('\n')
    if (lines.length > 501) target.textContent = lines.slice(-501).join('\n')
    target.scrollTop = target.scrollHeight
  }
  runtimeLogStream.addEventListener('stopped', () => stopRuntimeLogStream())
  runtimeLogStream.onerror = () => {
    const status = $('#runtime-log-status')
    if (status) status.textContent = 'Reconectando…'
  }
}

function stopRuntimeLogStream() {
  runtimeLogStream?.close()
  runtimeLogStream = undefined
}

async function stopRuntimeLogging() {
  stopRuntimeLogStream()
  if (!runtimeLoggingOn || !user || !admin()) return
  runtimeLoggingOn = false
  try { await api('/audit/logging', { method: 'POST', data: { enabled: false } }) } catch {}
}

function renderUsers({ items, total, page, pageSize, teams }) {
  const rows = items.map(item => '<tr data-user-row="' + item.id + '"><td>' + escape(item.email) + '</td><td>' + escape(roles[item.role]) + '</td><td>'
    + pill(item.enabled ? 'Activa' : 'Deshabilitada') + '</td><td data-user-online>' + pill(item.online ? 'En línea' : 'Desconectado') + '</td><td>'
    + escape(item.teamIds.map(id => teams.find(team => team.id === id)?.name).filter(Boolean).join(', ') || 'Sin equipo') + '</td><td>'
    + (item.id === user.id ? 'Tu cuenta' : '<button data-account="' + item.id + '">Administrar</button>') + '</td></tr>')
  main.innerHTML = heading('Usuarios', 'Gestiona los accesos y permisos del espacio QA.', '<button class="primary" id="add-user">' + icon('plus') + 'Nuevo usuario</button>')
    + '<section class="panel">' + table(['Correo', 'Rol', 'Cuenta', 'Estado de conexión', 'Teams', 'Acciones'], rows, 'No hay usuarios.')
    + pageControls('users', page, total, pageSize) + '</section>'
    + '<section class="panel stack"><div><h2>Teams</h2><p>Crea equipos y administra a sus integrantes desde cada usuario.</p></div>'
    + '<form id="team-create-form" class="toolbar"><label class="grow">Nombre del team<input name="name" required maxlength="120"></label>'
    + '<button type="submit" class="primary">Crear team</button></form><div id="team-create-error" class="error-text" role="alert"></div>'
    + '<div id="teams-list">' + teams.map(team => '<div class="team-row" data-team-row="' + team.id + '"><strong>' + escape(team.name) + '</strong>'
      + '<div class="team-members">' + (team.users.length
        ? team.users.map(member => '<span class="team-member">' + escape(member.email) + '</span>').join('')
        : '<span class="helper">Sin usuarios asignados</span>') + '</div></div>').join('') + '</div>'
    + '</section>'
  bindPageControls('users', 'users', 'users')
  $('#add-user').onclick = () => accountDialog()
  const teamCreateForm = $('#team-create-form')
  bind(teamCreateForm, async () => { await api('/teams', { method: 'POST', data: data(teamCreateForm) }); await load('users', { preserveScroll: true }) }, $('#team-create-error'))
  for (const button of $$('[data-account]')) button.onclick = () => accountDialog(items.find(item => item.id === button.dataset.account), teams)
}

async function refreshUserPresence() {
  if (!admin() || current !== 'users') return
  const { onlineIds } = await api('/users/presence')
  if (!admin() || current !== 'users') return
  const online = new Set(onlineIds)
  for (const row of $$('[data-user-row]')) {
    const cell = $('[data-user-online]', row)
    cell.innerHTML = pill(online.has(row.dataset.userRow) ? 'En línea' : 'Desconectado')
  }
}

function renderAccount(account) {
  user = { ...user, ...account }
  $('#user-role').textContent = roles[user.role]
  const passwordForm = '<form id="password-form" class="panel stack"><h2>Cambiar contraseña</h2>'
    + '<label>Contraseña actual<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="200"></label>'
    + '<label>Nueva contraseña<input name="newPassword" type="password" autocomplete="new-password" required minlength="12" maxlength="200"></label>'
    + '<label>Confirmar nueva contraseña<input name="confirmation" type="password" autocomplete="new-password" required minlength="12" maxlength="200"></label>'
    + '<div class="actions"><button type="submit" class="primary">Actualizar contraseña</button></div><p class="error-text" id="password-error" role="alert"></p></form>'
  main.innerHTML = heading('Mi cuenta', 'Perfil y preferencias de la aplicación.')
    + '<section class="panel"><h2>Perfil</h2><p><strong>Correo:</strong> ' + escape(account.email)
    + '</p><p><strong>Rol:</strong> ' + escape(roles[account.role]) + '</p></section>'
    + '<form id="preferences-form" class="panel stack"><h2>Preferencias</h2>'
    + control('language', account.language || 'es', { es: 'Español', en: 'English', ja: '日本語' }, { label: 'Idioma de la aplicación' })
    + '<div class="actions"><button type="submit" class="primary">Guardar preferencias</button></div>'
    + '<p class="error-text" id="preferences-error" role="alert"></p></form>' + passwordForm
  bind($('#preferences-form'), async formEvent => {
    const saved = await api('/me/preferences', { method: 'PUT', data: data(formEvent.currentTarget) })
    user = { ...user, ...saved }
    await load('account')
    toast('Preferencias guardadas.')
    applyLanguage(document.querySelector('#workspace'))
  }, $('#preferences-error'))
  bind($('#password-form'), async formEvent => {
    const values = data(formEvent.currentTarget)
    if (values.newPassword !== values.confirmation) throw new Error('Las contraseñas nuevas no coinciden.')
    delete values.confirmation
    await api('/me/password', { method: 'PUT', data: values })
    formEvent.currentTarget.reset()
    toast('Contraseña actualizada.')
  }, $('#password-error'))
}

function accountDialog(item, teams = []) {
  openDialog(item ? 'Administrar usuario' : 'Crear usuario', '<form id="account" class="stack">'
    + (item ? '<p>' + escape(item.email) + '</p>' : control('email', '', undefined, { label: 'Correo electrónico', type: 'email', required: true }))
    + control('role', item?.role || 'editor', roles, { label: 'Rol' })
    + (item ? control('enabled', String(Boolean(item.enabled)), { true: 'Activa', false: 'Deshabilitada' }, { label: 'Cuenta' }) : '')
    + (item ? '<fieldset class="account-teams"><legend>Teams asociados</legend><p class="helper">El usuario verá los proyectos de todos los teams seleccionados.</p>'
      + '<div class="team-checkboxes">' + teams.map(team => '<label><input type="checkbox" name="teamId" value="'
        + team.id + '"' + (item.teamIds.includes(team.id) ? ' checked' : '') + '>' + escape(team.name) + '</label>').join('')
      + '</div></fieldset>' : '')
    + control('password', '', undefined, { label: item ? 'Nueva contraseña (opcional)' : 'Contraseña', type: 'password', required: !item })
    + '<p class="helper">La contraseña debe tener al menos 12 caracteres.</p><button class="primary" type="submit">Guardar</button><p class="error-text" id="account-error" role="alert"></p></form>', true)
  const form = $('#account')
  bind(form, async () => {
    const values = data(form)
    const teamIds = item ? $$('[name=teamId]:checked', form).map(input => input.value) : undefined
    delete values.teamId
    if (item) {
      values.enabled = values.enabled === 'true'
      if (!values.password) delete values.password
    }
    await api(item ? '/users/' + item.id : '/users', { method: item ? 'PATCH' : 'POST', data: values })
    if (item) await api('/users/' + item.id + '/teams', { method: 'PUT', data: { teamIds } })
    closeDialog()
    toast('Usuario guardado.')
    if (!item) listPages.users = 1
    if (current === 'users') await load('users', { preserveScroll: true })
    else load()
  }, $('#account-error'))
}

async function refreshNotifications() {
  if (!user) return
  const account = user
  try {
    const { unread, onlineCount } = await api('/notifications')
    if (user !== account) return
    const badge = $('#notify-count')
    badge.hidden = !unread
    badge.textContent = unread > 99 ? '99+' : unread
    const presence = $('#online-count')
    presence.hidden = !admin() || onlineCount === undefined
    if (!presence.hidden) presence.textContent = 'Online: ' + onlineCount
    if (admin() && current === 'users' && !modal.open) await refreshUserPresence()
  } catch { /* La bandeja muestra errores al abrirse. */ }
}

$('#notify').onclick = act(async () => {
  const { items, unread } = await api('/notifications')
  const list = items.map(item => '<div><strong>' + escape(item.message) + '</strong><p class="helper">'
    + stamp(item.created) + (item.seen ? '' : ' · Sin leer') + '</p></div>').join('')
  openDialog('Notificaciones', '<div class="stack">' + (list || '<p>Aún no tienes notificaciones.</p>')
    + (unread ? '<button id="mark-read">Marcar como leídas</button>' : '') + '</div>', true)
  if ($('#mark-read')) $('#mark-read').onclick = act(async () => {
    await api('/notifications/read', { method: 'POST' })
    closeDialog()
    refreshNotifications()
  })
})
setInterval(refreshNotifications, 30000)

async function openEvidence(id) {
  closeDialog()
  pendingEditor?.abort()
  const request = new AbortController()
  pendingEditor = request
  try {
    const item = await api('/evidences/' + encodeURIComponent(id))
    if (!request.signal.aborted && user) editor(item)
  } catch (error) {
    if (!request.signal.aborted && user) toast(error.message, true)
  } finally {
    if (pendingEditor === request) pendingEditor = undefined
  }
}

const ocrFields = ['folio', 'date', 'time', 'total', 'store', 'terminal', 'payment', 'originalFolio']
const canvasJPEG = target => new Promise((resolve, reject) => target.toBlob(blob => {
  if (blob) resolve(blob)
  else reject(new Error('No se pudo preparar la imagen.'))
}, 'image/jpeg', .91))
const adaptiveOcrControl = '<label class="template-active"><input type="checkbox" data-ocr-adaptive checked> Mejorar contraste para OCR</label>'
const templateKinds = { manual: 'Tipo 1 · Manual', text: 'Tipo 2 · Desde texto', regex: 'Tipo 3 · Regex' }

function renderTemplates(templates) {
  const editable = admin()
  main.innerHTML = heading('Plantillas OCR', editable ? 'Define los campos de tus boletas y notas de crédito.'
    : 'Consulta las plantillas disponibles para el OCR de evidencias.',
    editable ? '<button class="primary" id="new-template">' + icon('plus') + 'Nueva plantilla</button>' : '')
    + '<section class="panel">' + table(['Nombre', 'Documento', 'Tipo de plantilla', 'Estado', ''], templates.map(item =>
      '<tr><td class="cell-nowrap">' + escape(item.name) + '</td><td>' + escape(item.type) + '</td><td>'
      + escape(templateKinds[item.editorType] ?? templateKinds.manual) + '</td><td>'
      + (item.active ? '<span class="pill ok">Activa</span>' : pill('Borrador')) + '</td><td><div class="actions">'
      + '<button data-template="' + escape(item.id) + '">' + (editable ? 'Editar' : 'Ver plantilla') + '</button>'
      + (editable ? '<button data-toggle-template="' + escape(item.id) + '" data-active="' + item.active + '">'
        + (item.active ? 'Desactivar' : 'Activar') + '</button>'
        + '<button class="danger" data-delete-template="' + escape(item.id) + '">Eliminar</button>' : '')
      + '</div></td></tr>'), editable ? 'Aún no hay plantillas.' : 'Aún no hay plantillas activas.') + '</section>'
  if (editable) $('#new-template').onclick = () => {
    openDialog('Nueva plantilla OCR', '<div class="dialog-body stack">'
      + '<button id="template-kind-manual">' + templateKinds.manual + '</button>'
      + '<button id="template-kind-text">' + templateKinds.text + '</button>'
      + '<button id="template-kind-regex">' + templateKinds.regex + '</button></div>')
    $('#template-kind-manual').onclick = () => openTemplate()
    $('#template-kind-text').onclick = () => openTextTemplate()
    $('#template-kind-regex').onclick = () => openTextTemplate(undefined, 'regex')
  }
  $$('[data-template]', main).forEach(button => {
    button.onclick = () => {
      const item = templates.find(item => item.id === button.dataset.template)
      if (item.editorType === 'text' || item.editorType === 'regex') openTextTemplate(item, item.editorType)
      else openTemplate(item)
    }
  })
  $$('[data-delete-template]', main).forEach(button => {
    button.onclick = () => confirmDelete('/ocr-templates/' + button.dataset.deleteTemplate, 'Eliminar plantilla OCR')
  })
  for (const button of $$('[data-toggle-template]', main)) {
    button.onclick = act(async () => {
      const active = button.dataset.active !== 'true'
      await api('/ocr-templates/' + button.dataset.toggleTemplate, { method: 'PATCH', data: { active } })
      if (current === 'templates') await load()
    })
  }
}

async function decodeImage(blob) {
  const url = URL.createObjectURL(blob)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    if (image.naturalWidth * image.naturalHeight > 36_000_000) throw new Error('La imagen supera los 36 megapíxeles.')
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function drawAdjustedImage(source, clean, angle, adjustments) {
  const { width, height } = source
  const rotated = angle % 180 !== 0
  const rw = rotated ? height : width
  const rh = rotated ? width : height
  const settings = Object.fromEntries(adjustments.map(input => [input.name, Number(input.value)]))
  const { top = 0, bottom = 0, left = 0, right = 0, brightness = 0, contrast = 0 } = settings
  const scale = Math.min(1, 2100 / Math.max(width, height))
  clean.width = Math.max(1, Math.round(rw * scale * (100 - left - right) / 100))
  clean.height = Math.max(1, Math.round(rh * scale * (100 - top - bottom) / 100))
  const ctx = clean.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, clean.width, clean.height)
  ctx.save()
  ctx.scale(scale, scale)
  ctx.translate(rw * (.5 - left / 100), rh * (.5 - top / 100))
  ctx.rotate(angle * Math.PI / 180)
  ctx.drawImage(source, -width / 2, -height / 2, width, height)
  ctx.restore()
  if (brightness || contrast) {
    const image = ctx.getImageData(0, 0, clean.width, clean.height)
    const gain = 1 + contrast / 100
    const offset = brightness * 2.55 + 128 * (1 - gain)
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = image.data[i] * gain + offset
      image.data[i + 1] = image.data[i + 1] * gain + offset
      image.data[i + 2] = image.data[i + 2] * gain + offset
    }
    ctx.putImageData(image, 0, 0)
  }
}

function imageAdjustmentControls() {
  return '<div class="actions"><button type="button" data-rotate="-90">Rotar a la izquierda</button><button type="button" data-rotate="90">Rotar a la derecha</button></div>'
  + '<details class="controls"><summary>Recortar y ajustar</summary><div class="grid">'
  + [['top', 'Recortar arriba'], ['bottom', 'Recortar abajo'], ['left', 'Recortar izquierda'], ['right', 'Recortar derecha'],
    ['brightness', 'Brillo'], ['contrast', 'Contraste']].map(([key, label]) => {
    const crop = !['brightness', 'contrast'].includes(key)
    return '<label>' + label + '<input type="range" name="' + key + '" min="' + (crop ? 0 : -60) + '" max="' + (crop ? 45 : 70) + '" value="0"></label>'
  }).join('') + '</div></details>'
}

function openTemplate(item) {
  const editable = admin()
  const availableFields = Object.fromEntries(ocrFields.map(field => [field, fields[field]]))
  const regions = new Map((item?.regions ?? []).map(region => [region.field, region]))
  openDialog(editable ? (item ? 'Editar plantilla OCR' : 'Nueva plantilla OCR') : item.name, '<form id="template-form" class="dialog-body stack">'
    + (editable ? '<div class="grid">'
    + control('name', item?.name, undefined, { label: 'Nombre de la plantilla', required: true })
    + control('type', item?.type ?? types[0], [types[0], types[2]])
    + control('active', String(Boolean(item?.active)), { false: 'Borrador', true: 'Activa' }, { label: 'Estado' })
    + '<p class="helper">' + templateKinds.manual + '</p>'
    + '</div>' : '<p>' + escape(item.type) + '</p>')
    + '<div class="dialog-body editor"><section class="stack">'
    + (editable ? '<label>Imagen de prueba<input type="file" id="template-image" accept="image/jpeg,image/png,image/webp"></label>' : '')
    + '<div class="preview"><p id="template-empty">Sube una foto del documento.</p><canvas id="template-preview"' + (editable ? ' class="masking"' : '') + ' aria-label="Imagen de referencia de la plantilla" hidden></canvas></div>'
    + '<div id="template-image-tools" class="stack" hidden>' + imageAdjustmentControls()
    + '<p class="helper" id="template-adjust-status" role="status"></p></div>'
    + '</section><section class="stack">'
    + (editable ? control('field', 'folio', availableFields, { label: 'Campo' })
    + control('mode', 'crop', { crop: 'Recuadro en la imagen', label: 'Etiqueta en el texto', position: 'Posición relativa a una etiqueta' }, { label: 'Método de lectura' })
    + '<p class="helper" id="template-instruction">Arrastra sobre la imagen para marcar solo el valor del campo.</p>'
    + '<div id="template-label" hidden>' + control('label', '', undefined, { label: 'Texto de la etiqueta', placeholder: 'Ej. TOTAL A PAGAR' })
    + '<p class="helper">Para folios, fechas, horas y totales, el valor puede estar a la derecha o en la línea siguiente.</p>'
    + '<button type="button" id="add-label">Guardar etiqueta</button></div>'
    + '<div id="template-position" class="stack" hidden>'
    + control('aliases', '', undefined, { label: 'Etiquetas posibles', placeholder: 'FOLIO | N° BOLETA' })
    + control('direction', 'either', { right: 'A la derecha', below: 'Debajo', either: 'A la derecha o debajo' }, { label: 'Ubicación del valor' })
    + control('zone', 'any', { any: 'Todo el documento', top: 'Encabezado', bottom: 'Parte inferior' }, { label: 'Zona de la etiqueta' })
    + '<button type="button" id="add-position">Guardar posición</button></div>'
    + '<div id="template-fields" class="stack"></div>'
      : '<h3>Campos configurados</h3><ul>' + Array.from(regions.values(), region =>
        '<li>' + escape(fields[region.field]) + ' · ' + escape(region.aliases?.join(' | ') || region.label || 'Recuadro') + '</li>').join('') + '</ul>')
    + '</section></div>'
    + (editable ? adaptiveOcrControl
    + '<div class="actions"><button type="button" id="test-template">Probar OCR</button>'
    + '<button type="submit" class="primary">Guardar plantilla</button></div>'
    + '<div id="template-results" class="stack" aria-live="polite"></div><p id="template-error" class="error-text" role="alert"></p>' : '<div id="template-results" hidden></div>') + '</form>')
  const form = $('#template-form')
  const canvas = $('#template-preview')
  const source = document.createElement('canvas')
  const output = $('#template-results')
  const { field, mode, label, aliases, direction, zone } = form.elements
  const imageInput = $('#template-image')
  const imageTools = $('#template-image-tools')
  const adjustments = $$('input[type=range]', imageTools)
  const adjustStatus = $('#template-adjust-status')
  let original
  let referenceFile
  let angle = 0
  let revision = 0
  let loadingImage = 0
  let start
  let positionReadings = []
  function paint(draft) {
    if (!original || !form.isConnected) return
    const ctx = canvas.getContext('2d')
    ctx.drawImage(source, 0, 0)
    ctx.lineWidth = Math.max(3, canvas.width / 240)
    ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--green')
    ctx.fillStyle = 'rgba(232, 242, 235, .3)'
    for (const region of [...regions.values(), draft]) {
      if (region?.mode !== 'crop') continue
      const rect = [region.x * canvas.width, region.y * canvas.height, region.w * canvas.width, region.h * canvas.height]
      ctx.fillRect(...rect)
      ctx.strokeRect(...rect)
    }
    for (const reading of positionReadings) {
      ctx.setLineDash([ctx.lineWidth * 2, ctx.lineWidth])
      const { x, y, w, h } = reading.anchor
      ctx.strokeRect(x * canvas.width, y * canvas.height, w * canvas.width, h * canvas.height)
      ctx.setLineDash([])
      const box = reading.box
      ctx.fillRect(box.x * canvas.width, box.y * canvas.height, box.w * canvas.width, box.h * canvas.height)
      ctx.strokeRect(box.x * canvas.width, box.y * canvas.height, box.w * canvas.width, box.h * canvas.height)
    }
  }

  function clearTemplateResults() {
    revision++
    positionReadings = []
    output.replaceChildren()
  }

  function renderFields() {
    clearTemplateResults()
    $('#template-fields').innerHTML = Array.from(regions.values(), region =>
      '<div class="actions"><button type="button" data-edit-field="' + region.field + '">' + escape(fields[region.field])
      + ' · ' + escape(region.aliases?.join(' | ') || region.label || 'Recuadro') + '</button><button type="button" data-remove-field="' + region.field
      + '" aria-label="Quitar ' + escape(fields[region.field]) + '">Quitar</button></div>').join('')
    $$('[data-edit-field]', form).forEach(button => {
      button.onclick = () => { field.value = button.dataset.editField; syncField() }
    })
    $$('[data-remove-field]', form).forEach(button => {
      button.onclick = () => { regions.delete(button.dataset.removeField); syncField(); renderFields() }
    })
    paint()
  }

  function syncMode() {
    $('#template-label').hidden = mode.value !== 'label'
    $('#template-position').hidden = mode.value !== 'position'
    $('#template-instruction').hidden = mode.value !== 'crop'
  }
  function syncField() {
    const region = regions.get(field.value)
    mode.value = region?.mode ?? 'crop'
    label.value = region?.label ?? ''
    aliases.value = region?.aliases?.join(' | ') ?? ''
    direction.value = region?.direction ?? 'either'
    zone.value = region?.zone ?? 'any'
    const supportsPosition = ['folio', 'originalFolio', 'date', 'time', 'total'].includes(field.value)
    mode.querySelector('[value=position]').disabled = !supportsPosition
    syncMode()
  }
  if (!editable) {
    restoreReference()
    return
  }
  field.onchange = syncField
  mode.onchange = syncMode
  form.elements.name.oninput = form.elements.type.onchange = () => {
    clearTemplateResults()
    paint()
  }
  label.maxLength = 60
  $('#add-label').onclick = act(() => {
    if (!label.value.trim()) throw new Error('Escribe el texto de la etiqueta.')
    regions.set(field.value, { field: field.value, mode: 'label', label: label.value.trim() })
    renderFields()
  })

  aliases.maxLength = 310
  $('#add-position').onclick = act(() => {
    const labels = aliases.value.split('|').map(value => value.trim()).filter(Boolean)
    if (!labels.length || labels.length > 5 || labels.some(value => value.length > 60)) {
      throw new Error('Escribe hasta cinco etiquetas de 60 caracteres, separadas por |.')
    }
    regions.set(field.value, { field: field.value, mode: 'position', aliases: labels, direction: direction.value, zone: zone.value })
    renderFields()
  })

  function adjustImage(geometryChanged = false) {
    drawAdjustedImage(original, source, angle, adjustments)
    canvas.width = source.width
    canvas.height = source.height
    start = undefined
    if (geometryChanged && [...regions.values()].some(region => region.mode === 'crop')) {
      adjustStatus.textContent = 'Revisa los recuadros sobre la imagen ajustada y vuelve a marcarlos si hace falta.'
    }
    clearTemplateResults()
    paint()
  }

  $$('[data-rotate]', imageTools).forEach(button => {
    button.onclick = () => {
      angle = (angle + Number(button.dataset.rotate)) % 360
      adjustImage(true)
    }
  })
  adjustments.forEach(input => {
    input.oninput = () => adjustImage(!['brightness', 'contrast'].includes(input.name))
  })

  async function loadReference(blob, request, settings) {
    const image = await decodeImage(blob)
    if (request !== loadingImage || !form.isConnected) return
    original = image
    referenceFile = blob
    angle = settings?.angle ?? 0
    adjustments.forEach(input => { input.value = String(settings?.[input.name] ?? 0) })
    adjustStatus.textContent = ''
    canvas.hidden = false
    $('#template-empty').hidden = true
    imageTools.hidden = !editable
    adjustImage(!settings)
  }

  imageInput.onchange = async () => {
    const file = imageInput.files[0]
    if (!file) return
    const request = ++loadingImage
    if (file.size > 14 * 1024 * 1024) return toast('Selecciona una imagen de hasta 14 MB.', true)
    try {
      await loadReference(file, request)
    } catch (error) {
      if (request === loadingImage && form.isConnected) toast(error.message || 'No se pudo abrir la imagen de prueba.', true)
    }
  }

  async function restoreReference() {
    const request = ++loadingImage
    const hint = $('#template-empty')
    hint.textContent = 'Cargando imagen de referencia…'
    try {
      const response = await fetch('/api/ocr-templates/' + item.id + '/image')
      if (request !== loadingImage || !form.isConnected) return
      if (response.status === 404) {
        hint.textContent = 'Esta plantilla no tiene una imagen guardada.' + (editable ? ' Sube una foto de referencia.' : '')
        return
      }
      if (!response.ok) throw new Error('No se pudo cargar la imagen de referencia.')
      const settings = JSON.parse(response.headers.get('X-Image-Adjustments'))
      await loadReference(await response.blob(), request, settings)
    } catch (error) {
      if (request === loadingImage && form.isConnected) hint.textContent = error.message
    }
  }
  function point(event) {
    const bounds = canvas.getBoundingClientRect()
    const clamp = value => Math.min(1, Math.max(0, value))
    return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) }
  }
  function box(event) {
    const end = point(event)
    return { field: start.field, mode: 'crop', x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) }
  }
  canvas.onpointerdown = event => {
    if (mode.value !== 'crop' || !event.isPrimary || event.button !== 0) return
    start = { ...point(event), field: field.value }
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointermove = event => { if (start && event.isPrimary) paint(box(event)) }
  canvas.onpointerup = event => {
    if (!start || !event.isPrimary) return
    const region = box(event)
    start = undefined
    if (region.w >= .005 && region.h >= .005) {
      regions.set(region.field, region)
      renderFields()
    } else paint()
  }
  canvas.onpointercancel = () => { start = undefined; paint() }

  function values() {
    return { name: form.elements.name.value, type: form.elements.type.value,
      active: form.elements.active.value === 'true', regions: [...regions.values()] }
  }
  $('#test-template').onclick = act(async () => {
    if (!form.reportValidity()) return
    if (!original) throw new Error('Selecciona una imagen de prueba.')
    const version = revision
    const draft = values()
    const payload = new FormData()
    payload.append('draft', JSON.stringify(draft))
    if ($('[data-ocr-adaptive]', form).checked) payload.append('mode', 'adaptive')
    payload.append('adjusted', await canvasJPEG(source), 'prueba.jpg')
    if (!form.isConnected || version !== revision) return
    output.textContent = 'Leyendo imagen…'
    try {
      const result = await api('/ocr', { method: 'POST', data: payload })
      if (!form.isConnected || version !== revision) return
      positionReadings = result.readings.filter(reading => reading.anchor && reading.box)
      paint()
      output.innerHTML = (positionReadings.length ? '<p class="helper">Borde punteado para la etiqueta y continuo para el valor.</p>' : '')
        + table(['Campo', 'Recorte', 'Lectura', 'Valor sugerido'], result.readings.map(reading =>
        '<tr><td>' + escape(fields[reading.field]) + '</td><td data-crop="' + reading.field + '">—</td><td>'
        + escape(reading.raw || 'Sin lectura') + '</td><td>' + escape(reading.value || 'Revisar')
        + (reading.fallback ? '<p class="helper">Lectura general · Revisar</p>' : '')
        + (reading.review ? '<p class="helper">Baja confianza · Revisar</p>' : '') + '</td></tr>'), '')
      for (const region of draft.regions.filter(region => region.mode === 'crop')) {
        const sample = document.createElement('canvas')
        const width = region.w * source.width
        const height = region.h * source.height
        sample.width = Math.max(1, Math.round(width))
        sample.height = Math.max(1, Math.round(height))
        sample.getContext('2d').drawImage(source, region.x * source.width, region.y * source.height,
          width, height, 0, 0, sample.width, sample.height)
        sample.className = 'ocr-crop'
        $('[data-crop="' + region.field + '"]', output).replaceChildren(sample)
      }
    } catch (error) {
      if (form.isConnected && version === revision) output.textContent = error.message
    }
  })
  bind(form, async () => {
    let payload = values()
    if (referenceFile) {
      const settings = Object.fromEntries(adjustments.map(input => [input.name, Number(input.value)]))
      const body = new FormData()
      body.append('template', JSON.stringify({ ...payload, adjustments: { ...settings, angle } }))
      body.append('reference', referenceFile, 'referencia')
      payload = body
    }
    await api('/ocr-templates' + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', data: payload })
    if (!form.isConnected) return
    closeDialog()
    toast('Plantilla guardada.')
    await load('templates')
  }, $('#template-error'))
  syncField()
  renderFields()
  if (item) restoreReference()
}

function openTextTemplate(item, kind = 'text') {
  const editable = admin()
  const regex = kind === 'regex'
  const regions = new Map((item?.regions ?? []).map(region => [region.field, region]))
  const fieldOptions = Object.fromEntries(ocrFields.map(field => [field, fields[field]]))
  openDialog((item ? 'Plantilla OCR · ' : 'Nueva plantilla OCR · ') + templateKinds[kind],
    '<form id="text-template-form" class="dialog-body stack">'
    + (editable ? '<div class="grid">'
      + control('name', item?.name, undefined, { label: 'Nombre de la plantilla', required: true })
      + control('type', item?.type ?? types[0], regex ? types : [types[0], types[2]])
      + control('active', String(Boolean(item?.active)), { false: 'Borrador', true: 'Activa' }, { label: 'Estado' })
      + '</div><label>Imagen de prueba<input id="text-template-image" type="file" accept="image/jpeg,image/png,image/webp"></label>'
      : '<p>' + escape(item.name) + ' · ' + escape(item.type) + '</p>')
    + '<div class="preview"><p id="text-template-image-hint">Sube una imagen de prueba.</p>'
    + '<canvas id="text-template-preview" aria-label="Imagen de prueba" hidden></canvas></div>'
    + (editable ? adaptiveOcrControl + '<button id="text-template-read" type="button" disabled>Obtener texto con OCR</button>'
      + '<label id="text-template-source" hidden>Texto reconocido<textarea id="text-template-recognized" rows="8"'
      + (regex ? '' : ' readonly') + '></textarea></label>'
      + '<div id="text-template-mapping" class="actions">' + control('field', 'folio', fieldOptions, { label: 'Campo' })
      + (regex ? '' : '<button id="text-template-assign" type="button" hidden>Asignar selección</button>') + '</div>'
      + (regex ? '<div class="actions">'
        + control('pattern', '', undefined, { label: 'Expresión regular', maxLength: 500,
          placeholder: String.raw`^TOTAL[ \t]*\$?[ \t]*([\d.,]+)` })
        + '<button id="text-template-regex" type="button">Asignar expresión regular</button></div>'
        + '<p class="helper">Escribe el patrón sin barras delimitadoras. Para extraer solo el valor, usa un grupo entre paréntesis o un grupo llamado <code>valor</code>.</p>'
        : '<div class="actions">'
      + control('keywords', '', undefined, { label: 'Palabras clave', placeholder: 'Ej. TOTAL A PAGAR | TOTAL', maxLength: 310 })
      + '<button id="text-template-keywords" type="button">Asignar palabras clave</button></div>'
      + '<p class="helper">Escribe hasta cinco alternativas separadas por |, en orden de preferencia.</p>'
      + '<p id="text-template-selection-help" class="helper" hidden>Selecciona un valor del texto y elige su campo. Se guarda el texto que lo rodea para encontrar el valor en otros documentos.</p>') : '')
    + '<h3>Campos configurados</h3><div id="text-template-fields" class="stack"></div>'
    + (editable ? '<div class="actions"><button id="text-template-test" type="button" disabled>Probar mapeo</button>'
      + '<button type="submit" class="primary">Guardar plantilla</button></div>'
      + '<div id="text-template-results" aria-live="polite"></div><p id="text-template-error" class="error-text" role="alert"></p>' : '')
    + '</form>')
  const form = $('#text-template-form')
  const canvas = $('#text-template-preview')
  const hint = $('#text-template-image-hint')
  const recognized = $('#text-template-recognized')
  const output = $('#text-template-results')
  const errorText = $('#text-template-error')
  let reference
  let selectedFile
  let version = 0
  let mappingRevision = 0
  let loading = false

  function renderFields() {
    $('#text-template-fields').innerHTML = Array.from(regions.values(), region =>
      '<div class="actions"><strong>' + escape(fields[region.field]) + '</strong><span>'
      + escape(region.pattern ?? (region.keywords ? 'Palabras clave · ' + region.keywords.join(' | ') : region.previous ? 'Debajo de «' + region.previous + '»'
        + (region.column === undefined ? '' : ' · columna ' + (region.column + 1)) : [region.before, region.after].filter(Boolean).join(' … ')))
      + '</span>' + (editable ? '<button type="button" data-remove-text-field="' + escape(region.field) + '">Quitar</button>' : '') + '</div>'
    ).join('') || '<p class="helper">Aún no hay campos asignados.</p>'
    for (const button of $$('[data-remove-text-field]', form)) button.onclick = () => {
      regions.delete(button.dataset.removeTextField)
      mappingRevision++
      output.replaceChildren()
      renderFields()
      syncRuleInput()
    }
    if (editable) {
      $('#text-template-read').disabled = loading || !reference
      $('#text-template-test').disabled = loading || !reference || !regions.size || (regex && !recognized.value.trim())
    }
  }
  renderFields()

  async function showImage(blob, request) {
    const image = await decodeImage(blob)
    if (request !== version || !form.isConnected) return
    drawAdjustedImage(image, canvas, 0, [])
    reference = blob
    hint.hidden = true
    canvas.hidden = false
    renderFields()
  }
  if (item) {
    const request = ++version
    fetch('/api/ocr-templates/' + item.id + '/image').then(async response => {
      if (response.ok) await showImage(await response.blob(), request)
      else if (request === version && form.isConnected) hint.textContent = 'Esta plantilla no tiene una imagen de referencia disponible.'
    }).catch(() => {
      if (request === version && form.isConnected) hint.textContent = 'No se pudo abrir la imagen de prueba.'
    })
  }
  if (!editable) return

  function displayText(text) {
    recognized.value = text
    for (const id of ['text-template-source', 'text-template-assign', 'text-template-selection-help']) {
      const control = $('#' + id)
      if (control) control.hidden = !text
    }
    renderFields()
  }
  $('#text-template-image').onchange = async event => {
    const file = event.currentTarget.files[0]
    if (!file) return
    if (file.size > 14 * 1024 * 1024) {
      errorText.textContent = 'Selecciona una imagen de hasta 14 MB.'
      return
    }
    const request = ++version
    loading = true
    renderFields()
    output.replaceChildren()
    errorText.textContent = ''
    displayText('')
    try {
      await showImage(file, request)
      if (request === version && form.isConnected) selectedFile = file
    } catch {
      if (request === version && form.isConnected) errorText.textContent = 'No se pudo abrir la imagen de prueba.'
    } finally {
      if (request === version && form.isConnected) {
        loading = false
        renderFields()
      }
    }
  }
  const values = () => ({
    name: form.elements.name.value, type: form.elements.type.value,
    active: form.elements.active.value === 'true', regions: [...regions.values()]
  })
  let reading = false
  async function readOCR(testMapping) {
    if (!reference || reading || loading || (testMapping && !form.reportValidity())) return
    reading = true
    const request = version
    const revision = mappingRevision
    const mapPreview = regex && testMapping
    const text = recognized.value
    output.textContent = mapPreview ? 'Aplicando expresiones regulares…' : 'Leyendo imagen…'
    errorText.textContent = ''
    try {
      let result
      if (mapPreview) {
        result = await api('/ocr-text', { method: 'POST', data: { draft: values(), text } })
      } else {
        const payload = new FormData()
        if (testMapping) payload.append('draft', JSON.stringify(values()))
        if ($('[data-ocr-adaptive]', form).checked) payload.append('mode', 'adaptive')
        payload.append('adjusted', await canvasJPEG(canvas), 'prueba.jpg')
        if (request !== version || (testMapping && revision !== mappingRevision) || !form.isConnected) return
        result = await api('/ocr', { method: 'POST', data: payload })
      }
      if (request !== version || (testMapping && revision !== mappingRevision) || !form.isConnected) return
      if (!mapPreview) displayText(result.text)
      output.innerHTML = testMapping ? table(['Campo', 'Valor sugerido'], result.readings.map(reading =>
        '<tr><td>' + escape(fields[reading.field]) + '</td><td>' + escape(reading.value || 'Sin lectura')
        + (reading.value && reading.review ? '<small>Revisar</small>' : '') + '</td></tr>'), 'Sin resultados.')
        : result.text ? '' : '<p>No se detectó texto en la imagen.</p>'
    } catch (error) {
      if (request === version && form.isConnected) {
        output.replaceChildren()
        errorText.textContent = error.message
      }
    } finally {
      reading = false
      if (form.isConnected) renderFields()
    }
  }
  $('#text-template-read').onclick = act(() => readOCR(false))
  $('#text-template-test').onclick = act(() => readOCR(true))
  const fieldControl = form.elements.field
  const ruleInput = form.elements[regex ? 'pattern' : 'keywords']
  function syncRuleInput() {
    const rule = regions.get(fieldControl.value)
    ruleInput.value = (regex ? rule?.pattern : rule?.keywords?.join(' | ')) ?? ''
  }
  fieldControl.onchange = syncRuleInput
  syncRuleInput()
  function setTextRule(rule) {
    const field = fieldControl.value
    regions.set(field, { field, mode: kind, ...rule })
    mappingRevision++
    output.replaceChildren()
    renderFields()
    syncRuleInput()
  }
  if (regex) {
    recognized.oninput = () => { mappingRevision++; output.replaceChildren(); renderFields() }
    $('#text-template-regex').onclick = () => {
      const pattern = ruleInput.value
      try {
        if (!pattern.trim()) throw new Error()
        new RegExp(pattern, 'imu')
      } catch {
        errorText.textContent = 'Escribe una expresión regular válida.'
        return
      }
      errorText.textContent = ''
      setTextRule({ pattern })
    }
  } else {
    $('#text-template-keywords').onclick = () => {
      const keywords = ruleInput.value.split('|').map(value => value.trim()).filter(Boolean)
      if (!keywords.length || keywords.length > 5 || keywords.some(value => value.length > 60 || !/\p{L}/u.test(value))) {
        errorText.textContent = 'Escribe hasta cinco palabras o frases clave de 60 caracteres.'
        return
      }
      errorText.textContent = ''
      setTextRule({ keywords })
    }
    $('#text-template-assign').onclick = () => {
      errorText.textContent = ''
      const text = recognized.value
      const selection = text.slice(recognized.selectionStart, recognized.selectionEnd)
      const start = recognized.selectionStart + selection.length - selection.trimStart().length
      const end = recognized.selectionEnd - (selection.length - selection.trimEnd().length)
      const selected = selection.trim()
      if (!selected || /[\r\n]/.test(selected)) {
        errorText.textContent = 'Selecciona un solo valor en una línea del texto.'
        return
      }
      const left = text.slice(0, start).split('\n')
      const before = left.pop().trim()
      const after = text.slice(end).split('\n', 1)[0].trim()
      const header = left.reverse().find(line => line.trim())?.trim() ?? ''
      const underHeader = ![before, after].some(anchor => /\p{L}/u.test(anchor)) && /\p{L}/u.test(header)
      let rule
      if (underHeader && (before || after)) {
        const prefixInToken = text.slice(0, start).match(/[^\s]*$/)[0]
        const suffixInToken = text.slice(end).match(/^[^\s]*/)[0]
        if (/\s/.test(selected) || !/^[:$]*$/.test(prefixInToken) || suffixInToken) {
          errorText.textContent = 'Selecciona el valor completo de una sola columna.'
          return
        }
        const preceding = prefixInToken ? before.slice(0, -prefixInToken.length).trimEnd() : before
        const column = preceding ? preceding.split(/\s+/).length : 0
        if (column >= 50 || header.length > 120) {
          errorText.textContent = 'La línea o su encabezado supera el tamaño admitido.'
          return
        }
        rule = { previous: header, column }
      } else {
        const previous = before || after ? '' : header
        if (![before, after, previous].some(anchor => /\p{L}/u.test(anchor))
          || [before, after, previous].some(anchor => anchor.length > 120)) {
          errorText.textContent = 'El valor necesita texto de referencia en la misma línea o una etiqueta en la línea anterior.'
          return
        }
        rule = { before, after, previous }
      }
      setTextRule(rule)
    }
  }
  bind(form, async () => {
    if (loading) throw new Error('Espera a que termine de cargar la imagen.')
    const template = values()
    if (!template.regions.length) throw new Error('Asigna al menos un campo antes de guardar.')
    let data = template
    if (selectedFile) {
      data = new FormData()
      data.append('template', JSON.stringify({ ...template, adjustments: {
        top: 0, bottom: 0, left: 0, right: 0, brightness: 0, contrast: 0, angle: 0
      } }))
      data.append('reference', selectedFile)
    }
    await api('/ocr-templates' + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', data })
    if (!form.isConnected) return
    closeDialog()
    toast('Plantilla guardada.')
    await load('templates')
  }, errorText)
}

function editor(item, matrixCase) {
  const editable = canEdit()
  const hasImage = !item || item.hasPrimaryImage
  const now = new Date()
  const initial = item || {
    project: filters.project || '', cycle: filters.cycle || '', caseId: filters.caseId || '',
    variant: filters.variant || '', execution: matrixCase ? '1' : filters.execution || '1',
    type: 'Otro', result: 'Pendiente', status: 'Pendiente', date: localDateValue(now),
    time: now.toTimeString().slice(0, 5), ...matrixCase
  }
  const entry = (name, settings, choices) => control(name, initial[name], choices, settings)
  openDialog(item ? 'Revisar evidencia' : 'Nueva evidencia', '<div class="dialog-body editor"><section>'
    + '<div class="preview" id="picture" tabindex="0"><p id="picture-empty">' + icon('image') + (item && !hasImage
      ? 'Esta evidencia no tiene imagen adjunta.' : 'Toma una foto o selecciona un archivo.') + '</p><video id="video" playsinline autoplay muted hidden></video><canvas id="preview" aria-label="Vista previa de la evidencia" hidden></canvas>'
    + (item?.hasPrimaryImage && editable ? '<button type="button" id="remove-primary-image" class="evidence-image-delete" aria-label="Eliminar foto" title="Eliminar foto">' + icon('trash') + '</button>' : '')
    + '</div>'
    + (item && hasImage ? '<a href="' + imageLink(item.id, 'original') + '" target="_blank" rel="noopener">Ver imagen original</a>' : '')
    + (editable ? '<p class="helper">Haz clic aquí y pega una captura con Ctrl+V o Cmd+V. Puedes agregar hasta 5 fotos a esta evidencia.</p>'
      + '<div id="evidence-gallery" class="evidence-gallery"></div>' : '')
    + (!editable ? '' : '<div class="actions">'
      + (!item ? '<button id="camera">' + icon('camera') + 'Usar cámara</button><button id="take" hidden>Tomar foto</button><button id="stop-camera" hidden>Cerrar cámara</button>' : '')
      + '<button id="browse">Subir fotos</button><input type="file" id="file" accept="image/jpeg,image/png,image/webp" multiple hidden><input type="file" id="capture" accept="image/*" capture="environment" hidden>'
      + (item && hasImage ? '<button id="reset-original">Editar desde el original</button>' : '')
      + '</div><div id="image-tools" class="stack" hidden>' + imageAdjustmentControls()
      + '<div class="actions"><button id="mask" aria-pressed="false">Marcar zona sensible</button><button id="undo-mask" hidden>Deshacer zona</button></div>'
      + '<p id="mask-help" class="helper" hidden>Arrastra sobre la imagen para cubrir una zona en Word. El original queda disponible dentro de la aplicación.</p>'
      + adaptiveOcrControl + '<button id="ocr">Leer texto con OCR</button>'
      + '<label id="ocr-detail" hidden>Texto reconocido<textarea id="ocr-text" rows="8"></textarea></label>'
      + '<div id="ocr-template-actions" class="actions" hidden>'
      + control('ocrTemplate', '', { '': 'Selecciona una plantilla' }, { label: 'Plantilla OCR' })
      + '<button id="apply-ocr-template" disabled>Aplicar plantilla</button></div></div>')
    + '<p class="helper" role="status" id="image-status"></p></section><form id="evidence-form"><fieldset class="grid"'
    + (!editable ? ' disabled' : '') + '>'
    + (editable ? '<div class="full"><div class="actions"><button type="button" id="choose-evidence-attachment">'
      + (item?.attachment ? 'Reemplazar PDF o Word' : 'Subir PDF o Word') + '</button>'
      + '<span id="evidence-attachment-name">' + (item?.attachment ? escape(item.attachment.fileName) : 'Ningún archivo seleccionado') + '</span></div>'
      + '<input id="evidence-attachment" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>'
      + '<small>Máximo 10 MB. Se guarda cifrado. Puedes guardar la evidencia sin subir imagen.</small></div>' : '')
    + '<h3 class="full">Datos del documento</h3>'
    + entry('name', { required: true, full: true, placeholder: 'Ej. Venta con débito' })
    + entry('type', undefined, types) + entry('folio') + entry('memberid', { placeholder: 'Ej. FIDO434234234334' })
    + entry('date', { type: 'date' }) + entry('time', { type: 'time' }) + entry('total') + entry('store') + entry('terminal')
    + entry('payment') + entry('originalFolio')
    + '<h3 class="full">Ejecución de prueba</h3>'
    + entry('project', { required: true, placeholder: 'POS Retail' }) + entry('cycle', { required: true, placeholder: 'Regresión POS' })
    + entry('caseId', { required: true, placeholder: 'TC-002' }) + entry('variant', { placeholder: 'P04-A' })
    + entry('execution', { placeholder: '1' }) + entry('result', undefined, results)
    + '<p class="helper full">Usa el mismo proyecto, laboratorio, caso, variante y número de ejecución para asociar varias evidencias.</p>'
    + entry('environment', { placeholder: 'QA' }) + entry('testUser')
    + entry('observations', { type: 'textarea', full: true })
    + (item?.attachment ? '<p class="full">Adjunto actual: <a href="/api/evidences/' + encodeURIComponent(item.id)
      + '/attachment">Descargar ' + escape(item.attachment.fileName) + '</a></p>' : '<p class="helper full">Sin archivo adjunto.</p>')
    + '</fieldset>'
    + (editable ? '<div class="actions"><button type="submit" value="Confirmada" class="primary">Confirmar evidencia</button><button type="submit" value="Pendiente">Guardar pendiente</button></div>'
      : '<p>Revisión · ' + escape(initial.status) + '</p>')
    + (item && admin() ? '<div><button type="button" id="remove-evidence" class="danger">Eliminar evidencia</button></div>' : '')
    + '<p id="evidence-error" class="error-text" role="alert"></p></form></div>')
  if (item && admin()) $('#remove-evidence').onclick = () => confirmDelete('/evidences/' + item.id, 'Eliminar evidencia')

  const form = $('#evidence-form')
  if (!item) {
    const now = new Date()
    form.elements.date.value = localDateValue(now)
    form.elements.time.value = now.toTimeString().slice(0, 5)
  }
  const canvas = $('#preview')
  if (item && hasImage) {
    canvas.tabIndex = 0
    canvas.setAttribute('role', 'button')
    canvas.title = 'Abrir vista previa de imágenes'
  }
  const video = $('#video')
  const status = $('#image-status')
  const clean = document.createElement('canvas')
  const adjustments = $$('input[type=range]', dialog)
  let live = true
  let cameraRevision = 0
  let source
  let original
  const queuedImages = []
  let initialImageCount = item ? (item.hasPrimaryImage ? 1 : 0) + (item.images?.length || 0) : 0
  let stream
  let angle = 0
  let changed = false
  let sourceRevision = 0
  let frameRevision = 0
  let ocrFrame
  let masks = (item?.masks || []).map(mask => ({ ...mask }))
  let maskMode = false
  let pointerStart

  function storedEvidenceImages() {
    const images = []
    if (item?.hasPrimaryImage) images.push({ src: imageLink(item.id, 'adjusted'), originalSrc: imageLink(item.id, 'original') })
    for (const image of item?.images || []) {
      const base = '/api/evidences/' + encodeURIComponent(item.id) + '/images/' + encodeURIComponent(image.id)
      images.push({ src: base + '/adjusted', originalSrc: base + '/original' })
    }
    return images
  }

  if (item && hasImage) {
    const openPreview = () => { if (!maskMode) showEvidenceImages(storedEvidenceImages()) }
    canvas.onclick = openPreview
    canvas.onkeydown = event => {
      if ((event.key === 'Enter' || event.key === ' ') && !maskMode) {
        event.preventDefault()
        openPreview()
      }
    }
  }

  function storedImageCount() {
    return item ? initialImageCount : (original ? 1 : 0)
  }

  function stopCamera() {
    cameraRevision++
    stream?.getTracks().forEach(track => track.stop())
    stream = undefined
    video.srcObject = null
    video.hidden = true
    canvas.hidden = !source
    $('#picture-empty', dialog).hidden = Boolean(source)
    const take = $('#take', dialog)
    if (take) {
      take.hidden = true
      $('#stop-camera', dialog).hidden = true
    }
  }
  cleanup = () => { live = false; stopCamera(); queuedImages.forEach(image => URL.revokeObjectURL(image.url)) }

  function renderEvidenceGallery() {
    const gallery = $('#evidence-gallery', dialog)
    if (!gallery) return
    gallery.innerHTML = queuedImages.map((image, index) => '<div class="evidence-gallery-item"><img src="' + image.url + '" alt="Foto agregada"><button type="button" class="evidence-image-delete" data-remove-image="' + index + '" aria-label="Eliminar foto" title="Eliminar foto">' + icon('trash') + '</button></div>').join('')
      + (item?.images || []).map((image, index) => '<div class="evidence-gallery-item"><button type="button" class="evidence-gallery-open" data-preview-image="' + (item.hasPrimaryImage ? index + 1 : index) + '" aria-label="Abrir foto ' + (index + 1) + '"><img src="/api/evidences/' + encodeURIComponent(item.id) + '/images/' + encodeURIComponent(image.id) + '/adjusted" alt="Foto ' + (index + 1) + '"></button><button type="button" class="evidence-image-delete" data-stored-image="' + escape(image.id) + '" aria-label="Eliminar foto" title="Eliminar foto">' + icon('trash') + '</button></div>').join('')
    gallery.querySelectorAll('[data-preview-image]').forEach(button => { button.onclick = () =>
      showEvidenceImages(storedEvidenceImages(), Number(button.dataset.previewImage)) })
    gallery.querySelectorAll('[data-remove-image]').forEach(button => { button.onclick = () => {
      const removed = queuedImages.splice(Number(button.dataset.removeImage), 1)[0]
      URL.revokeObjectURL(removed.url)
      renderEvidenceGallery()
    } })
    gallery.querySelectorAll('[data-stored-image]').forEach(button => { button.onclick = async () => {
      const message = user?.language === 'en' ? 'Delete this photo from the evidence?'
        : user?.language === 'ja' ? 'この証拠から写真を削除しますか？' : '¿Eliminar esta foto de la evidencia?'
      if (!window.confirm(message)) return
      button.disabled = true
      try {
        const response = await api('/evidences/' + item.id + '/images/' + button.dataset.storedImage, { method: 'DELETE' })
        item.images = item.images.filter(image => image.id !== button.dataset.storedImage)
        item.revision = response.revision
        initialImageCount--
        renderEvidenceGallery()
        status.textContent = 'Foto eliminada de la evidencia.'
      } catch (error) {
        button.disabled = false
        status.textContent = error.message
      }
    } })
    const remaining = 5 - storedImageCount() - queuedImages.length
    $('#browse').disabled = remaining <= 0
    $('#browse').textContent = remaining > 0 ? 'Subir fotos (' + remaining + ')' : 'Máximo de fotos alcanzado'
  }

  async function appendEvidenceImages(files) {
    const accepted = [...files].filter(file => file.type.startsWith('image/'))
    if (!accepted.length) return
    let available = 5 - storedImageCount() - queuedImages.length
    if (!item && !original) {
      const first = accepted.shift()
      await setSource(first, true)
      available--
    }
    if (accepted.length > available) throw new Error('Una evidencia puede tener hasta 5 imágenes en total.')
    for (const file of accepted) {
      if (file.size > 8 * 1024 * 1024) throw new Error('Cada foto adicional puede tener hasta 8 MB.')
      queuedImages.push({ blob: file, name: file.name || 'foto-' + (initialImageCount + queuedImages.length + 1) + '.png', url: URL.createObjectURL(file) })
    }
    renderEvidenceGallery()
    status.textContent = ''
  }

  function showMasks(pending) {
    const ctx = canvas.getContext('2d')
    ctx.drawImage(clean, 0, 0)
    ctx.fillStyle = '#000'
    for (const mask of pending ? [...masks, pending] : masks) {
      ctx.fillRect(mask.x * canvas.width, mask.y * canvas.height, mask.w * canvas.width, mask.h * canvas.height)
    }
    if (editable) $('#undo-mask').hidden = !masks.length
  }

  function draw() {
    if (!source) return
    frameRevision++
    if (editable) {
      ocrFrame = undefined
      $('#ocr-detail').hidden = true
      $('#ocr-template-actions').hidden = true
    }
    drawAdjustedImage(source, clean, angle, adjustments)
    canvas.width = clean.width
    canvas.height = clean.height
    showMasks()
  }

  async function setSource(blob, replace) {
    if (blob.size > 14 * 1024 * 1024) throw new Error('La imagen supera los 14 MB.')
    const revision = ++sourceRevision
    const image = await decodeImage(blob)
    if (!live || revision !== sourceRevision) return
    source = image
    if (!item) original = blob
    if (!item && editable && $('#evidence-gallery', dialog)) renderEvidenceGallery()
    if (replace) {
      changed = true
      if (masks.length) status.textContent = 'Vuelve a marcar las zonas sensibles después de ajustar la imagen.'
      else status.textContent = ''
      masks = []
    }
    angle = 0
    adjustments.forEach(input => { input.value = '0' })
    stopCamera()
    if (editable) $('#image-tools').hidden = false
    draw()
  }

  function adjust() {
    changed = true
    if (masks.length) {
      masks = []
      status.textContent = 'Vuelve a marcar las zonas sensibles después de ajustar la imagen.'
    }
    draw()
  }

  if (item && hasImage) fetch(imageLink(item.id, 'adjusted')).then(response => {
    if (!response.ok) throw new Error('No se pudo abrir la imagen.')
    return response.blob()
  }).then(blob => { if (live && !sourceRevision) return setSource(blob, false) }).catch(error => {
    if (live && !source) status.textContent = error.message
  })

  const removePrimaryImage = $('#remove-primary-image', dialog)
  if (removePrimaryImage) removePrimaryImage.onclick = async () => {
    const message = user?.language === 'en' ? 'Delete this photo from the evidence?'
      : user?.language === 'ja' ? 'この証拠から写真を削除しますか？' : '¿Eliminar esta foto de la evidencia?'
    if (!window.confirm(message)) return
    removePrimaryImage.disabled = true
    try {
      const response = await api('/evidences/' + item.id + '/image', { method: 'DELETE' })
      item.hasPrimaryImage = false
      item.hasImage = Boolean(item.images?.length)
      item.revision = response.revision
      initialImageCount--
      source = undefined
      original = undefined
      changed = false
      masks = []
      sourceRevision++
      frameRevision++
      canvas.hidden = true
      $('#picture-empty', dialog).hidden = false
      $('#picture-empty', dialog).textContent = item.images?.length
        ? 'Foto principal eliminada. Abre una miniatura para ver las otras fotos.'
        : 'Esta evidencia no tiene imagen adjunta.'
      $('#image-tools', dialog).hidden = true
      $('#reset-original', dialog)?.remove()
      removePrimaryImage.remove()
      status.textContent = 'Foto eliminada de la evidencia.'
      toast('Foto eliminada de la evidencia.')
    } catch (error) {
      removePrimaryImage.disabled = false
      status.textContent = error.message
    }
  }

  if (!editable) return
  const templateSelect = $('[name="ocrTemplate"]', dialog)
  const templateApply = $('#apply-ocr-template')
  const ocrText = $('#ocr-text')
  const ocrRead = $('#ocr')
  const adaptiveControl = $('[data-ocr-adaptive]', dialog)
  const templates = new Map()
  templateSelect.onchange = () => { templateApply.disabled = !templateSelect.value }
  adaptiveControl.onchange = () => {
    ocrFrame = undefined
    $('#ocr-detail').hidden = true
    $('#ocr-template-actions').hidden = true
  }
  const suggested = new Map()
  form.addEventListener('input', event => suggested.delete(event.target.name))
  api('/ocr-templates').then(items => {
    if (!live) return
    for (const template of items.filter(template => template.active)) {
      templates.set(template.id, template)
      templateSelect.add(new Option(template.name + ' · ' + (templateKinds[template.editorType] ?? templateKinds.manual), template.id))
    }
  }).catch(() => {
    if (live) status.textContent = 'No se pudieron cargar las plantillas. Puedes usar la lectura general.'
  })

  {
    renderEvidenceGallery()
    $('#browse').onclick = () => $('#file').click()
    $('#file').onchange = async () => {
      const files = [...$('#file').files]
      $('#file').value = ''
      try { await appendEvidenceImages(files) } catch (error) { if (live) status.textContent = error.message || 'No se pudieron agregar las fotos.' }
    }
    dialog.addEventListener('paste', event => {
      const images = [...(event.clipboardData?.items || [])].filter(clipboardItem => clipboardItem.type.startsWith('image/'))
        .map(clipboardItem => clipboardItem.getAsFile()).filter(Boolean)
      if (!images.length) return
      event.preventDefault()
      appendEvidenceImages(images).catch(error => { if (live) status.textContent = error.message || 'No se pudieron pegar las fotos.' })
    })
  }
  if (!item) {
    $('#camera').onclick = act(async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = 'Para la vista en vivo usa HTTPS. Puedes abrir la cámara del dispositivo o subir una imagen.'
        $('#capture').click()
        return
      }
      const revision = ++cameraRevision
      let acquired
      try {
        acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (!live || revision !== cameraRevision) {
          acquired.getTracks().forEach(track => track.stop())
          return
        }
        stream?.getTracks().forEach(track => track.stop())
        stream = acquired
        video.srcObject = stream
        video.hidden = false
        canvas.hidden = true
        $('#picture-empty').hidden = true
        $('#take').hidden = false
        $('#stop-camera').hidden = false
        status.textContent = ''
      } catch {
        if (!live || revision !== cameraRevision) return
        stopCamera()
        status.textContent = 'La cámara no está disponible. Usa «Subir imagen» para continuar.'
      }
    })
    $('#stop-camera').onclick = stopCamera
    $('#take').onclick = act(async () => {
      if (!video.videoWidth) throw new Error('Espera a que se active la cámara.')
      const frame = document.createElement('canvas')
      frame.width = video.videoWidth
      frame.height = video.videoHeight
      frame.getContext('2d').drawImage(video, 0, 0)
      await setSource(await canvasJPEG(frame), true)
      if (live) $('#camera').innerHTML = icon('camera') + 'Repetir foto'
    })
    $('#capture').onchange = async () => {
      const input = $('#capture')
      const file = input.files[0]
      input.value = ''
      if (!file) return
      try { await setSource(file, true) } catch (error) {
        if (live) status.textContent = error.message || 'La imagen no se pudo abrir.'
      }
    }
  } else if (item && hasImage) {
    $('#reset-original').onclick = act(async () => {
      const response = await fetch(imageLink(item.id, 'original'))
      if (!response.ok) throw new Error('No se pudo abrir el original.')
      if (live) await setSource(await response.blob(), true)
    })
  }
  if (editable) {
    $('#choose-evidence-attachment').onclick = () => $('#evidence-attachment').click()
    $('#evidence-attachment').onchange = event => {
      $('#evidence-attachment-name').textContent = event.target.files[0]?.name || 'Ningún archivo seleccionado'
    }
  }
  $$('[data-rotate]', dialog).forEach(button => {
    button.onclick = () => { angle = (angle + Number(button.dataset.rotate)) % 360; adjust() }
  })
  adjustments.forEach(input => { input.oninput = adjust })
  $('#mask').onclick = event => {
    maskMode = !maskMode
    event.currentTarget.setAttribute('aria-pressed', String(maskMode))
    event.currentTarget.textContent = maskMode ? 'Terminar marcado' : 'Marcar zona sensible'
    $('#mask-help').hidden = !maskMode
    canvas.classList.toggle('masking', maskMode)
  }
  $('#undo-mask').onclick = () => { masks.pop(); showMasks() }

  function position(event) {
    const bounds = canvas.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) }
  }
  function rectangle(event) {
    const end = position(event)
    return { x: Math.min(pointerStart.x, end.x), y: Math.min(pointerStart.y, end.y),
      w: Math.abs(pointerStart.x - end.x), h: Math.abs(pointerStart.y - end.y) }
  }
  canvas.onpointerdown = event => {
    if (!maskMode || !event.isPrimary) return
    pointerStart = position(event)
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.onpointermove = event => { if (pointerStart && event.isPrimary) showMasks(rectangle(event)) }
  canvas.onpointerup = event => {
    if (!pointerStart || !event.isPrimary) return
    const mask = rectangle(event)
    pointerStart = undefined
    if (mask.w > .005 && mask.h > .005 && masks.length < 30) masks.push(mask)
    showMasks()
  }
  canvas.onpointercancel = () => { pointerStart = undefined; showMasks() }

  async function runEvidenceOCR(template) {
    if (!source) return
    const frame = frameRevision
    const before = data(form)
    const adaptive = adaptiveControl.checked
    const usesPreview = template && ['text', 'regex'].includes(template.editorType)
    const text = ocrText.value
    if (template && ocrFrame !== frame) return
    if (usesPreview && !text.trim()) {
      status.textContent = 'Revisa o completa el texto reconocido antes de aplicar la plantilla.'
      return
    }
    ocrRead.disabled = true
    templateApply.disabled = true
    templateSelect.disabled = true
    adaptiveControl.disabled = true
    ocrText.readOnly = true
    status.textContent = template ? 'Aplicando plantilla…' : 'Leyendo imagen…'
    try {
      let result
      if (usesPreview) {
        result = await api('/ocr-text', { method: 'POST', data: { templateId: template.id, text } })
      } else {
        const payload = new FormData()
        if (template) payload.append('templateId', template.id)
        if (adaptive) payload.append('mode', 'adaptive')
        payload.append('adjusted', await canvasJPEG(clean), 'ocr.jpg')
        if (!live || frame !== frameRevision) return
        result = await api('/ocr', { method: 'POST', data: payload })
      }
      if (!live || frame !== frameRevision) return
      if (!template) {
        ocrFrame = frame
        ocrText.value = result.text
        $('#ocr-detail').hidden = false
        $('#ocr-template-actions').hidden = false
      }
      const changedReadings = []
      for (const [name, value] of Object.entries(result.fields)) {
        const field = form.elements[name]
        if (!field || before[name] !== field.value) continue
        const wasSuggested = suggested.get(name) === field.value
        if (!wasSuggested && field.value && (name !== 'type' || field.value !== 'Otro')) continue
        if (adaptive && !value && !template) continue
        if (wasSuggested && field.value && value && value !== field.value) changedReadings.push(fields[name])
        if (value || wasSuggested) {
          field.value = value
          if (field.value && field.value === value) suggested.set(name, value)
          else suggested.delete(name)
        }
      }
      const missing = result.readings?.filter(reading => !reading.value).map(reading => fields[reading.field]) ?? []
      const fallback = result.readings?.filter(reading => reading.fallback).map(reading => fields[reading.field]) ?? []
      const review = result.readings?.filter(reading => reading.review).map(reading => fields[reading.field]) ?? []
      const notices = []
      if (changedReadings.length) notices.push('La lectura cambió estos valores: ' + changedReadings.join(', ') + '.')
      if (review.length) notices.push('Revisa estos valores: ' + review.join(', ') + '.')
      if (missing.length) notices.push('Sin lectura en la plantilla: ' + missing.join(', ') + '.')
      if (fallback.length) notices.push('Revisa los valores sugeridos por la lectura general: ' + fallback.join(', ') + '.')
      status.textContent = notices.join(' ') || (result.text || result.readings?.some(reading => reading.value)
        ? 'Revisa los datos sugeridos antes de confirmar.' : 'No se detectó texto legible. Ingresa los datos manualmente.')
    } catch (error) {
      if (live && frame === frameRevision) status.textContent = error.message + ' La imagen sigue disponible.'
    } finally {
      ocrRead.disabled = false
      templateApply.disabled = !templateSelect.value
      templateSelect.disabled = false
      adaptiveControl.disabled = false
      ocrText.readOnly = false
    }
  }
  ocrRead.onclick = () => runEvidenceOCR()
  templateApply.onclick = () => {
    const template = templates.get(templateSelect.value)
    if (template) return runEvidenceOCR(template)
  }

  if (initial.matrixCaseId) {
    for (const name of ['project', 'cycle', 'caseId']) form.elements[name].readOnly = true
  }
  bind(form, async event => {
    const attachment = $('#evidence-attachment')?.files[0]
    if (!item && !original && !queuedImages.length && !attachment) throw new Error('Sube una imagen o un PDF/Word antes de guardar.')
    if (stream) throw new Error('Toma la foto o cierra la cámara antes de guardar.')
    const payload = new FormData()
    if (attachment && attachment.size > 10 * 1024 * 1024) throw new Error('El adjunto no puede superar 10 MB.')
    payload.append('data', JSON.stringify({
      ...data(form), status: event.submitter?.value || 'Confirmada', masks, revision: item?.revision,
      matrixCaseId: initial.matrixCaseId
    }))
    if (original) payload.append('original', original, 'original')
    if (changed && source) payload.append('adjusted', await canvasJPEG(clean), 'ajustada.jpg')
    if (attachment) payload.append('attachment', attachment, attachment.name)
    for (const image of queuedImages) payload.append('extraImages', image.blob, image.name)
    if (!live) return
    await api(item ? '/evidences/' + item.id : '/evidences', { method: item ? 'PUT' : 'POST', data: payload })
    if (live) closeDialog()
    if (location.search) history.replaceState(null, '', '/')
    notifySaved(event.submitter?.value)
  }, $('#evidence-error'))
}

function notifySaved(status) {
  page = 1
  load()
  refreshNotifications()
  toast(status === 'Pendiente' ? 'Evidencia guardada para revisión.' : 'Evidencia confirmada.')
}

api('/me').then(enter).catch(error => {
  if ($('#login').hidden) {
    showLogin()
    $('#login-error').textContent = error.message
  }
})
