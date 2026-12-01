![Nexo, by alanRivadeneira](docs/nexo.png)

# Nexo QA Harness

Nexo prepara tu proyecto para revisar historias, diseñar casos y analizar resultados con Codex o Claude Code. El equipo comparte los procedimientos de QA y conserva su framework. Abrís tu asistente con la sesión de siempre, sin contratar otro servicio de IA ni configurar una API key adicional.

## Inicio rápido

Necesitás Node.js 24 o superior y npm. Para usar plantillas o consultar repositorios del producto, también necesitás Git. Desde la carpeta donde recibiste el tarball privado del equipo, instalá la CLI una sola vez:

```sh
npm install -g ./nexo-qa-harness-0.2.0.tgz
nexo --version
```

La distribución preparada es un archivo local. Para desarrollar desde el repositorio y generar ese archivo, usá `npm ci` y `npm pack` en la raíz del código fuente.

Abrí una terminal donde quieras trabajar, ejecutá `nexo init` y elegí cómo querés trabajar.

| Opción | Cuándo elegirla |
|---|---|
| **Utilizar una plantilla de automatización** | Elegí un framework del catálogo para comenzar a trabajar. |
| **Integrar un framework existente** | Incorporá Nexo respetando la estructura y las tecnologías de tu proyecto. |
| **Trabajar con QA funcional** | Utilizá las capacidades de Nexo sin necesidad de contar con un framework de automatización. |

Si elegís una plantilla, indicá el repositorio Git del equipo y la referencia que querés usar. Si ya guardaste un catálogo con `nexo configure`, podés usarlo o indicar otro solo para este proyecto. Después de elegir la plantilla, usá la carpeta actual o indicá dónde crear el nuevo proyecto. Las dependencias del framework se instalan por separado con los comandos de su README.

Elegí tu asistente, revisá los archivos que propone el wizard y confirmá. Entrá al destino que muestra el wizard y ejecutá `codex` o `claude` según el asistente elegido. Por ejemplo, si la historia dice que la búsqueda debe ser «rápida», pedile al asistente: «Revisá la historia. ¿Qué criterio necesito aclarar antes de diseñar una prueba de rendimiento?». Podés probarlo con la [historia de ejemplo del repositorio](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/qa/historia.md).

## Comandos de uso diario

| Comando | Para qué sirve |
|---|---|
| `nexo doctor` | Comprobar el modo, las herramientas y los archivos del proyecto. |
| `nexo story local historia.md` | Leer la historia y sus criterios de aceptación desde Markdown. |
| `nexo jira configure` | Elegir sitio y método de lectura de Jira. |
| `nexo work start local historia.md` | Guardar la revisión local y obtener la identidad para retomarla. |
| `nexo activities` | Ver las actividades disponibles y su recomendación por asistente. |
| `nexo memory enable` | Conectar Engram al proyecto. |
| `nexo results reporte.json` | Extraer resultados del reporte JSON de Playwright. |
| `nexo update` | Revisar y aplicar actualizaciones de los recursos de Nexo. |

Para actualizar la CLI, instalá el nuevo tarball con npm. Después ejecutá `nexo update` dentro de cada proyecto para actualizar los recursos administrados. La plantilla y los archivos de tu equipo se conservan. La validación de las skills en una sesión real y la lectura de tickets de Jira o Azure DevOps dependen del acceso del equipo. Consultá las guías de [asistentes](docs/asistentes.md), [historias e integraciones](docs/historias.md) y [mantenimiento y catálogo](docs/mantenimiento.md).

Para evaluar una capacidad que falte en el proyecto, consultá las [utilidades opcionales](docs/utilidades.md).

## Licencia

El código propio de Nexo se distribuye bajo la [licencia MIT](LICENSE). Las dependencias de terceros conservan sus licencias y avisos.
