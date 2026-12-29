# EviTest para iPhone

Después de tomar una foto se abre **Ajustar foto**. También puedes abrir el editor tocando una foto del borrador. Los filtros incluyen **Invertir colores**, **Sepia** y **Limpiar fondo**. Si guardas un filtro, la app envía la copia ajustada junto con la captura sin filtro. Para enviar ambas, la API debe estar actualizada.

Para completar datos, pulsa **Leer texto con OCR**. La vista previa requiere conexión al servidor y usa el mismo OCR que la web. **Mejorar contraste para OCR** está activado por defecto en ambos clientes. Puedes desactivarlo y repetir la lectura para comparar. Después selecciona una **Plantilla OCR** activa y pulsa **Aplicar plantilla**. El **Tipo 1** vuelve a leer la imagen con las reglas de la plantilla. El **Tipo 2** y el **Tipo 3 · Regex** usan el texto de la vista previa, incluidas tus correcciones. Cada foto conserva sus propios datos del documento dentro de la misma ejecución de prueba.

Para reutilizar una plantilla en capturas nuevas, selecciónala en **Ajustar foto** y pulsa **Usar como predeterminada**. La preferencia se guarda en el iPhone para tu cuenta y servidor. **Quitar preferencia** permite volver a elegirla en cada captura.

Los administradores pueden ver el contador **Online** en **Proto**. En **Números de SMS**, pega un teléfono y pulsa **Guardar y copiar**. EviTest conserva los últimos tres números en el llavero de ese iPhone. Para bloquear uno, abre la conversación en **Mensajes**, toca el remitente y elige **Bloquear contacto**.

App SwiftUI de captura para iOS 17 o posterior. Usa las cuentas de EviTest con rol Administrador, Editor QA o Lector. Puedes elegir un caso de una matriz o introducir los datos manualmente. Cada captura admite hasta cinco fotos y se guarda para revisión.

En **Perfil > Historial de cambios** se consultan las novedades por versión, con fecha e ID del commit cuando están registrados.

Con Push Notifications habilitado en la firma y `EVITEST_PUSH_ENABLED=YES`, la app solicita permiso al iniciar sesión y registra el token APNs asociado a la cuenta. Cuando cambia el estado agregado de un caso de matriz a **Aprobado**, **Fallido** o **Bloqueado**, el backend envía un push a las instalaciones iOS registradas de usuarios habilitados con acceso al proyecto. iOS puede silenciar o bloquear los avisos desde Ajustes.

## Instalar para pruebas

1. Abre `EviTestCapture.xcodeproj` en Xcode y selecciona el target **EviTestCapture**.
2. En **Signing & Capabilities**, selecciona tu equipo de firma. Si el identificador `cl.evitest.capture` ya está registrado por otro equipo, usa uno propio.
3. Conecta el iPhone, habilita el modo de desarrollador si se solicita y elige el dispositivo como destino. Pulsa **Run**.
4. Escribe la URL de EviTest que sea accesible desde el iPhone e inicia sesión. Debe corresponder con `PUBLIC_ORIGIN` del servidor. Si pruebas por Wi-Fi, usa la IP privada de la Mac y comprueba que Docker publique EviTest en esa dirección. Usa HTTPS para un servidor remoto.

El backend debe estar ejecutando esta versión. La migración `002-mobile-captures` se aplica al iniciar con `DB_INIT=1`. En un entorno con `DB_INIT=0`, sigue las instrucciones de [migraciones](../README.md#migraciones-de-la-base-de-datos).

### Configurar el proveedor APNs

La firma debe usar un equipo Apple Developer de pago: los equipos personales no permiten la capacidad APNs. En Xcode, activa **Push Notifications** y configura **Code Signing Entitlements** con `EviTestCapture/Debug.entitlements` para Debug y `EviTestCapture/Release.entitlements` para Release; cambia `EVITEST_PUSH_ENABLED` a `YES` en las configuraciones activadas. En Apple Developer, activa Push Notifications para el App ID `cl.evitest.capture` y crea una clave APNs de autenticación. Configura `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID=cl.evitest.capture` y `APNS_PRIVATE_KEY_PATH=/run/secrets/apns-auth-key.p8` en el entorno del backend. Guarda el `.p8` en `deploy/certs/apns-auth-key.p8` y móntalo con el archivo local, ignorado por Git, `compose.override.yaml`:

```yaml
services:
  api:
    volumes:
      - ./deploy/certs/apns-auth-key.p8:/run/secrets/apns-auth-key.p8:ro
```

No agregues la clave al repositorio ni la pongas en la app. Una compilación Debug usa APNs sandbox y una Release usa producción. Sin equipo compatible o credenciales APNs el resto de la app funciona, no solicita permiso de push y los cambios de estado no esperan a APNs.

## Captura y reintento

Elige un proyecto, uno de sus laboratorios y un caso de la matriz antes de enviar la evidencia. Si eres administrador o editor QA, puedes usar **Crear caso en este laboratorio** para registrarlo y seleccionarlo en la misma captura.

Inicia sesión con conexión. Mientras la sesión está abierta, puedes seguir tomando fotos durante un corte. La captura queda guardada en el iPhone por cuenta y servidor. Si se interrumpe el envío, usa **Reintentar envío** al recuperar la conexión. Si cerraste la app o expiró la sesión, vuelve a iniciar sesión con la misma cuenta para recuperar el borrador.

El servidor reconoce los reintentos de una misma captura y devuelve los IDs que ya registró. Las fotos se convierten a JPEG de hasta 1800 píxeles de lado mayor antes del envío.
