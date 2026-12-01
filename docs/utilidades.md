# Utilidades complementarias

[Volver al README](../README.md)

Nexo prioriza las herramientas del proyecto. Si ya tenés un framework, factories, clientes HTTP o navegador que cubren el caso, no hace falta instalar otro.

## Consultar y habilitar herramientas

```sh
nexo capabilities refresh
nexo utilities
nexo utilities for matrix
```

También podés consultar `nexo utilities for data`, `web` o `mobile`. Si falta una capacidad, habilitá la utilidad que corresponda:

```sh
nexo utilities enable pict
nexo doctor
```

Nexo guarda la selección. Los binarios, dependencias y conectores se instalan o autorizan por separado. Para retirar una utilidad, usá `nexo utilities disable ID`.

## Matrices de prueba — PICT

Instalá [PICT](https://github.com/microsoft/pict/releases) y dejalo disponible en PATH. Creá `modelo.txt` con parámetros y restricciones confirmados:

```text
Canal: Web, App
Entrega: Retiro, Domicilio
Pago: Tarjeta, Transferencia
```

```sh
nexo utilities enable pict
nexo utilities matrix modelo.txt
```

PICT genera combinaciones; no determina las reglas de negocio ni los resultados esperados.

## Datos sintéticos — Faker.js

Instalá [Faker.js](https://fakerjs.dev/guide/usage) si no tenés un generador adecuado. El paquete `@faker-js/faker` debe estar disponible desde el proyecto.

```sh
nexo utilities enable faker
nexo utilities data 42 3
```

El ejemplo genera tres registros con ID y nombre. Para reproducirlos conservá la semilla (42), cantidad, versión del paquete y locale (`en`).

## Testing web

Reutilizá el navegador del asistente o Playwright del proyecto. Si falta una capacidad de exploración:

```sh
nexo utilities enable playwright-cli
```

Instalá [Playwright CLI](https://github.com/microsoft/playwright-cli) o configurá [Playwright MCP](https://github.com/microsoft/playwright-mcp). Con la CLI disponible podés abrir un ambiente de prueba autorizado en modo visible:

```sh
playwright-cli open URL --headed
```

Pedile al asistente que ejecute los casos acordados y compare lo observado con lo esperado. La emulación web no reemplaza una aplicación móvil nativa.

## Testing mobile

Si ya usás WebdriverIO/Appium u otro framework compatible, reutilizalo.

```sh
nexo utilities enable mobile-mcp
```

Configurá [Mobile MCP](https://github.com/mobile-next/mobile-mcp) en el asistente y comprobá `mobile_list_available_devices`.

- Android: Platform Tools, ADB y dispositivo autorizado o emulador iniciado.
- iOS simulado: macOS y Xcode.
- iOS físico: requisitos propios del método de conexión.

Seleccioná el dispositivo autorizado y validá los escenarios. Nexo no instala SDKs ni inicia emuladores automáticamente.

Las actividades de matrices y datos aparecen al habilitar su utilidad; web y mobile requieren comprobar su disponibilidad real en la sesión.
