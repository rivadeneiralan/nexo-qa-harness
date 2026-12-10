<img src="https://cdn.jsdelivr.net/npm/nexo-qa-harness@beta/docs/nexo.png" alt="NEXO by alanRivadeneira" width="600">

# Nexo QA Harness

Nexo te ayuda a trabajar con IA durante todo el ciclo de QA: revisar historias, analizar cambios entre repositorios, diseñar casos, validar resultados y automatizar pruebas.

Usá Codex o Claude Code con tu sesión habitual, sin contratar otro servicio de IA ni configurar una API key adicional. Nexo se adapta al framework de tu equipo; no lo reemplaza.

## Empezá en tres pasos

### 1. Instalá Nexo

Necesitás npm, Codex o Claude Code y una versión compatible de Node.js. Podés usar Node 20 desde 20.19.0, Node 22 desde 22.12.0 o Node 24 en adelante. Necesitás Git si elegís inicializar un repositorio o consultar clones del producto.

Para instalar la versión del canal beta, ejecutá:

```sh
npm install -g nexo-qa-harness@beta
nexo --version
```

### 2. Configurá tu proyecto

Abrí una terminal donde quieras trabajar:

```sh
nexo init
```

| Opción | Elegila si... |
|---|---|
| **Utilizar una plantilla de automatización** | Querés crear un proyecto desde cero. |
| **Integrar un framework existente** | Ya tenés pruebas automatizadas y querés conservarlas. |
| **Trabajar con QA funcional** | Querés auditar, diseñar y validar pruebas sin un framework. |

El wizard te guía para elegir el asistente y las integraciones. Si ya tenés clones del producto, indicá las carpetas que los contienen. Nexo arma el inventario y, durante la primera auditoría, te pide confirmar qué rama se valida primero y si hay una segunda etapa. Si elegís una plantilla o QA funcional, también podés elegir dónde guardar tu proyecto. En QA funcional no necesitás Git ni un framework: Nexo guarda tus historias y resultados en esa carpeta para que puedas retomarlos en otra sesión.

<img src="https://cdn.jsdelivr.net/npm/nexo-qa-harness@beta/docs/flujo-inicio.png" alt="nexo init: crear desde plantilla, integrar framework o trabajar con QA funcional; configurar el proyecto y abrir el asistente." width="600">

- [Crear un proyecto desde una plantilla](docs/mantenimiento.md#crear-un-proyecto-desde-una-plantilla)
- [Integrar un proyecto existente](docs/mantenimiento.md#integrar-un-proyecto-existente)
- [Trabajar con QA funcional sin un repositorio](docs/mantenimiento.md#trabajar-con-qa-funcional-sin-un-repositorio)
- [Configurar repositorios del producto y ramas de prueba](docs/mantenimiento.md#repositorios-del-producto-y-ramas)
- [Conectar Jira, Azure DevOps o usar historias locales](docs/historias.md#elegí-de-dónde-leer-las-historias)

### 3. Abrí Codex o Claude Code

Al terminar, el wizard te indica cómo entrar al proyecto, abrir el asistente que elegiste y pedirle una primera tarea. Podés consultar el estado del proyecto con `nexo doctor` y ver el detalle de cada recurso con `nexo doctor --verbose`.

Empezá con tu clave. En la primera auditoría el asistente completa el contexto del proyecto. Cuando retomás, revisa las fuentes que cambiaron.

**Acuerdo de equipo para auditar con Git:** las ramas de desarrollo de cada repositorio donde se implemente la historia deben incluir su ID, por ejemplo `QA-123/buscar-producto`. Así Nexo puede relacionar los cambios con la historia y reconocer qué componentes revisar. Si no encuentra una asociación clara, te pide la referencia que falta.

> Auditar QA-123

Acordá los criterios y la matriz con el asistente. Nexo contrasta los cambios de los componentes seleccionados y registra lo observado en las pruebas autorizadas. Podés pedir «Retomá QA-123», elegir casos para automatizar, revisar un borrador de issue o seguir en Chrome si queda frontend. Si la sesión carece de navegador nativo, el asistente te ofrece el runner visible del proyecto con el comando concreto.

Para cambiar asistentes, repositorios, integraciones o ambientes más adelante, ejecutá `nexo setup`.

[Preparar el asistente y Engram](docs/asistentes.md) · [Probar con una historia local](docs/historias.md#markdown-local)

## ¿Qué podés hacer con Nexo?

No necesitás memorizar todos los comandos. Pedile al asistente una actividad y Nexo aporta los procedimientos y el contexto correspondientes.

| Actividad | Ejemplo |
|---|---|
| Relevar el proyecto | «Revisá el framework y las herramientas que ya tenemos». |
| Revisar requisitos | «Leé QA-123 e identificá criterios ambiguos». |
| Auditar una historia | «Analizá los cambios y qué componentes podrían verse afectados». |
| Diseñar casos | «Proponé casos positivos, negativos y de regresión». |
| Validar escenarios | «Prepará los datos y ejecutá los casos acordados en QA». |
| Automatizar | «Automatizá los casos que seleccioné utilizando nuestro framework». |
| Revisar automatización | «Revisá de forma independiente la cobertura y las aserciones». |
| Analizar regresiones | «Analizá el reporte y diferenciá fallos observados de posibles causas». |
| Generar informes | «Resumí los resultados, pendientes y bloqueados». |

## Flujo de trabajo por historia

<img src="https://cdn.jsdelivr.net/npm/nexo-qa-harness@beta/docs/flujo-historia.png" alt="Leer historia, auditar cambios e impacto, diseñar escenarios, preparar datos, ejecutar pruebas, revisar resultados y decidir si automatizar los casos o continuar con QA funcional." width="600">

Podés comenzar por la actividad que necesites y retomar una historia en otra sesión. Nexo distingue los hallazgos del análisis de código de los resultados PASS y FAIL observados durante una ejecución. Los casos no ejecutados quedan pendientes o bloqueados.

[Guía del flujo de trabajo y cómo retomar una historia](docs/historias.md#trabajá-una-historia)

### Validación visible

En `.nexo/hosts/local.md` podés dejar el comando, el proyecto y la sesión que usa tu equipo. Codex y Claude Code consultan ese archivo primero cuando falta el navegador nativo. Sin esa preferencia, `nexo utilities for web` identifica los scripts visibles y, si detecta `@playwright/test`, propone `npx playwright test --headed --workers=1 --retries=0`.

Ejemplo para un equipo que usa Bash o WSL y tiene un script `test:chrome`:

```markdown
## Validación visible

Sin navegador nativo, usar: ENV_NAME=dev npm run test:chrome -- tests/playwright/ARCHIVO.spec.ts
Proyecto Playwright: tests/playwright. Sesión: helper del proyecto con el rol del caso.
No usar headless ni capturar traces con credenciales.
```

## Plantillas de automatización

| Plantilla de referencia | Tecnologías | Uso |
|---|---|---|
| [Backend QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/examples/nexo-qa-seeds/pytest/README.md) | Python, Pytest, Requests | APIs y microservicios. |
| [Full Stack QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/examples/nexo-qa-seeds/playwright/README.md) | TypeScript, Playwright | API, BFF y frontend, juntos o por separado. |
| [Mobile QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/examples/nexo-qa-seeds/mobile/README.md) | TypeScript, WebdriverIO, Appium | Android e iOS, según la plataforma. |

Full Stack QA admite las mismas versiones de Node.js que Nexo. La plantilla Mobile QA usa Node 24 para ejecutar sus pruebas TypeScript directamente.

Las tres plantillas vienen incluidas con Nexo. Elegí una en el wizard, confirmá el destino y seguí el README del framework para instalar sus dependencias. El proyecto queda bajo control de tu equipo.

[Mantener el catálogo oficial](docs/mantenimiento.md#catálogo-de-plantillas) · [Ver catálogo oficial](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/examples/nexo-qa-seeds/catalog.yaml)

## Herramientas, memoria y agentes

- **Herramientas existentes:** reutilizá el framework, helpers y conectores autorizados de tu proyecto.
- **Utilidades opcionales:** matrices PICT, datos sintéticos con Faker.js y alternativas de testing web o mobile cuando falte una capacidad.
- **Engram:** memoria local obligatoria para recuperar reglas aprobadas entre auditorías. Init verifica Engram 3.7.2 antes de pedir los datos del proyecto.
- **Agentes especializados.** Con `delegation: auto`, el asistente puede repartir por tandas la lectura de cambios y contratos con riesgo de regresión y pedir una segunda revisión con `finding-review` antes de registrar un hallazgo. Cada agente usa el perfil de su actividad cuando el host lo permite. Elegí `off` en `nexo setup` si preferís trabajar en la sesión principal.

[Ver utilidades](docs/utilidades.md) · [Configurar Engram y agentes](docs/asistentes.md#memoria-local-con-engram) · [Actividades y subagentes](docs/asistentes.md#actividades-y-subagentes)

## Configuración en el navegador o en la terminal

En una terminal de escritorio, `nexo init` y `nexo setup` abren el configurador en el navegador predeterminado. La dirección local que imprime la terminal sirve durante ese comando. En init, el logo de la terminal permanece visible tres segundos antes de abrir el wizard. Podés recargar la página para retomar la pregunta actual. Revisá el resumen y confirmá los cambios para aplicarlos.

En el paso de repositorios, usá **Explorar carpetas** para abrir el selector de carpetas del sistema y elegir un clon o la carpeta que agrupa varios. En Windows podés elegir una carpeta de WSL desde Linux en el Explorador. En un escritorio Linux, Nexo usa Zenity o KDialog si están disponibles. También podés pegar la ruta. Al integrar un framework existente, Nexo releva los archivos del proyecto.

Usá `nexo init --headless` o `nexo setup --headless` si preferís responder en la terminal. En CI, sesiones remotas y ejecuciones sin escritorio, Nexo usa Clack. Si se pierde la conexión con la página, continuá en la terminal desde la pregunta pendiente.

La tabla inicial muestra qué tenés instalado y qué falta. Necesitás Node compatible, Engram operativo por MCP y al menos uno de los dos asistentes, Codex o Claude Code. Si falta un requisito obligatorio, resolvelo y usá **Volver a analizar las dependencias**. También podés ver si el catálogo incluido está disponible. Jira con ACLI requiere la herramienta disponible. La autorización de los asistentes y sus conectores se comprueba desde la sesión correspondiente.

## Comandos útiles

| Comando | Para qué sirve |
|---|---|
| `nexo init [--headless]` | Preparar un proyecto. |
| `nexo setup [--headless]` | Revisar y cambiar secciones del proyecto. |
| `nexo doctor [--json] [--verbose]` | Comprobar configuración y requisitos. |
| `nexo repos configure` | Configurar repositorios del producto y ramas. |
| `nexo jira configure` | Cambiar sitio y método de lectura de Jira. |
| `nexo memory enable` | Conectar Engram. |
| `nexo capabilities refresh` | Actualizar el inventario de herramientas. |
| `nexo activities` | Consultar actividades y recomendaciones. |
| `nexo utilities` | Consultar utilidades complementarias. |
| `nexo update` | Actualizar recursos administrados por Nexo. |
| `nexo schema [COMANDO ACCIÓN]` | Consultar campos, valores admitidos y un ejemplo antes de registrar. |
| `nexo --help` | Ver los comandos. Usá `nexo work --help` para consultar las vistas de una historia. |

[Comandos para historias, auditoría y validación](docs/historias.md#comandos-para-el-trabajo-por-historia)

### Diagnóstico para personas y asistentes

Ejecutá `nexo doctor` para leer el diagnóstico o `nexo doctor --verbose` para ver el detalle de los recursos gestionados. Con `nexo doctor --json`, stdout contiene un único objeto JSON. También podés combinar `--json --verbose`.

| Campo | Significado |
| --- | --- |
| `schemaVersion` | Versión del contrato, actualmente `1`. |
| `nexoVersion` | Versión instalada del CLI. |
| `initialization` | `initialized`, `not-initialized` o `invalid`. |
| `status` | `blocked` si hay bloqueos, `needs-action` si hay advertencias con una acción pendiente, u `ok`. |
| `checks` | Lista de comprobaciones con `id` estable, `status` (`ok`, `warn`, `block` o `not-checked`), `message` y, cuando corresponde, `action`. |

Ambos formatos devuelven código 0 cuando se pudo emitir el diagnóstico, incluso si hay bloqueos. Los errores de invocación o fallos que impiden generar el diagnóstico devuelven 1. Un asistente puede leer `status` y `checks` para explicar qué requiere atención. Las acciones sugeridas quedan a decisión del QA.

## Actualización

Instalá el nuevo paquete con npm y ejecutá `nexo update` dentro de cada proyecto. Nexo conserva tu framework, pruebas y configuración local.

[Cómo actualizar y resolver conflictos](docs/mantenimiento.md#actualizar-nexo)

## Documentación

| Guía | Contenido |
|---|---|
| [Proyectos y mantenimiento](docs/mantenimiento.md) | Instalación, plantillas, repositorios, ramas y actualización. |
| [Historias y validación funcional](docs/historias.md) | Jira, ACLI, Azure, auditoría y ejecución de pruebas. |
| [Asistentes, memoria y agentes](docs/asistentes.md) | Codex, Claude Code, Engram, modelos y esfuerzo. |
| [Utilidades complementarias](docs/utilidades.md) | Matrices, datos, testing web y mobile. |
| [Memoria de conocimiento y aprobación funcional](docs/memoria-compartida.md) | Próxima evolución: aprendizaje de las auditorías, revisión del QA y memoria compartida. |

Las pruebas locales y los recorridos sintéticos están verificados. Las integraciones reales, sesiones autenticadas y dispositivos requieren acceso autorizado y herramientas disponibles. No se considera aprobada una prueba que no se ejecutó.

## Colaborar

Nexo está en beta. Si encontrás un problema o tenés una propuesta de mejora, consultá [cómo contribuir](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/CONTRIBUTING.md) y el [repositorio de GitHub](https://github.com/rivadeneiralan/nexo-qa-harness). Para reportar un problema de seguridad, seguí la [guía de reporte responsable](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/SECURITY.md).

## Licencia

[MIT](LICENSE) — Copyright (c) 2026 Alan Rivadeneira. Las dependencias de terceros conservan sus licencias y avisos.
