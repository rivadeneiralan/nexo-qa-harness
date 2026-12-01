# Proyectos, plantillas y mantenimiento

[Volver al README](../README.md)

## Obtener el paquete desde GitHub

Si no tenés un paquete listo para instalar, necesitás acceso al repositorio, Git, npm y una versión de Node.js compatible con la CLI (20.19.x, 22 desde 22.12.0 o 24 en adelante):

```sh
git clone --branch main https://github.com/rivadeneiralan/nexo-qa-harness.git
cd nexo-qa-harness
npm ci
npm pack
npm install -g ./nexo-qa-harness-0.2.0-beta.1.tgz
nexo --version
```

Si la versión cambió, utilizá el nombre que devuelve `npm pack`. La CLI queda instalada una sola vez y podés utilizarla desde diferentes proyectos.

## Crear un proyecto desde una plantilla

1. Ejecutá `nexo init` desde una carpeta de trabajo.
2. Elegí **Utilizar una plantilla de automatización**, tu asistente y el catálogo del equipo.
3. Elegí una plantilla y el destino: carpeta actual o nuevo proyecto, indicando nombre y ubicación. Si ya tenés un clon vacío, usá esa carpeta para conservar su Git. También podés inicializar Git localmente.
4. Configurá integraciones, repositorios del producto y ramas. Revisá el plan y confirmá.
5. Entrá al destino que muestra Nexo y seguí los comandos del README de la plantilla.
6. Abrí `codex` o `claude`.

El nuevo proyecto no conserva el historial Git del catálogo. Sus dependencias se instalan por separado; el framework no vuelve a descargarse con `nexo update`.

[Backend QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/pytest/README.md) · [Full Stack QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/playwright/README.md) · [Mobile QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/mobile/README.md)

## Integrar un proyecto existente

Abrí una terminal en la raíz de tu proyecto y ejecutá `nexo init`.

- **Integrar un framework existente:** agrega las capacidades de Nexo respetando tus pruebas, tecnologías y convenciones.
- **Trabajar con QA funcional:** permite revisar historias, diseñar, validar y reportar resultados sin requerir un framework.

Si comenzaste en QA funcional y luego incorporaste un framework, repetí `nexo init` y elegí integrar el framework existente. Se conservan tus notas.

## Repositorios del producto y ramas

Durante el wizard, indicá dónde tenés clonados los repositorios de backend, frontend, BFF y microservicios. Seleccioná los componentes que querés que Nexo consulte.

Indicá la primera rama de prueba (por ejemplo `dev`) y, si corresponde, una segunda (por ejemplo `qa_branch`). Podés definir excepciones por repositorio. Nexo consulta las referencias locales, sin cambiar las ramas. La rama analizada no garantiza qué versión está desplegada.

Para configurar o consultar los repositorios después:

```sh
nexo repos configure
nexo repos
nexo doctor
```

La selección queda en `.nexo/local/`, excluido de Git.

Para actualizar los indicios de herramientas:

```sh
nexo capabilities refresh
nexo capabilities
nexo capabilities repo ID
```

Usá el identificador que devuelve `nexo repos` para el último comando. Una herramienta detectada no significa que esté disponible en la sesión: comprobá también su acceso efectivo.

## Catálogo de plantillas

El catálogo es un repositorio Git independiente. Podés indicar su URL en `nexo init` o guardar uno predeterminado:

```sh
nexo configure
```

Acepta HTTPS, SSH o `file://` para Git local. Indicá una rama, tag o commit, o dejá el valor vacío para usar la rama predeterminada. Git utiliza tu acceso habitual; no incluyas credenciales en la URL.

### Preparar tu propio catálogo

Copiá las [plantillas de referencia de GitHub](https://github.com/rivadeneiralan/nexo-qa-harness/tree/develop/examples/nexo-qa-seeds/) a un repositorio Git independiente, o incorporá los frameworks de tu equipo. El archivo `catalog.yaml` debe estar en la raíz:

```yaml
seeds:
  - id: api-pytest
    name: Automatización de APIs
    path: plantillas/api
    technologies: [Python, Pytest, Requests]
    description: Pruebas de servicios REST.
```

Cada entrada necesita un `id` único, `name` y `path` relativa. `technologies` y `description` son opcionales. Cada plantilla debe incluir su framework y README, sin configuraciones internas de Nexo ni secretos. Probala antes de incorporarla.

## Actualizar Nexo

1. Instalá la versión del canal beta con `npm install -g nexo-qa-harness@beta`. Si generaste un tarball local, instalá el archivo que indicó `npm pack`.
2. Ejecutá `nexo update` dentro de cada proyecto.
3. Revisá el plan y confirmá.

Solo se actualizan los recursos gestionados por Nexo. Si modificaste alguno, se informa el conflicto para evitar sobrescribirlo. Compará tu edición con el recurso original antes de reintentar.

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

Desde el código fuente ejecutá `npm ci`, `npm run typecheck`, `npm run build` y `npm test`. Las pruebas normales utilizan temporales, fixtures sintéticas y Git local. Generá el paquete con `npm pack`.

[Benchmark de modelos y esfuerzo en el repositorio de desarrollo](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/docs/benchmark.md).
