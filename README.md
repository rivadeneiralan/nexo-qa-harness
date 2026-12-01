![Nexo, by alanRivadeneira](docs/nexo.png)

# Nexo QA Harness

Nexo te ayuda a trabajar con IA durante todo el ciclo de QA: revisar historias, analizar cambios entre repositorios, diseñar casos, validar resultados y automatizar pruebas.

Usá Codex o Claude Code con tu sesión habitual, sin contratar otro servicio de IA ni configurar una API key adicional. Nexo se adapta al framework de tu equipo; no lo reemplaza.

## Empezá en tres pasos

### 1. Instalá Nexo

Necesitás Node.js 24 o superior, npm y Codex o Claude Code. Para usar plantillas o consultar repositorios del producto, también necesitás Git.

Si recibiste el paquete de Nexo, instalalo una sola vez:

```sh
npm install -g ./nexo-qa-harness-0.2.0.tgz
nexo --version
```

¿Todavía no tenés el paquete? Seguí la [instalación desde GitHub](docs/mantenimiento.md#obtener-el-paquete-desde-github). Nexo aún no está publicado en un registro npm.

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

El wizard te guía para elegir el asistente, las integraciones, los repositorios del producto y sus ramas de prueba. Si elegís una plantilla, también te permite indicar el nombre y destino del nuevo proyecto.

```mermaid
flowchart TD
    I[nexo init] --> S[Crear desde plantilla]
    I --> A[Integrar framework]
    I --> L[QA funcional]
    S --> C[Configurar proyecto]
    A --> C
    L --> C
    C --> D[Abrir el asistente]
```

- [Crear un proyecto desde una plantilla](docs/mantenimiento.md#crear-un-proyecto-desde-una-plantilla)
- [Integrar un proyecto existente](docs/mantenimiento.md#integrar-un-proyecto-existente)
- [Configurar repositorios del producto y ramas de prueba](docs/mantenimiento.md#repositorios-del-producto-y-ramas)
- [Conectar Jira, Azure DevOps o usar historias locales](docs/historias.md#elegí-de-dónde-leer-las-historias)

### 3. Abrí Codex o Claude Code

Entrá a la carpeta que indicó el wizard y ejecutá `nexo doctor` para comprobar los requisitos. Después abrí tu asistente con `codex` o `claude` y pedile lo que necesitás.

> Auditá la historia QA-123. Revisá los criterios y los cambios asociados en los repositorios del producto. Proponé los escenarios de prueba.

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

```mermaid
flowchart TD
    H[Leer historia] --> A[Auditar cambios e impacto]
    A --> D[Diseñar escenarios]
    D --> P[Preparar datos]
    P --> E[Ejecutar pruebas]
    E --> R[Resultados y hallazgos]
    R --> Q{Automatizar casos}
    Q -->|Sí| T[Implementar y revisar]
    Q -->|No| F[Continuar con QA funcional]
```

Podés comenzar por la actividad que necesites y retomar una historia en otra sesión. Nexo distingue los hallazgos del análisis de código de los resultados PASS y FAIL observados durante una ejecución. Los casos no ejecutados quedan pendientes o bloqueados.

[Guía del flujo de trabajo y cómo retomar una historia](docs/historias.md#trabajá-una-historia)

## Plantillas de automatización

| Plantilla de referencia | Tecnologías | Uso |
|---|---|---|
| [Backend QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/pytest/README.md) | Python, Pytest, Requests | APIs y microservicios. |
| [Full Stack QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/playwright/README.md) | TypeScript, Playwright | API, BFF y frontend, juntos o por separado. |
| [Mobile QA](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/mobile/README.md) | TypeScript, WebdriverIO, Appium | Android e iOS, según la plataforma. |

El catálogo de plantillas es un repositorio Git externo configurado por tu equipo. Estas son referencias listas para preparar un catálogo propio. Nexo materializa la plantilla sin su historial Git; después el framework pertenece a tu proyecto.

[Preparar o cambiar un catálogo](docs/mantenimiento.md#catálogo-de-plantillas) · [Ver catálogo de ejemplo](https://github.com/rivadeneiralan/nexo-qa-harness/blob/develop/examples/nexo-qa-seeds/catalog.yaml)

## Herramientas, memoria y agentes

- **Herramientas existentes:** reutilizá el framework, helpers y conectores autorizados de tu proyecto.
- **Utilidades opcionales:** matrices PICT, datos sintéticos con Faker.js y alternativas de testing web o mobile cuando falte una capacidad.
- **Engram:** memoria local opcional para recuperar aprendizajes entre sesiones. Podés trabajar sin él.
- **Agentes especializados:** Nexo recomienda modelo y esfuerzo para el subagente nativo, si el asistente lo permite. Tu modelo principal no cambia.

[Ver utilidades](docs/utilidades.md) · [Configurar Engram y agentes](docs/asistentes.md#memoria-opcional-con-engram) · [Actividades y subagentes](docs/asistentes.md#actividades-y-subagentes)

## Comandos útiles

| Comando | Para qué sirve |
|---|---|
| `nexo init` | Preparar un proyecto. |
| `nexo configure` | Guardar un catálogo predeterminado. |
| `nexo doctor` | Comprobar configuración y requisitos. |
| `nexo repos configure` | Configurar repositorios del producto y ramas. |
| `nexo jira configure` | Cambiar sitio y método de lectura de Jira. |
| `nexo memory enable` | Conectar Engram. |
| `nexo capabilities refresh` | Actualizar el inventario de herramientas. |
| `nexo activities` | Consultar actividades y recomendaciones. |
| `nexo utilities` | Consultar utilidades complementarias. |
| `nexo update` | Actualizar recursos administrados por Nexo. |
| `nexo --help` | Ver todos los comandos. |

[Comandos para historias, auditoría y validación](docs/historias.md#comandos-para-el-trabajo-por-historia)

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
| [Benchmark](docs/benchmark.md) | Evaluar calidad y consumo de modelos. |

Las pruebas locales y los recorridos sintéticos están verificados. Las integraciones reales, sesiones autenticadas y dispositivos requieren acceso autorizado y herramientas disponibles. No se considera aprobada una prueba que no se ejecutó.

## Licencia

[MIT](LICENSE) — Copyright (c) 2026 Alan Rivadeneira. Las dependencias de terceros conservan sus licencias y avisos.
