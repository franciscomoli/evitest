# EviTest

Aplicación web para registrar evidencias de pruebas POS desde un navegador, revisar los datos de documentos y descargar reportes QA.

## Continuidad del desarrollo

Para recuperar el contexto del producto en una conversación o sesión nueva, comienza por [AGENTS.md](AGENTS.md), [CONTEXT.md](CONTEXT.md), [docs/DEVELOPMENT_CONTEXT.md](docs/DEVELOPMENT_CONTEXT.md) y [docs/DECISIONS.md](docs/DECISIONS.md). `CONTEXT.md` es el mapa de continuidad; los documentos bajo `docs/` contienen el contexto y las decisiones de producto. El código, el esquema, las migraciones y las pruebas siguen siendo la fuente de verdad. El historial detallado se conserva en los commits (`git log --oneline --decorate`).

Al iniciar una conversación nueva, abre este repositorio y pide: **“Lee `AGENTS.md`, `CONTEXT.md`, `docs/DEVELOPMENT_CONTEXT.md` y `docs/DECISIONS.md`; revisa la rama, el estado y los commits recientes, y resume el contexto vigente antes de modificar nada.”** Después indica el cambio concreto y el entorno (local, QA o iOS). Cuando una regla de producto cambie, solicita actualizar el registro de decisiones junto con la implementación. El repositorio conserva un resumen mantenible y el historial del código; no es una copia literal de cada mensaje de ChatGPT.

## Levantar el backend y el frontend en local

Requisitos: Docker con Compose y el puerto local 8787 disponible. Si ya existe un archivo `.env`, conserva su clave `DATA_KEY`.

Desde la raíz del repositorio:

1. Si todavía no tienes `.env`, ejecuta `cp -n .env.example .env`. Si `DATA_KEY` está vacía, ejecuta `openssl rand -hex 32` y pega el resultado en ese campo.
2. Levanta MySQL y espera a que esté listo.

   ```sh
   docker compose --profile demo-db up -d --wait db
   ```

3. Levanta el backend (`api`).

   ```sh
   docker compose up --build -d --wait api
   ```

4. Levanta el frontend (`web`). Caddy (servidor ) sirve la web y reenvía `/api` al backend.

   ```sh
   docker compose up --build -d --wait web
   ```

5. Abre [http://localhost:8787](http://localhost:8787) con la configuración de ejemplo. Comprueba la conexión a MySQL con `curl -fsS http://localhost:8787/api/health`. Para ver los logs, ejecuta `docker compose logs -f api web`.

Para levantar los tres servicios en un solo comando, ejecuta `docker compose --profile demo-db up --build -d --wait`.

Credenciales de la demo

| Campo | Valor |
| --- | --- |
| Correo | `admin@evitest.test` |
| Contraseña | `EvitestDemo2026!` |


La carga inicial agrega una venta con débito y su nota de crédito al proyecto **POS Retail**, ciclo **Regresión POS**, caso **TC-002**, variante **P04-A**, ejecución **1**. La demo usa un volumen MySQL persistente. `docker compose --profile demo-db stop` detiene los servicios conservando los datos. El archivo `.env` contiene secretos y se mantiene fuera de Git.

## Levantar un túnel HTTPS temporal

Usa el túnel con datos ficticios de la demo. La URL es pública mientras el túnel esté abierto. [Documentación de Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

1. En macOS, instala `cloudflared` con `brew install cloudflared`. [Instalación en otros sistemas](https://developers.cloudflare.com/tunnel/downloads/)
2. Con el backend y el frontend arriba, abre otra terminal y ejecuta:

   ```sh
   cloudflared tunnel --url http://127.0.0.1:8787
   ```

3. Copia la URL HTTPS que imprime `cloudflared` y úsala como `PUBLIC_ORIGIN` en `.env`. Mantén `SITE_ADDRESS=:80` para que Caddy siga recibiendo HTTP local. Recrea el backend para aplicar el cambio.

   ```sh
   docker compose up -d --wait api
   ```

4. Abre la URL HTTPS del túnel desde el celular o el computador e inicia sesión. Usa esa misma URL para comprobar `/api/health`.
5. Para cerrar el túnel, presiona **Ctrl+C** en la terminal de `cloudflared`. Restaura `PUBLIC_ORIGIN=http://localhost:8787` y vuelve a ejecutar `docker compose up -d --wait api` para iniciar sesión en local. Cada túnel nuevo genera otra URL.

## Alternar entre MySQL local y QA en Hostinger

| Entorno | Archivo con credenciales | Iniciar | Detener |
| --- | --- | --- | --- |
| Local con MySQL en Docker | `.env` | `docker compose --profile demo-db up --build -d --wait` | `docker compose --profile demo-db stop` |
| QA con base en Hostinger | `.env.qa` | `docker compose --env-file .env.qa up --build -d --wait` | `docker compose --env-file .env.qa stop` |

1. Si todavía no tienes `.env.qa`, cópialo de [`.env.qa.example`](.env.qa.example) con `cp -n .env.qa.example .env.qa`. Completa `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD` con los datos de hPanel. Usa comillas simples para contraseñas con `$` o `#`. Ambos archivos de credenciales están excluidos de Git.
2. En hPanel, abre la base y agrega la IP pública de tu conexión en **Conexiones externas → Permitir IP**. Usa el hostname que muestra ese cuadro y el puerto de la conexión, normalmente 3306. QA trae `DB_TLS=1` para verificar el certificado del servidor. Si la base usa una CA propia, móntala en la API y configura `DB_TLS_CA_FILE` como en la sección de despliegue. [Acceso remoto a MySQL en Hostinger](https://www.hostinger.com/support/1583546-how-to-set-up-remote-mysql-access-in-hostinger/)
3. Para una base QA nueva, importa primero [backend/schema.sql](backend/schema.sql) en phpMyAdmin, genera un `DATA_KEY` con `openssl rand -hex 32` y configura `ADMIN_EMAIL` y `ADMIN_PASSWORD` para crear el primer administrador. QA usa `DB_INIT=0` y `DEMO_MODE=0`. Si la base ya contiene datos cifrados de EviTest, usa su `DATA_KEY` original.
4. Inicia QA y abre [http://localhost:8788](http://localhost:8788). El proyecto `evitest-qa` usa un puerto distinto del entorno local, conserva sus contenedores separados y se conecta directamente a Hostinger. Cambiar de entorno selecciona otra base. Copiar evidencias, usuarios y plantillas requiere una migración aparte.

### Importar los usuarios locales en phpMyAdmin

Si tienes un archivo SQL combinado de EviTest con el esquema y los usuarios, selecciona la base QA en phpMyAdmin y abre **Importar**. El archivo crea las tablas y agrega las cuentas que falten. Conserva el ID, correo, rol, estado y hash de la contraseña de cada cuenta local. Las cuentas existentes en QA se conservan en caso de coincidencia de ID o correo. La importación solo incluye usuarios, por lo que cada cuenta debe iniciar una sesión nueva.

El SQL combinado contiene hashes de contraseñas. Guárdalo en `private-exports/`, que está excluido de Git y del contexto de compilación de Docker. Compártelo solo con quien administra la base. Los usuarios importados pueden usar sus contraseñas locales. Configura aparte `DATA_KEY` para que EviTest pueda cifrar y leer los datos de esa base.

Los planes Web y Cloud de Hostinger usan MariaDB. La aplicación contempla sus diferencias con MySQL al leer columnas JSON y guardar fotos de referencia de las plantillas. [Motor de base de datos de Hostinger](https://www.hostinger.com/support/1583226-which-database-management-system-is-used-at-hostinger/)

## Probar desde celular y computador

En la misma Wi-Fi, usa HTTPS para habilitar la vista en vivo y la cámara trasera. Cambia estas variables en `.env` con la IP LAN de tu equipo. El ejemplo usa `192.168.1.50`.

```dotenv
SITE_ADDRESS=https://192.168.1.50
PUBLIC_ORIGIN=https://192.168.1.50
BIND_ADDRESS=0.0.0.0
HTTP_PORT=80
HTTPS_PORT=443
```

1. Ejecuta nuevamente `docker compose --profile demo-db up -d`. Permite conexiones locales al puerto 443 en el firewall si hace falta.
2. Caddy genera una CA local. Exporta **solo el certificado raíz público** con `docker compose cp web:/data/caddy/pki/authorities/local/root.crt ./evitest-local-ca.crt`. Instálalo y confía en él en los dispositivos de prueba. En iOS, después de instalar el perfil, activa la confianza total en Ajustes → General → Información → Ajustes de confianza de certificados. En Android, la opción suele estar en Seguridad → Instalar certificado → Certificado de CA. La ubicación depende del fabricante y las políticas del dispositivo. Retira la CA de los dispositivos al terminar.
3. Abre exactamente la URL HTTPS configurada en ambos dispositivos. Si el equipo está gestionado y no admite una CA local, usa el despliegue con DNS público descrito más abajo. Para probar solo la carga en una red privada con datos ficticios, puedes usar `SITE_ADDRESS=:80`, `BIND_ADDRESS=192.168.1.50`, `HTTP_PORT=8787` y `PUBLIC_ORIGIN=http://192.168.1.50:8787`. Sustituye la IP por la de tu equipo y permite el puerto en el firewall si hace falta. El permiso de cámara web depende de un contexto seguro y un certificado confiable. [HTTPS automático de Caddy](https://caddyserver.com/docs/automatic-https)
4. En el celular, inicia sesión en la web y elige **Nueva evidencia**. Selecciona el proyecto **POS Retail**, el laboratorio **Regresión POS** y el caso **TC-002**, variante **P04-A**. Puedes crear un caso nuevo en el laboratorio seleccionado. Toma la foto con **Usar cámara** o elige **Subir fotos**. En computador también puedes copiar una captura y pegarla con Ctrl+V/Cmd+V dentro del editor. Cada evidencia admite hasta cinco imágenes; las fotos añadidas se guardan en el mismo registro. Ejecuta **Leer texto con OCR**, revisa los campos y guarda como pendiente o confirmada. Usa el número de ejecución **1** para asociarla a los datos de ejemplo.
5. En el computador, inicia sesión con el mismo usuario, busca el folio corregido y selecciona la evidencia. Exporta a Excel y luego a Word. En Word selecciona **Incluir imágenes revisadas**, o marca al menos una zona sensible en cada imagen que quieras incluir con la opción predeterminada. Abre el DOCX sin conexión y verifica la imagen. En Excel, **Abrir evidencia** te lleva a una vista que requiere sesión.
6. Repite con una foto borrosa o cámara bloqueada. Puedes subir un JPG, PNG o WebP y editar los campos manualmente. La bandeja permite reabrir pendientes y el elemento **Editar desde el original** permite volver a ajustar la foto.

## Avance en matrices de prueba

En la matriz puedes editar la variante de un caso aunque tenga evidencias. Si la combinación ID de caso + variante no existe en otro caso del laboratorio, el cambio se aplica a todas sus evidencias vinculadas y a las ejecuciones agrupadas. Las evidencias también permiten editar su variante por separado; las nuevas heredan la variante actual del caso. El mismo ID puede existir en otros laboratorios.

En **Funcionales → Matrices de prueba por proyecto**, cada laboratorio muestra el total de casos y sus contadores de avance. El conteo usa el resultado y el estado de revisión de las evidencias vinculadas al proyecto, ciclo, caso y variante. Una evidencia fallida marca el caso como **Fallido**. Un caso con evidencias queda **Aprobado** cuando todas tienen resultado **Aprobado** y revisión **Confirmada**. Los demás casos quedan **Pendientes**, incluidos los que aún no tienen evidencias.

En la **Matriz de prueba** de cada laboratorio, la columna **Estado** muestra el indicador de cada caso con la misma regla.

Los casos con evidencias muestran **Ver evidencias** y su cantidad en la matriz y en el modal que se abre al pulsar el nombre del caso. El botón abre la bandeja filtrada por ese caso.

Usa **Editar laboratorio** para cambiar su nombre o **Renombrar proyecto** para cambiar el nombre del proyecto en todos sus laboratorios. Cada laboratorio mantiene su ID y su nombre es único dentro del proyecto. Los casos, las ejecuciones, las evidencias y sus imágenes conservan sus vínculos. Los archivos de reporte ya generados conservan los nombres de la fecha de exportación.

En el **Dashboard**, seleccionar **Proyecto** muestra todas sus ejecuciones y casos de matrices. Si eliges también un **Laboratorio**, la lista y los contadores se limitan a ese laboratorio. Las fechas filtran las evidencias.

La migración `003-execution-labs` vincula las ejecuciones existentes con sus laboratorios. Con `DB_INIT=1` se aplica al iniciar la API. En instalaciones con `DB_INIT=0`, ejecuta `node backend/migrate.js` con las variables de conexión del usuario de migraciones antes de actualizar la API.

## Integración con Jira

Configura en cada laboratorio la URL del proyecto o tablero Jira. Al pulsar **Enviar a Jira**, EviTest crea una tarea estándar para el caso y adjunta sus evidencias actuales. Si el caso está **Aprobado**, EviTest aplica una transición disponible del flujo Jira al estado **Realizado**. Los casos ya vinculados que se aprueben después habilitan **Marcar Realizado en Jira**. Si luego registras otra evidencia para ese caso, el botón **Actualizar Jira** vuelve a habilitarse y conserva la tarea existente, actualiza la descripción del caso y agrega las evidencias nuevas. Si el envío o la transición falla, puedes reintentarlo desde el mismo botón; no crea otra tarea ni duplica adjuntos que Jira ya recibió.

Las migraciones `015-jira-evidence-sync` y `017-jira-completion-status` registran las evidencias sincronizadas y el estado Jira aplicado. Para instalaciones con `DB_INIT=0`, ejecuta `node backend/migrate.js` antes de actualizar la API.

Al registrar o editar una evidencia web, puedes seleccionar **Loyalty members view** o **transaction amount view** e ingresar un **Member ID** opcional con formato RUT o FIDO seguido de dígitos. El campo se guarda cifrado con los datos del documento.

## Pruebas no funcionales

Cada prueba no funcional de un proyecto tiene una ejecución y usa **k6**. Al crearla, puedes seleccionar un proyecto existente o crear uno nuevo y asignarlo a un team; sus miembros son quienes podrán verlo. El mismo catálogo de proyectos se usa en Funcionales y No Funcionales. La prueba nace **Pendiente** y se puede cerrar una vez como **Ejecutado** o **Fallado**. Abre la prueba por su nombre para ver el estado, editar sus observaciones o adjuntar un reporte HTML si aún no tiene uno. Desde la lista y el detalle puedes ver el reporte o descargar el archivo original.

La migración `004-non-functional-detail` agrega la herramienta y las observaciones. Los resultados anteriores **Aprobado** y **Fallido** se convierten en **Ejecutado** y **Fallado**, respectivamente. Los registros bloqueados quedan pendientes.

## Plantillas OCR

Al pulsar **Nueva plantilla**, elige **Tipo 1 · Manual** para configurar zonas, etiquetas o posiciones, **Tipo 2 · Desde texto** para asignar campos desde el OCR o **Tipo 3 · Regex** para extraer valores con una expresión regular por campo.

En el **Tipo 3**, selecciona el campo y asigna un patrón sin barras delimitadoras. Por ejemplo, `^TOTAL[ \t]*\$[ \t]*(?<valor>[\d.]+)` extrae el monto de una línea que empieza con TOTAL. Se usa el grupo `valor`, el primer grupo capturado o, si no hay grupos, la coincidencia completa. Pulsa **Obtener texto con OCR**, ajusta la vista previa si hace falta y usa **Probar mapeo**. En una evidencia, lee el texto, selecciona la plantilla activa y pulsa **Aplicar plantilla**. El Tipo 2 y el Tipo 3 usan la vista previa del texto en la web y en iOS.

En el **Tipo 2**, pulsa **Obtener texto con OCR**, selecciona un valor completo en una línea, elige el campo y pulsa **Asignar selección**. La plantilla usa el texto cercano como referencia para extraer el valor de otros documentos. Si el valor está solo en su línea, usa la etiqueta de la línea anterior. Pulsa **Probar mapeo** para revisar las sugerencias antes de guardar.

Si fecha y hora aparecen en columnas bajo un encabezado como **FECHA HORA**, selecciona cada valor por separado. La plantilla usa la columna correspondiente. Las fechas de dos dígitos se interpretan en el siglo XXI. Una hora con un colon inicial, como `:15:03`, queda marcada para revisión.

En el **Tipo 2** también puedes elegir un campo, escribir **Palabras clave** y pulsar **Asignar palabras clave**. Por ejemplo, asigna `FECHA HORA` a Fecha y Hora, y `TOTAL A PAGAR | TOTAL` a Total. Las alternativas se prueban en orden y el OCR busca el formato del campo junto a la etiqueta o debajo de ella.

1. Como administrador, abre **Plantillas OCR** y elige **Nueva plantilla** o **Editar**. Selecciona **Boleta** o **Nota de crédito**.
2. Sube una foto de prueba. Usa la rotación y **Recortar y ajustar** para recortar bordes y ajustar brillo y contraste antes de marcar zonas. Al editar una plantilla, la foto guardada reaparece con sus ajustes. Las plantillas guardadas antes de que existiera esta función necesitan que vuelvas a subir la foto una vez.
3. Configura el método de cada campo con la tabla de abajo. Puedes combinar métodos en una misma plantilla.
4. Pulsa **Probar OCR** y revisa los valores antes de guardar. Para la lectura por posición, la foto muestra un borde punteado sobre la etiqueta y continuo sobre el valor elegido. La plantilla se puede guardar como borrador o activar para usarla en evidencias.
5. En la evidencia, selecciona la plantilla activa en los controles de imagen. Puedes elegir **Lectura general** si la foto corresponde a otro formato. Revisa las sugerencias antes de confirmar.

| Método | Cuándo usarlo | Cómo configurarlo |
| --- | --- | --- |
| **Recuadro en la imagen** | El valor ocupa un lugar fijo y el encuadre es similar entre fotos. | Arrastra sobre el valor. Si falla el recuadro, se puede sugerir una lectura general única y válida, marcada para revisión. |
| **Etiqueta en el texto** | El valor acompaña de forma consistente a una etiqueta. | Escribe el texto, como `TOTAL A PAGAR`. Para folios, fechas, horas y totales, el valor puede estar en la misma línea o en la siguiente. |
| **Posición relativa a una etiqueta** | Cambia el encuadre o el texto se imprime en columnas. | Configura hasta cinco etiquetas separadas por `\|`, elige si el valor está a la derecha o debajo e indica la zona de búsqueda. Se aplica a folios, fechas, horas y totales. |

Por ejemplo, para una boleta puedes buscar el **Folio** con `FOLIO | N° BOLETA` en el **Encabezado**, a la derecha de la etiqueta. Para **Total**, prueba `TOTAL A PAGAR | TOTAL VENTA` y elige la dirección según cómo lo imprima tu POS. Los candidatos ambiguos quedan sin sugerencia y las lecturas de baja confianza se marcan para revisión.

El administrador puede crear, editar, activar y eliminar plantillas. La eliminación pide confirmación, borra la foto de referencia asociada y queda en auditoría. El Editor QA puede consultar y usar las plantillas activas desde las evidencias. La foto de referencia se guarda cifrada.

En **Editar plantilla OCR**, selecciona **Activa** o **Borrador** en el campo **Estado**, junto al tipo de documento, y pulsa **Guardar plantilla**. También puedes usar **Activar** o **Desactivar** desde la lista. Las plantillas activas quedan disponibles en la web y en iOS. **Mejorar contraste para OCR** está activado por defecto. Puedes desactivarlo y repetir la lectura para comparar resultados. Ese ajuste se aplica solo al OCR y deja intacta la imagen guardada.

En una instalación existente con `DB_INIT=0`, aplica la creación de las tablas `qa_ocr_templates` y `qa_ocr_template_images` de `backend/schema.sql` con el usuario de migraciones. Concede al usuario de la aplicación permisos `SELECT`, `INSERT` y `UPDATE` sobre ambas tablas y `DELETE` sobre `qa_ocr_templates`.

## Stack y arquitectura

| Capa | Implementación |
| --- | --- |
| Frontend | HTML, CSS y JavaScript sin compilación en `frontend/`. Cámara, edición en Canvas y vista responsive. |
| Backend | Node.js 24 LTS y Express en `backend/`. API JSON y cargas multipart, validación de imágenes con Sharp. |
| Persistencia | MySQL 8 en local o MariaDB compatible en QA, con sesión, evidencias, archivos de reporte, notificaciones y auditoría. Las tablas tienen prefijo `qa_`. |
| OCR | Tesseract con modelo español en el contenedor API. Lectura bajo demanda y heurísticas POS. |
| Reportes | ExcelJS para XLSX y docx para DOCX. El enlace lleva a la aplicación y las imágenes de Word quedan incrustadas. |
| HTTPS | Caddy sirve el frontend y reenvía `/api` al backend. Comparten un origen y pueden ejecutarse como procesos o contenedores separados. |

En esta primera versión una ejecución se identifica por **proyecto + ciclo + caso + variante + código de ejecución**. El archivo original se conserva byte a byte y la evidencia ajustada se normaliza a JPEG. Los reportes son instantáneas, con renombrado y eliminación en su propia bandeja. Las notificaciones se conservan en la base y se actualizan desde la aplicación.

## Usar tu MySQL y desplegar con HTTPS

1. Crea una base dedicada y un usuario de aplicación. La base debe usar `utf8mb4`, zona horaria UTC y `max_allowed_packet` de al menos 64 MiB para las cargas cifradas. Aplica [backend/schema.sql](backend/schema.sql) con un usuario de migraciones y pon `DB_INIT=0` para que la aplicación use únicamente permisos de operación. Concede `SELECT`, `INSERT`, `UPDATE` y `DELETE` según las operaciones de cada tabla. Para `qa_audit` basta `SELECT` e `INSERT`.
2. Configura `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` y un `DATA_KEY` nuevo. Usa una red privada. Para MySQL externo configura TLS, monta la CA de MySQL como archivo de solo lectura en el contenedor API y apunta `DB_TLS_CA_FILE` a ese archivo. Usa como `DB_HOST` el nombre que figura en el certificado y configura el usuario MySQL con `REQUIRE SSL`. Si MySQL corre en tu computador, en Docker Desktop el host suele ser `host.docker.internal`.
3. Configura el dominio en DNS y abre 80 y 443. Define `NODE_ENV=production`, `DEMO_MODE=0`, `SITE_ADDRESS=qa.tudominio.cl`, `PUBLIC_ORIGIN=https://qa.tudominio.cl`, `BIND_ADDRESS=0.0.0.0`, `HTTP_PORT=80` y `HTTPS_PORT=443`. Usa una base limpia para producción.
4. Define `ADMIN_EMAIL` y `ADMIN_PASSWORD` para crear el administrador inicial con una contraseña única de al menos 12 caracteres. Arranca con `docker compose up --build -d`. Después del primer ingreso, retira esas dos variables y vuelve a crear el servicio API con `docker compose up -d api`. Caddy conserva sus certificados en el volumen `caddy_data`.
5. Crea las cuentas con sus roles desde **Usuarios** y repite la prueba de aceptación con una cuenta de editor. Configura copias de seguridad cifradas de MySQL, respaldos separados de `DATA_KEY`, restauración de prueba y monitoreo del espacio en disco.

Para montar la CA de MySQL en Docker, guarda el certificado público en `deploy/certs/mysql-ca.pem` y crea un archivo local `compose.override.yaml` con este contenido:

```yaml
services:
  api:
    volumes:
      - ./deploy/certs/mysql-ca.pem:/run/certs/mysql-ca.pem:ro
```

Define `DB_TLS_CA_FILE=/run/certs/mysql-ca.pem` en el archivo del entorno correspondiente (`.env` o `.env.qa`). Caddy termina el TLS del navegador y se comunica con la API por la red privada de Compose. Solo Caddy publica puertos en el equipo anfitrión.

Para desarrollo sin Caddy, instala Node.js 24, ejecuta `npm ci`, conecta el MySQL local con `DB_HOST=127.0.0.1` y ejecuta `npm run dev`. Express sirve el frontend local y la API en el mismo puerto. Instala Tesseract y el idioma español para habilitar OCR fuera del contenedor. Valida la sintaxis con `npm run check`.

## Autenticación, permisos y datos sensibles

- Los administradores ven **Online** en la barra superior. Cuenta una vez a cada usuario con actividad autenticada en los últimos 90 segundos y se actualiza con la consulta de notificaciones que la web ya realiza cada 30 segundos. La presencia se mantiene temporalmente en memoria, por instancia.
- Las contraseñas usan scrypt con sal. Las sesiones duran 12 horas. MySQL guarda el hash del token y el navegador recibe una cookie HttpOnly, SameSite Strict y Secure en HTTPS. Las rutas de escritura comprueban el origen y el login está limitado por IP.
- El ámbito inicial es **un equipo QA**. Todas las cuentas activas con acceso de lectura pueden consultar las evidencias y descargar reportes del equipo. Administrador: gestiona usuarios, elimina registros y consulta auditoría. Editor: captura, edita, confirma y genera o renombra reportes. Lector: consulta y descarga. Deshabilitar una cuenta o modificar su contraseña o rol revoca sus sesiones.
- Los datos del documento, las observaciones, las imágenes y los archivos exportados se cifran con AES-256-GCM antes de persistir. Proyecto, ciclo, caso, variante, tipo, fecha, estado, resultado y nombres de reportes se usan como metadatos de búsqueda. Usa identificadores QA sin datos personales en esos campos. Conserva `DATA_KEY` fuera de la base y del repositorio. Perderla hace irrecuperables los archivos cifrados.
- El servidor descarta el texto OCR después de sugerir los campos y oculta secuencias de 13 o más dígitos, incluso con separadores comunes, en los campos y el texto OCR visible. Las máscaras son manuales y se aplican al generar Word. La opción predeterminada omite imágenes sin máscaras. Revisa la foto y los datos antes de exportar. Considera los archivos descargados como copias sensibles fuera del control de acceso de la aplicación.
- La auditoría registra accesos, búsquedas, consultas de imágenes, login y cierre de sesión, OCR, cambios de evidencias, reportes y usuarios. La actividad de negocio se registra en la misma transacción que las escrituras exitosas. La consulta periódica de notificaciones queda excluida del registro para evitar ruido.
- La búsqueda parcial de folio y otros campos cifrados descifra en memoria el conjunto devuelto por los filtros SQL. Los reportes admiten hasta 100 evidencias y 28 MiB por archivo. Esta configuración apunta a un piloto con poco volumen y una instancia API. Para crecer, evalúa índices de búsqueda compatibles con cifrado, almacenamiento privado de objetos, una cola de reportes y una política de retención por proyecto.

## Paginación y preparación para mayor volumen

- Las evidencias se consultan por páginas SQL de 24 filas; el dashboard agrega métricas en MySQL y devuelve 24 ejecuciones. Reportes, auditoría, usuarios y registros de pruebas devuelven 50 filas por página. El cliente conserva la navegación y el API limita cada respuesta.
- Las búsquedas libres de evidencias siguen necesitando descifrar candidatos para preservar la búsqueda parcial sobre campos protegidos. Para limitar RAM y CPU, el API procesa como máximo 5.000 candidatos por búsqueda; al superar ese umbral solicita acotar con filtros avanzados. Los reportes limitan de forma similar sus candidatos y no generan más de 100 evidencias por archivo.
- La migración `006-high-volume-indexes` agrega índices para búsquedas por proyecto/ejecución y por laboratorio. Con `DB_INIT=1` se aplica al iniciar la API. En instalaciones con `DB_INIT=0`, aplica la migración con `node backend/migrate.js` antes de desplegar el backend.
- Estos cambios reducen el trabajo y la memoria por respuesta, pero no certifican la aplicación para cualquier nivel de demanda. Las imágenes y reportes siguen cifrados dentro de MySQL; para escalar almacenamiento, respaldos y lectura de imágenes conviene migrarlos a almacenamiento privado de objetos. La presencia Online y el límite de generación de reportes también siguen siendo por instancia, así que una instalación con varias API requiere un almacén compartido como Redis y pruebas de carga con el volumen esperado.

## Costos y supuestos iniciales

Tesseract se ejecuta en el servidor y no cobra por imagen ni envía documentos a una API de OCR. Presupuesta CPU para el procesamiento y revisión humana para fotos borrosas, tipografías difíciles o formatos POS nuevos. [Documentación de Tesseract](https://tesseract-ocr.github.io/tessdoc/)

Si ya tienes un servidor con HTTPS y MySQL, puedes usarlo. Para un piloto con MySQL externo, un ejemplo es una VM Linux con 2 GiB de RAM desde **USD 12 al mes**. Una VM con 4 GiB desde **USD 24 al mes** da más margen si MySQL se aloja junto a la API. Las cifras son de referencia, sin dominio, copias, impuestos ni costos de tu base existente. [Precios de DigitalOcean](https://www.digitalocean.com/pricing/droplets)

## Pruebas automatizadas

- `npm test` ejecuta las pruebas unitarias de extracción OCR, validación de imágenes, máscaras de privacidad, contenido de reportes y transiciones Jira al estado **Realizado**. Requiere Node.js 24 y las dependencias instaladas con `npm ci`.
- `npm run test:coverage` mide líneas, ramas y funciones de `backend/documents.js` durante las pruebas unitarias.
- `npm run test:api` levanta una base temporal independiente y ejecuta los flujos HTTP de login, creación de evidencias, laboratorios, casos y evidencias vinculadas. Con Jira mock verifica que un caso aprobado se cree en **Realizado**, que su variante figure en el resumen de la tarea y que evidencias nuevas se agreguen al mismo ticket. También verifica los seis filtros del Dashboard aplicados a calidad por función de negocio. Genera credenciales aleatorias y elimina los contenedores al terminar.
- `npm run test:functional` comprueba la API con MySQL, Tesseract y Jira mock en Docker Compose. Cubre el OCR, las fotos de referencia, permisos, flujo de evidencias, descargas, administración y envío/actualización Jira, incluidos el estado **Realizado** y la variante. También ejecuta Chromium sin interfaz gráfica para comprobar vistas y flujos de usuario, incluidos envío a Jira de un caso aprobado y actualización del mismo ticket al agregar evidencia. Usa una base temporal aislada y retira sus contenedores al terminar.
- `TEST_DB_IMAGE=mariadb:11.4 npm run test:functional` repite la suite funcional contra MariaDB para verificar compatibilidad con QA. El resultado de cobertura unitaria corresponde al módulo de documentos.

## Chequeos de seguridad

- `npm run security:deps` consulta los avisos conocidos de npm para las dependencias directas y transitivas del archivo de bloqueo. Falla ante hallazgos de severidad moderada, alta o crítica.
- `npm run security:code` usa Semgrep Community Edition con las reglas de JavaScript para revisar `backend/` y `frontend/`. Requiere Docker y acceso al registro de reglas. Los directorios se montan en modo de solo lectura y el comando falla si encuentra hallazgos que revisar.
- `npm run security` ejecuta ambos chequeos. La detección de avisos de npm cubre paquetes JavaScript. Los componentes del sistema de las imágenes Docker requieren un escaneo de imágenes.

## Integración continua en GitHub

GitHub Actions ejecuta el workflow [CI](.github/workflows/ci.yml) en cada push, pull request y ejecución manual. Los cinco trabajos verifican sintaxis y cobertura unitaria, flujos de API, pruebas funcionales con Docker y Chromium, dependencias y análisis estático con Semgrep, y secretos en el historial Git. Gitleaks oculta los valores encontrados en el registro. El workflow usa permisos de lectura y las suites API y funcional usan bases de datos temporales.

## Mantenimiento del README

Actualiza este README en el mismo cambio cuando se modifiquen comandos, variables de entorno, pasos de instalación o migración, permisos, flujos de usuario o verificaciones del pipeline. Usa valores de ejemplo para documentar credenciales y claves.
