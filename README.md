# EviTest

Aplicación web para registrar evidencias de pruebas POS desde un navegador, revisar los datos de documentos y descargar reportes QA.

## Ejecutar la demo

Requisitos: Docker con Compose y el puerto local 8787 disponible. Si ya existe un archivo `.env`, conserva su clave `DATA_KEY`.

```sh
cp -n .env.example .env
# Genera la clave y copia la salida al campo DATA_KEY de .env.
openssl rand -hex 32
docker compose --profile demo-db up --build -d
docker compose logs -f api
```

Abre [http://localhost:8787](http://localhost:8787). Datos de acceso de la demo:

| Campo | Valor |
| --- | --- |
| Correo | `admin@evitest.test` |
| Contraseña | `EvitestDemo2026!` |

La carga inicial agrega una venta con débito y su nota de crédito al proyecto **POS Retail**, ciclo **Regresión POS**, caso **TC-002**, variante **P04-A**, ejecución **1**. La demo usa un volumen MySQL persistente. `docker compose --profile demo-db stop` detiene los servicios conservando los datos. El archivo `.env` contiene secretos y se mantiene fuera de Git.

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
3. Abre exactamente la URL HTTPS configurada en ambos dispositivos. Si el equipo está gestionado y no admite una CA local, usa el despliegue con DNS público descrito más abajo. Para probar solo la carga en una red privada con datos ficticios, puedes usar `SITE_ADDRESS=:80`, `HTTP_PORT=8787` y `PUBLIC_ORIGIN=http://192.168.1.50:8787`. El permiso de cámara web depende de un contexto seguro y un certificado confiable. [HTTPS automático de Caddy](https://caddyserver.com/docs/automatic-https)
4. En el celular, inicia sesión y elige **Nueva evidencia → Usar cámara**. Toma la foto o elige **Subir imagen**. Puedes repetir la foto, rotarla, recortarla y ajustar brillo y contraste. Ejecuta **Leer texto con OCR** y corrige el folio. Introduce un nombre, proyecto, ciclo, caso `TC-002`, variante `P04-A`, y guarda como pendiente o confirmada. Usa el número de ejecución **1** para asociarla con los datos de ejemplo.
5. En el computador, inicia sesión con el mismo usuario, busca el folio corregido y selecciona la evidencia. Exporta a Excel y luego a Word. En Word selecciona **Incluir imágenes revisadas**, o marca al menos una zona sensible en cada imagen que quieras incluir con la opción predeterminada. Abre el DOCX sin conexión y verifica la imagen. En Excel, **Abrir evidencia** te lleva a una vista que requiere sesión.
6. Repite con una foto borrosa o cámara bloqueada. Puedes subir un JPG, PNG o WebP y editar los campos manualmente. La bandeja permite reabrir pendientes y el elemento **Editar desde el original** permite volver a ajustar la foto.

## Plantillas OCR

1. Como administrador, abre **Plantillas OCR → Nueva plantilla** y selecciona **Boleta** o **Nota de crédito**.
2. Sube una foto de prueba. Puedes rotarla y usar **Recortar y ajustar** para quitar bordes o ajustar el brillo y el contraste. Aplica estos ajustes antes de marcar los recuadros. Para los campos de posición fija, selecciona **Recuadro en la imagen** y arrastra sobre el valor. En las evidencias, recorta y orienta el documento de forma similar. Para campos que cambian de posición, selecciona **Etiqueta en el texto** y escribe el texto que precede al valor, como `TOTAL A PAGAR`. Para folios, fechas, horas y totales, el valor puede aparecer a la derecha o en la línea siguiente.
   Para folios, fechas, horas y totales también puedes elegir **Posición relativa a una etiqueta**. Configura hasta cinco etiquetas separadas por `|`, dónde está el valor y en qué zona de la foto buscar la etiqueta. Puedes editar una plantilla existente.
3. Usa **Probar OCR** para ver el recorte, la lectura y el valor sugerido. La lectura por posición resalta la etiqueta y el valor sobre la foto. Puedes guardar la plantilla como borrador o marcarla disponible para el OCR de evidencias. La foto de referencia se guarda cifrada junto con los ajustes y reaparece al editar la plantilla.
4. Al revisar una evidencia, selecciona la plantilla activa en los controles de imagen. Revisa los valores propuestos antes de confirmar. Si falla un recuadro y hay una única lectura general válida para ese campo, se presenta como sugerencia para revisar. Si la foto tiene otro formato, puedes elegir **Lectura general**.

El Editor QA puede consultar y usar las plantillas activas. El administrador puede crear, editar y eliminar plantillas y eliminar evidencias.

En una instalación existente con `DB_INIT=0`, aplica la creación de las tablas `qa_ocr_templates` y `qa_ocr_template_images` de `backend/schema.sql` con el usuario de migraciones. Concede al usuario de la aplicación permisos `SELECT`, `INSERT` y `UPDATE` sobre ambas tablas y `DELETE` sobre `qa_ocr_templates`.

## Stack y arquitectura

| Capa | Implementación |
| --- | --- |
| Frontend | HTML, CSS y JavaScript sin compilación en `frontend/`. Cámara, edición en Canvas y vista responsive. |
| Backend | Node.js 24 LTS y Express en `backend/`. API JSON y cargas multipart, validación de imágenes con Sharp. |
| Persistencia | MySQL 8 con sesión, evidencias, archivos de reporte, notificaciones y auditoría. Las tablas tienen prefijo `qa_`. |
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

Define `DB_TLS_CA_FILE=/run/certs/mysql-ca.pem` en `.env`. Caddy termina el TLS del navegador y se comunica con la API por la red privada de Compose. Solo Caddy publica puertos en el equipo anfitrión.

Para desarrollo sin Caddy, instala Node.js 24, ejecuta `npm ci`, conecta el MySQL local con `DB_HOST=127.0.0.1` y ejecuta `npm run dev`. Express sirve el frontend local y la API en el mismo puerto. Instala Tesseract y el idioma español para habilitar OCR fuera del contenedor. Valida la sintaxis con `npm run check`.

## Autenticación, permisos y datos sensibles

- Las contraseñas usan scrypt con sal. Las sesiones duran 12 horas. MySQL guarda el hash del token y el navegador recibe una cookie HttpOnly, SameSite Strict y Secure en HTTPS. Las rutas de escritura comprueban el origen y el login está limitado por IP.
- El ámbito inicial es **un equipo QA**. Todas las cuentas activas con acceso de lectura pueden consultar las evidencias y descargar reportes del equipo. Administrador: gestiona usuarios, elimina registros y consulta auditoría. Editor: captura, edita, confirma y genera o renombra reportes. Lector: consulta y descarga. Deshabilitar una cuenta o modificar su contraseña o rol revoca sus sesiones.
- Los datos del documento, las observaciones, las imágenes y los archivos exportados se cifran con AES-256-GCM antes de persistir. Proyecto, ciclo, caso, variante, tipo, fecha, estado, resultado y nombres de reportes se usan como metadatos de búsqueda. Usa identificadores QA sin datos personales en esos campos. Conserva `DATA_KEY` fuera de la base y del repositorio. Perderla hace irrecuperables los archivos cifrados.
- El servidor descarta el texto OCR después de sugerir los campos y oculta secuencias de 13 o más dígitos, incluso con separadores comunes, en los campos y el texto OCR visible. Las máscaras son manuales y se aplican al generar Word. La opción predeterminada omite imágenes sin máscaras. Revisa la foto y los datos antes de exportar. Considera los archivos descargados como copias sensibles fuera del control de acceso de la aplicación.
- La auditoría registra accesos, búsquedas, consultas de imágenes, login y cierre de sesión, OCR, cambios de evidencias, reportes y usuarios. La actividad de negocio se registra en la misma transacción que las escrituras exitosas. La consulta periódica de notificaciones queda excluida del registro para evitar ruido.
- La búsqueda parcial de folio y otros campos cifrados descifra en memoria el conjunto devuelto por los filtros SQL. Los reportes admiten hasta 100 evidencias y 28 MiB por archivo. Esta configuración apunta a un piloto con poco volumen y una instancia API. Para crecer, evalúa índices de búsqueda compatibles con cifrado, almacenamiento privado de objetos, una cola de reportes y una política de retención por proyecto.

## Costos y supuestos iniciales

Tesseract se ejecuta en el servidor y no cobra por imagen ni envía documentos a una API de OCR. Presupuesta CPU para el procesamiento y revisión humana para fotos borrosas, tipografías difíciles o formatos POS nuevos. [Documentación de Tesseract](https://tesseract-ocr.github.io/tessdoc/)

Si ya tienes un servidor con HTTPS y MySQL, puedes usarlo. Para un piloto con MySQL externo, un ejemplo es una VM Linux con 2 GiB de RAM desde **USD 12 al mes**. Una VM con 4 GiB desde **USD 24 al mes** da más margen si MySQL se aloja junto a la API. Las cifras son de referencia, sin dominio, copias, impuestos ni costos de tu base existente. [Precios de DigitalOcean](https://www.digitalocean.com/pricing/droplets)

## Pruebas automatizadas

- `npm test` ejecuta las pruebas unitarias de extracción OCR, validación de imágenes, máscaras de privacidad y contenido de reportes. Requiere Node.js 24 y las dependencias instaladas con `npm ci`.
- `npm run test:coverage` mide líneas, ramas y funciones de `backend/documents.js` durante las pruebas unitarias.
- `npm run test:functional` comprueba la API con MySQL y Tesseract reales en Docker Compose. Cubre el OCR por zonas y etiquetas, las fotos de referencia, los permisos, el flujo de evidencias, las descargas de reportes y la administración de cuentas. También ejecuta Chromium sin interfaz gráfica para comprobar el formulario de creación de usuarios y las vistas de Administrador, Editor QA y Lector. Usa una base temporal aislada y retira sus contenedores al terminar.

## Chequeos de seguridad

- `npm run security:deps` consulta los avisos conocidos de npm para las dependencias directas y transitivas del archivo de bloqueo. Falla ante hallazgos de severidad moderada, alta o crítica.
- `npm run security:code` usa Semgrep Community Edition con las reglas de JavaScript para revisar `backend/` y `frontend/`. Requiere Docker y acceso al registro de reglas. Los directorios se montan en modo de solo lectura y el comando falla si encuentra hallazgos que revisar.
- `npm run security` ejecuta ambos chequeos. La detección de avisos de npm cubre paquetes JavaScript. Los componentes del sistema de las imágenes Docker requieren un escaneo de imágenes.

## Integración continua en GitHub

GitHub Actions ejecuta el workflow [CI](.github/workflows/ci.yml) en cada push, pull request y ejecución manual. Los cuatro trabajos verifican sintaxis y cobertura unitaria, pruebas funcionales con Docker y Chromium, dependencias y análisis estático con Semgrep, y secretos en el historial Git. Gitleaks oculta los valores encontrados en el registro. El workflow usa permisos de lectura y las pruebas funcionales usan una base de datos temporal con credenciales de prueba.
