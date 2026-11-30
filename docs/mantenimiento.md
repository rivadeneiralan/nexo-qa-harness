# Mantenimiento y catálogo

## Preparar las plantillas

En el repositorio de desarrollo, copiá el contenido de `examples/nexo-qa-seeds/` a la raíz del repositorio independiente `nexo-qa-seeds`. Conservá `catalog.yaml`, `pytest/` y `playwright/` al mismo nivel. Probá cada ejemplo con el comando de su README antes de registrar los cambios en Git.

Para sumar una plantilla agregá su identificador único, nombre visible y ruta relativa al catálogo. Para probarlo localmente podés usar una URL `file://` de un repositorio Git del mismo nombre. Una vez instalada, la automatización pertenece al proyecto y tiene su propio ciclo de mantenimiento.

## Configuración y actualizaciones

`nexo configure` guarda la URL Git y la referencia en `%APPDATA%/nexo/config.json` en Windows y en `$XDG_CONFIG_HOME/nexo/config.json` o `~/.config/nexo/config.json` en Unix. Dejá la referencia vacía para usar la rama predeterminada. Git utiliza tu acceso habitual. Volvé a ejecutar el comando para cambiar la configuración.

La configuración del proyecto está en `.nexo/config.yaml` y las notas del equipo en `.nexo/context/`. Si empezaste con QA funcional, podés repetir `nexo init` y elegir **Integrar un framework existente** para incorporar automatización conservando tus notas.

Después de instalar una versión nueva, ejecutá `nexo update`. Nexo compara los archivos con las huellas de `.nexo/managed.json` y te muestra el plan. Si detecta un conflicto, guardá tu edición, comparala con el recurso de la versión original y decidí qué cambios conservar. Reintentá cuando el archivo coincida con la versión registrada.

## Desarrollo local

Ejecutá `npm ci`, `npm run typecheck`, `npm run build` y `npm test`. Para probar la ayuda desde el proyecto usá `node dist/cli.js --help`. Vitest usa directorios temporales, respuestas sintéticas y Git local. La evidencia de cada historia está en el [backlog](../backlog/INDEX.md) del repositorio de desarrollo.
