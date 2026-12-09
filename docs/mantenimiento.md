# Proyectos, plantillas y mantenimiento

[Volver al README](../README.md)

## Crear un proyecto desde una plantilla

1. Ejecutá `nexo init` desde una carpeta de trabajo.
2. Elegí **Utilizar una plantilla de automatización** y tu asistente.
3. Elegí una plantilla y el destino: carpeta actual o nuevo proyecto, indicando nombre y ubicación. Si ya tenés un clon vacío, usá esa carpeta para conservar su Git. También podés inicializar Git localmente.
4. Configurá integraciones, repositorios del producto y ramas. Revisá el plan y confirmá.
5. Entrá al destino que muestra Nexo y seguí los comandos del README de la plantilla.
6. Abrí `codex` o `claude`.

Nexo registra el ID de la plantilla y la versión instalada de Nexo en `.nexo/config.yaml`. Instalá las dependencias del framework según su README. El equipo mantiene la copia desde ese momento.

[Backend QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/pytest/README.md) · [Full Stack QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/playwright/README.md) · [Mobile QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/mobile/README.md)

## Integrar un proyecto existente

Abrí una terminal en la raíz de tu proyecto y ejecutá `nexo init`.

- **Integrar un framework existente:** agrega las capacidades de Nexo respetando tus pruebas, tecnologías y convenciones.
- **Trabajar con QA funcional:** permite revisar historias, diseñar, validar y reportar resultados sin requerir un framework.

Si comenzaste en QA funcional y luego incorporaste un framework, repetí `nexo init` y elegí integrar el framework existente. Se conservan tus notas.

## Trabajar con QA funcional sin un repositorio

1. Ejecutá `nexo init` y elegí **Trabajar con QA funcional**.
2. Elegí la carpeta actual, buscá una carpeta existente o creá una nueva indicando un nombre y su ubicación. Te recomendamos una carpeta por producto.
3. Confirmá la configuración. Nexo crea la carpeta nueva recién al confirmar y no inicializa Git ni instala un framework.
4. Abrí Codex o Claude Code en la carpeta indicada al finalizar y pedile que audite una historia.

Nexo guarda el contexto del proyecto en `.nexo/context/` y las historias, casos, hallazgos, avances y resultados en `.nexo/stories/` a medida que trabajás. Volvé a abrir el asistente desde esa misma carpeta para retomar el trabajo, aunque hayas cerrado el chat. Conservá la carpeta o un respaldo autorizado para no perder el historial; Engram mantiene el conocimiento aprobado por separado.

## Reconfigurar el proyecto

Ejecutá `nexo setup` para ver la configuración y elegir qué secciones cambiar. Revisá el alcance y la ventana UTC al registrar ambientes de prueba. Podés cancelar antes de guardar. `nexo doctor` indica si falta confirmar el contexto. `nexo activities --json` mantiene la salida para integraciones y scripts. En la terminal, `nexo activities` muestra un listado legible.

Compartí las convenciones confirmadas en `.nexo/context/` y los procedimientos gestionados que correspondan al equipo. Mantené locales `.nexo/config.yaml`, `.nexo/stories/` y `.nexo/local/`. Revisá las exclusiones del proyecto para `.env`, perfiles personales del host y memoria local. Si algún archivo privado ya estaba versionado, las reglas de ignore solo afectan archivos nuevos.

## Repositorios del producto y ramas

Durante el wizard, podés indicar un clon o una carpeta que agrupe varios. Por ejemplo, si tenés `/github/front/checkout` y `/github/back/pagos`, ingresá `/github`. Nexo indexa los clones bajo esas raíces. El resumen muestra las referencias remotas frecuentes, las excepciones y los avisos de discovery. La historia determina qué componentes conviene consultar.

| Desde dónde ejecutás Nexo | Ejemplo de carpeta |
|---|---|
| PowerShell en Windows | `C:/Users/Alan/Desktop/repositorios` |
| PowerShell con clones en Ubuntu | `\\wsl.localhost\Ubuntu\home\alan\repositorios` |
| Terminal dentro de Ubuntu | `/home/alan/repositorios` |

En Windows, usá `wsl -l -q` para consultar el nombre de tu distribución y abrí la ruta en el Explorador para comprobar el acceso. Nexo usa el Git de esa distribución para consultar sus clones. También podés ejecutar Nexo desde Ubuntu con Node y Git instalados allí. Si tus clones están en `/home/alan/repositorios`, indicá esa carpeta completa.

En la primera auditoría acordá con el asistente la referencia remota de validación inicial, la siguiente si corresponde y las excepciones por componente. Para avanzar de etapa confirmá los commits desplegados y autorizá el avance. Cada etapa conserva sus resultados.

Para configurar o consultar los repositorios después:

```sh
nexo repos configure
nexo repos
nexo doctor
```

Las raíces, rutas y asociaciones de tu máquina quedan en `.nexo/local/`. Para agregar una raíz podés usar `nexo repos add RUTA`. El comando muestra un plan. Para guardarlo repetí la operación con `--apply CONFIRMACIÓN`. Al volver a agregar una raíz se actualiza el inventario.

El asistente usa `nexo repos configure --stdin` para proponer `roots`, `order` (una o dos referencias completas), `exceptions` (ID del clon y su orden), `exclude` o `include` (listas de IDs). `nexo repos map` muestra componentes, relaciones y asociaciones. Si tu equipo permite compartirlo, la propuesta confirmada con `share: true` guarda el mapa en `.nexo/context/components.json`. En otro equipo, agregá sus raíces y consultá el mapa para resolver las copias ambiguas.

Para actualizar referencias, revisá el alcance con `nexo repos fetch ID` y confirmá el plan con `--apply`. Usá `--all` cuando quieras sincronizar todos los clones habilitados. El fetch conserva la rama, el índice y los archivos de trabajo.

Para actualizar los indicios de herramientas:

```sh
nexo capabilities refresh
nexo capabilities
nexo capabilities repo ID
```

Usá el identificador que devuelve `nexo repos` para el último comando. Una herramienta detectada no significa que esté disponible en la sesión: comprobá también su acceso efectivo.

## Catálogo de plantillas

El paquete distribuye el catálogo y los frameworks desde `examples/nexo-qa-seeds/`. Para incorporar una plantilla, agregá su directorio y una entrada en `catalog.yaml`. Los dos wizards toman el nombre, las tecnologías y la descripción de esa entrada.

```yaml
seeds:
  - id: api-pytest
    name: Automatización de APIs
    path: plantillas/api
    technologies: [Python, Pytest, Requests]
    description: Pruebas de servicios REST.
```

Usá un ID único y estable, un nombre y una ruta relativa al catálogo. Podés agregar tecnologías y una descripción breve. Para actualizar una plantilla, editá sus archivos en ese mismo directorio. Para retirarla de futuras instalaciones, quitá la entrada y su directorio.

Incluí un `README.md` con la instalación y un `testing.md` en la raíz de cada semilla oficial. En `testing.md` explicá qué verifica ese framework, qué caso sirve de ejemplo, cómo ejecutarlo y qué requiere un ambiente o dispositivo. Enlazalo desde el README. Nexo enlaza esa guía desde `.nexo/context/testing.md`, donde el equipo registra lo que verificó en el proyecto. Para plantillas anteriores que sólo traen README, Nexo enlaza ese archivo.

Probá el framework en una carpeta limpia y revisá que el contenido sea genérico y apto para publicación. Excluí credenciales, datos de clientes, dependencias instaladas, artefactos de ejecución y recursos internos de Nexo. Usá archivos regulares y nombres compatibles con Windows y Unix. Si la plantilla lleva un `.gitignore`, guardalo como `.gitignore.template`. Nexo lo copia al proyecto con el nombre original, incluso al instalar Nexo desde un tarball.

Antes de aprobar el cambio, ejecutá `npm test` y `npm pack` en un checkout limpio. Revisá el contenido del tarball, incluidos archivos ocultos, workflows y lockfiles. Instalalo en un directorio temporal con `npm install --prefix CARPETA ARCHIVO.tgz`, ejecutá el `nexo init` de esa instalación y comprobá que la plantilla se materialice con los archivos esperados. Distribuí el cambio mediante el proceso habitual de revisión y release autorizado.

Las nuevas versiones del catálogo llegan al actualizar el paquete Nexo. Los proyectos existentes conservan su framework y su procedencia, incluidos el repositorio y el commit registrados por versiones anteriores. El catálogo global legado se conserva en el perfil del usuario y las nuevas instalaciones usan el catálogo del paquete.

## Actualizar Nexo

1. Instalá la última versión del canal beta con `npm install -g nexo-qa-harness@beta`.
2. Ejecutá `nexo update` dentro de cada proyecto.
3. Revisá el plan y confirmá.

Solo se actualizan los recursos gestionados por Nexo. Si modificaste alguno, se informa el conflicto para evitar sobrescribirlo. Compará tu edición con el recurso original antes de reintentar.

En proyectos con Prettier, Nexo agrega al `.prettierignore` de la raíz los recursos gestionados y las carpetas `.nexo/stories/`, `.nexo/local/` y `.nexo/context/`. Las reglas del equipo se conservan. Si `nexo doctor` indica que falta protección, ejecutá `nexo update`. Si el formateador ya cambió un recurso, comparalo con la versión de `.nexo/managed.json` y restaurá el contenido original antes de actualizar.

## Dónde se guarda la información

| Ubicación | Contenido |
|---|---|
| `.nexo/config.yaml` | Modo, asistentes, integraciones y procedencia de la plantilla. |
| `.nexo/context/` | Convenciones y contexto del proyecto. |
| `.nexo/local/` | Rutas y preferencias privadas. |
| `.nexo/stories/` | Historias, notas, casos y resultados de trabajo. |
| `.nexo/managed.json` | Recursos administrados por Nexo. |

Las configuraciones locales y los artefactos de historias se excluyen de Git. Revisá qué compartís antes de publicar archivos del proyecto.

## Desarrollo de Nexo

Esta sección es para quienes mantienen o contribuyen a Nexo; no es necesaria para utilizarlo. El desarrollo se realiza en `develop` y las publicaciones se preparan desde `main`.

Desde el código fuente ejecutá `npm ci`, `npm run typecheck`, `npm run build` y `npm test`. Las pruebas normales utilizan temporales, fixtures sintéticas y Git local. Si necesitás comprobar un cambio antes de publicar, generá el paquete con `npm pack` e instalá el archivo tarball resultante en un entorno de prueba.

[Benchmark de modelos y esfuerzo en el repositorio de desarrollo](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/docs/benchmark.md).
