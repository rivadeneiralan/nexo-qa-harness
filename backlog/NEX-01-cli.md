# NEX-01 — Fundar el CLI

**Como** QA Engineer, **quiero** disponer de un CLI claro y multiplataforma **para** instalar Nexo sin infraestructura adicional.

## Alcance

- Proyecto TypeScript sobre Node; `@clack/prompts` para interfaces interactivas. Un solo punto de entrada empaquetable como `nexo`.
- Comandos `configure`, `init`, `doctor`, `update`, `--help` y `--version`; los comandos dependientes se completan en sus respectivas historias.
- Crear scripts de build, typecheck y test; agregar Vitest y configuración mínima.
- Errores legibles, exit codes coherentes, cancelación de terminal sin trazas innecesarias; no instalar dependencias globales desde el CLI.
- README inicial con requisitos y flujo de desarrollo local.

## Criterios de aceptación

- [x] Build y tests unitarios ejecutables con Node/npm sin LLM ni red en tiempo de ejecución de los tests.
- [x] `nexo --help` y `--version` funcionan desde el binario empaquetado localmente.
- [x] Comando desconocido y cancelación se manejan explícitamente; no se altera un proyecto.
- [x] No se crean clases base, plugins o servidores sin una necesidad concreta.

## Verificación

Windows, Node 24.13.0. Pasaron npm run build, npm run typecheck y npm test (2 pruebas). npm pack e instalación offline del tarball en un temporal. nexo --help mostró los comandos y nexo --version devolvió 0.1.0.
