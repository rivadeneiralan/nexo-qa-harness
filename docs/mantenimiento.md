# Mantenimiento y catálogo

## Preparar las plantillas

Creá un repositorio Git con el nombre que prefieras y guardá `catalog.yaml` en la raíz. Si querés partir de los ejemplos, copiá el contenido de `examples/nexo-qa-seeds/` y probá cada plantilla con el comando de su README antes de registrar los cambios en Git.

Para sumar una plantilla, agregá su identificador único, nombre visible y ruta relativa. Podés incluir `technologies` como lista de textos y `description` como texto. Cada texto debe tener contenido. El selector muestra los datos que declaraste. Los catálogos que solo tienen los tres campos obligatorios siguen funcionando.

```yaml
seeds:
  - id: api-pytest
    name: Automatización de APIs
    path: plantillas/api
    technologies: [Python, Pytest, Requests]
    description: Pruebas de servicios REST.
```

## Configuración y actualizaciones

Usá `nexo configure` si querés guardar un catálogo predeterminado. Indicá una URL HTTPS, SSH (también se admite `git@servidor:equipo/catalogo.git`) o `file://` para un repositorio local. Git utiliza tu acceso habitual. Ingresá la URL sin credenciales ni parámetros. Podés indicar una rama, un tag o un commit. Dejá la referencia vacía para usar la rama predeterminada.

El predeterminado se guarda en `%APPDATA%/nexo/config.json` en Windows y en `$XDG_CONFIG_HOME/nexo/config.json` o `~/.config/nexo/config.json` en Unix. Para cambiarlo, volvé a ejecutar `nexo configure`. Al elegir una plantilla en `nexo init`, podés aceptar ese catálogo o indicar uno solo para el proyecto. Si todavía no guardaste uno, el asistente te pide directamente la URL y la referencia.

Después de elegir la plantilla, podés usar la carpeta actual o indicar un nombre y una carpeta de destino existente fuera de otro repositorio. Revisá la ruta final. Si ya tenés un clon preparado, usá la carpeta actual para conservar su Git. También podés inicializar Git en un proyecto independiente. Las rutas relativas de los repositorios del producto parten del proyecto elegido. Al confirmar, seguí los comandos que muestra el wizard para abrir tu asistente y preparar el framework.

En `.nexo/config.yaml`, `seed` registra la plantilla, sus metadatos declarados, el repositorio, la referencia y el commit instalado. En `discovery` podés consultar los indicios observados en los archivos. Nexo te muestra los archivos y pide confirmación antes de copiarlos. La ejecución y el mantenimiento del framework quedan a cargo del proyecto.

La configuración del proyecto está en `.nexo/config.yaml` y las notas del equipo en `.nexo/context/`. Si empezaste con QA funcional, podés repetir `nexo init` y elegir **Integrar un framework existente** para incorporar automatización conservando tus notas.

Después de instalar una versión nueva, ejecutá `nexo update`. Nexo compara los archivos con las huellas de `.nexo/managed.json` y te muestra el plan. Si detecta un conflicto, guardá tu edición, comparala con el recurso de la versión original y decidí qué cambios conservar. Reintentá cuando el archivo coincida con la versión registrada.

## Desarrollo local

Ejecutá `npm ci`, `npm run typecheck`, `npm run build` y `npm test`. Para probar la ayuda desde el proyecto usá `node dist/cli.js --help`. Vitest usa directorios temporales, respuestas sintéticas y Git local. El estado de cada historia está en el [backlog](../backlog/INDEX.md) del repositorio de desarrollo.

Para comparar recomendaciones con casos sintéticos, consultá el [procedimiento del benchmark](benchmark.md).

En `nexo init` podés omitir la carpeta del producto. Para seleccionarla después, usá `nexo repos configure`. Indicá una carpeta con clones como hijos directos o el clon concreto. Podés agregar varias ubicaciones, seleccionar componentes y elegir una o dos ramas con excepciones por repositorio. `nexo repos` y `nexo doctor` consultan las referencias locales. La selección queda en `.nexo/local/`, excluida de Git. Confirmá por separado qué versión estás probando en el ambiente.

`nexo capabilities refresh` actualiza el inventario privado del proyecto de QA. `nexo capabilities` lo consulta; `nexo capabilities repo ID` releva un componente seleccionado bajo demanda. Las señales nombran el manifest, dependencia, helper o comando. Verificá en el host la autorización y el funcionamiento del navegador y los conectores aunque ya exista su configuración.
