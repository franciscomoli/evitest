Quiero desarrollar una aplicación web responsive para capturar, organizar y
exportar evidencias de pruebas QA. Debe funcionar desde el navegador del
celular y del computador, sin instalar una aplicación nativa.

Contexto de uso
Durante una prueba POS quiero fotografiar una boleta, un comprobante de
pago o una nota de crédito. La aplicación debe conservar la imagen original,
leer el texto, sugerir el tipo de documento y extraer los datos relevantes.
Luego quiero asociar la evidencia a un caso de prueba y generar un reporte
en Excel o Word.

Construye una primera versión funcional con este flujo.

1. Capturar o subir evidencia
   - Permitir tomar una foto desde el navegador, usando la cámara trasera
     cuando esté disponible.
   - Mostrar una vista previa y permitir repetir la foto.
   - Permitir subir una imagen desde el equipo si el usuario deniega el
     permiso o el navegador no tiene acceso a una cámara.
   - Guardar la imagen original y habilitar la cámara en el despliegue HTTPS.
   - Permitir recortar la imagen para mejorar la legibilidad antes de procesarla.
   - Permitir rotar la imagen si está al revés o de lado.
   - Permitir ajustar brillo y contraste para mejorar la legibilidad.
   - Permitir guardar la imagen recortada y ajustada como evidencia.
   - Permitir ingresar un nombre o test asociado a la imagen 

2. Identificar el documento y extraer datos
   - Usar OCR para leer el texto y sugerir el tipo de documento: boleta,
     comprobante de pago, nota de crédito u otro.
   - Extraer, cuando estén visibles, folio, fecha y hora, total, tienda,
     caja o terminal, medio de pago y folio de la venta original.
   - Mostrar la imagen junto a los campos extraídos para que el usuario
     pueda corregirlos antes de confirmar.
   - Dejar vacíos los campos que no se puedan leer. Si falla el OCR,
     conservar la imagen y permitir el ingreso manual.
   - permitir ingresar ambiente de la prueba y usuario logeado de la prueba 
   

3. Organizar evidencias de QA
   - Permitir registrar proyecto, ciclo de pruebas, ID de caso
     (por ejemplo, TC-002), código de variante (por ejemplo, P04-A),
     resultado y observaciones.
   - Permitir asociar varias evidencias a una misma ejecución, como
     la boleta de venta y su comprobante de devolución.
   - Permitir guardar una evidencia pendiente de revisión y editarla
     posteriormente.
   - Ofrecer una bandeja para buscar por folio y filtrar por proyecto,
     ciclo, caso, resultado, fecha o tipo de documento.

4. Generar reportes
   - Permitir seleccionar evidencias o exportar los resultados filtrados.
   - En Excel (.xlsx), generar una fila por evidencia con el ID del caso,
     código de variante, datos del documento, resultado y observaciones.
     Incluir un enlace a la evidencia con el mismo control de acceso.
   - En Word (.docx), agrupar por caso de prueba e insertar las imágenes
     dentro del documento junto con sus datos y observaciones, de modo
     que se puedan revisar sin conexión.
   - Permitir elegir si el reporte se agrupa por caso, tipo de documento
     o fecha.

5. Guardar y proteger la información
   - Usar almacenamiento persistente para que las evidencias se puedan
     consultar desde distintos dispositivos.
   - Requerir inicio de sesión y restringir el acceso a las imágenes.
   - Evitar guardar números completos de tarjetas en los datos extraídos
     y permitir ocultar datos sensibles en las imágenes exportadas.
   - Implementar cifrado de datos sensibles en la base de datos y en tránsito.
   - Registrar todas las acciones de los usuarios para auditoría.
   - Implementar un sistema de roles y permisos para controlar el acceso a
     diferentes funcionalidades según el tipo de usuario.
   - Implemetar login   

Entrega
Implementa el flujo completo con datos de ejemplo, instrucciones para
ejecutarlo y una versión que pueda probarse desde un celular. Si falta
definir el proveedor de OCR o el alojamiento, propón una opción inicial,
explica sus costos y supuestos, y deja documentada la configuración.
tengo actualmente una base de datos mysql, quiero que sea una aplicación backend  y un front end apartes pero mientras en el mismo repositorio ,quiero que lo pueda probar localmente y luego desplegarlo en un servidor con HTTPS.
quiero que me ayudes a definir la arquitectura de la aplicación, el stack tecnológico y los pasos para implementarla. Además, necesito que me indiques cómo manejar la autenticación de usuarios y la seguridad de los datos sensibles.

Criterio de aceptación
Desde un celular puedo fotografiar una boleta, corregir el folio extraído
y asociarla al caso TC-002, variante P04-A. Después puedo iniciar sesión
desde un computador, encontrar la evidencia y exportarla a Excel y Word.
El Word incluye la imagen. Si la foto está borrosa o la cámara no está
disponible, puedo guardar la evidencia mediante carga y edición manual.

Adicionales , quiero una interfaz de usuario intuitiva y amigable, con un diseño responsive que se adapte a diferentes tamaños de pantalla. Además, me gustaría que la aplicación tenga un sistema de notificaciones para informar al usuario sobre el estado de sus evidencias y reportes. quiero un diseño minimalista y moderno, con colores suaves y tipografía legible. También quiero que la aplicación tenga un sistema de búsqueda avanzada para facilitar la localización de evidencias y reportes. quiero que la aplicación tenga un sistema de roles y permisos para controlar el acceso a diferentes funcionalidades según el tipo de usuario. Además, quiero que la aplicación tenga un sistema de auditoría para registrar todas las acciones realizadas por los usuarios, incluyendo la creación, edición y eliminación de evidencias y reportes.
