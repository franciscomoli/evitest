# EviTest para iPhone

App SwiftUI de captura para iOS 17 o posterior. Usa las cuentas de EviTest con rol Administrador, Editor QA o Lector. Puedes elegir un caso de una matriz o introducir los datos manualmente. Cada captura admite hasta cinco fotos y se guarda para revisión.

## Instalar para pruebas

1. Abre `EviTestCapture.xcodeproj` en Xcode y selecciona el target **EviTestCapture**.
2. En **Signing & Capabilities**, selecciona tu equipo de firma. Si el identificador `cl.evitest.capture` ya está registrado por otro equipo, usa uno propio.
3. Conecta el iPhone, habilita el modo de desarrollador si se solicita y elige el dispositivo como destino. Pulsa **Run**.
4. Escribe la URL de EviTest que sea accesible desde el iPhone e inicia sesión. Debe corresponder con `PUBLIC_ORIGIN` del servidor. Si pruebas por Wi-Fi, usa la IP privada de la Mac y comprueba que Docker publique EviTest en esa dirección. Usa HTTPS para un servidor remoto.

El backend debe estar ejecutando esta versión. La migración `002-mobile-captures` se aplica al iniciar con `DB_INIT=1`. En un entorno con `DB_INIT=0`, sigue las instrucciones de [migraciones](../README.md#migraciones-de-la-base-de-datos).

## Captura y reintento

Inicia sesión con conexión. Mientras la sesión está abierta, puedes seguir tomando fotos durante un corte. La captura queda guardada en el iPhone por cuenta y servidor. Si se interrumpe el envío, usa **Reintentar envío** al recuperar la conexión. Si cerraste la app o expiró la sesión, vuelve a iniciar sesión con la misma cuenta para recuperar el borrador.

El servidor reconoce los reintentos de una misma captura y devuelve los IDs que ya registró. Las fotos se convierten a JPEG de hasta 1800 píxeles de lado mayor antes del envío.
