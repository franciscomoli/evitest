# EviTest para iPhone

Después de tomar una foto se abre **Ajustar foto**. También puedes abrir el editor tocando una foto del borrador. Los filtros incluyen **Invertir colores**, **Sepia** y **Limpiar fondo**. Si guardas un filtro, la app envía la copia ajustada junto con la captura sin filtro. Para enviar ambas, la API debe estar actualizada.

Para completar datos, pulsa **Leer texto con OCR**. La vista previa requiere conexión al servidor y usa el mismo OCR que la web. **Mejorar contraste para OCR** está activado por defecto en ambos clientes. Puedes desactivarlo y repetir la lectura para comparar. Después selecciona una **Plantilla OCR** activa y pulsa **Aplicar plantilla**. El **Tipo 1** vuelve a leer la imagen con las reglas de la plantilla. El **Tipo 2** y el **Tipo 3 · Regex** usan el texto de la vista previa, incluidas tus correcciones. Cada foto conserva sus propios datos del documento dentro de la misma ejecución de prueba.

Para reutilizar una plantilla en capturas nuevas, selecciónala en **Ajustar foto** y pulsa **Usar como predeterminada**. La preferencia se guarda en el iPhone para tu cuenta y servidor. **Quitar preferencia** permite volver a elegirla en cada captura.

Los administradores pueden ver el contador **Online** en **Proto**. En **Números de SMS**, pega un teléfono y pulsa **Guardar y copiar**. EviTest conserva los últimos tres números en el llavero de ese iPhone. Para bloquear uno, abre la conversación en **Mensajes**, toca el remitente y elige **Bloquear contacto**.

App SwiftUI de captura para iOS 17 o posterior. Usa las cuentas de EviTest con rol Administrador, Editor QA o Lector. Puedes elegir un caso de una matriz o introducir los datos manualmente. Cada captura admite hasta cinco fotos y se guarda para revisión.

## Instalar para pruebas

1. Abre `EviTestCapture.xcodeproj` en Xcode y selecciona el target **EviTestCapture**.
2. En **Signing & Capabilities**, selecciona tu equipo de firma. Si el identificador `cl.evitest.capture` ya está registrado por otro equipo, usa uno propio.
3. Conecta el iPhone, habilita el modo de desarrollador si se solicita y elige el dispositivo como destino. Pulsa **Run**.
4. Escribe la URL de EviTest que sea accesible desde el iPhone e inicia sesión. Debe corresponder con `PUBLIC_ORIGIN` del servidor. Si pruebas por Wi-Fi, usa la IP privada de la Mac y comprueba que Docker publique EviTest en esa dirección. Usa HTTPS para un servidor remoto.

El backend debe estar ejecutando esta versión. La migración `002-mobile-captures` se aplica al iniciar con `DB_INIT=1`. En un entorno con `DB_INIT=0`, sigue las instrucciones de [migraciones](../README.md#migraciones-de-la-base-de-datos).

## Captura y reintento

Elige un proyecto, uno de sus laboratorios y un caso de la matriz antes de enviar la evidencia. Si eres administrador o editor QA, puedes usar **Crear caso en este laboratorio** para registrarlo y seleccionarlo en la misma captura.

Inicia sesión con conexión. Mientras la sesión está abierta, puedes seguir tomando fotos durante un corte. La captura queda guardada en el iPhone por cuenta y servidor. Si se interrumpe el envío, usa **Reintentar envío** al recuperar la conexión. Si cerraste la app o expiró la sesión, vuelve a iniciar sesión con la misma cuenta para recuperar el borrador.

El servidor reconoce los reintentos de una misma captura y devuelve los IDs que ya registró. Las fotos se convierten a JPEG de hasta 1800 píxeles de lado mayor antes del envío.
