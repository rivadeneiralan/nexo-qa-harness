# Historias y validación funcional

[Volver al README](../README.md)

## Elegí de dónde leer las historias

En `nexo init` elegí Jira Cloud, Azure DevOps o trabajá con archivos Markdown locales. Nexo utiliza las cuentas y permisos autorizados; no modifica tickets automáticamente.

### Jira Cloud

En `nexo init` o `nexo jira configure`, copiá la dirección del tablero desde el navegador y pegala completa. Por ejemplo, de `https://equipo.atlassian.net/jira/software/projects/QA/boards/12` Nexo guarda solo `https://equipo.atlassian.net`. También podés pegar la dirección del sitio. Después elegí el método de lectura.

| Método | Cuándo usarlo |
|---|---|
| MCP del asistente | Tu organización permite el conector oficial de Atlassian. |
| ACLI | Tenés autorizada la CLI oficial de Atlassian. |
| MCP con ACLI si el conector no está disponible | Ambos métodos están autorizados y necesitás una alternativa ante una falla técnica. |

**Conectar el MCP.** En Codex:

```sh
codex mcp add jira --url https://mcp.atlassian.com/v2/mcp
codex mcp login jira
```

En Claude Code:

```sh
claude mcp add --transport http jira https://mcp.atlassian.com/v2/mcp
```

Completá el consentimiento OAuth desde el asistente (en Claude Code, `/mcp`). Probá pidiendo: «Leé la historia QA-123 de mi instancia configurada en Nexo».

[Configuración oficial de Atlassian MCP](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/) · [Herramientas](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/supported-tools/).

**Conectar ACLI.** Si tu organización bloqueó MCP y permite ACLI, elegí **ACLI** en `nexo jira configure`. Nexo usa la sesión que ya tenés en ACLI, tanto con OAuth como con API token. Si necesitás iniciar sesión por primera vez, seguí el método que autorice tu equipo. [Autenticación oficial de ACLI](https://developer.atlassian.com/cloud/acli/reference/commands/jira-auth-login/)

```sh
acli jira auth status
nexo jira configure
nexo doctor
```

Con ACLI seleccionado, probá:

```sh
nexo story jira QA-123
nexo work start QA-123
```

Nexo verifica la cuenta y el sitio activos en ACLI y comprueba que la clave recibida sea la que pediste. El enlace para abrir la historia se arma con el sitio del proyecto, incluso si el campo `self` de Jira apunta a un servicio interno. Podés usar ambos comandos directamente, sin editar ni pasar el JSON por entrada estándar.

Si elegiste MCP con ACLI como alternativa, podés empezar por MCP desde tu asistente. Nexo verifica la sesión de ACLI cuando usás esa alternativa. Si elegiste solo ACLI, `nexo doctor` comprueba la sesión y el sitio activo.

**Login asistido con API token.** Si ACLI está autorizado y OAuth no está disponible, ejecutá `nexo jira login` desde tu terminal. Si configuraste ambos métodos y hubo una falla técnica de MCP, usá `nexo jira login mcp-unavailable`. Ante una denegación, un ticket no visible o falta de consentimiento, resolvé ese bloqueo con el responsable.

1. Nexo comprueba la sesión activa. Si ya corresponde al proyecto, podés seguir con la lectura. Si falta sesión, confirmá que tu organización permite este método.
2. Nexo propone el archivo de entorno del proyecto o `.nexo/local/.env`. En una carpeta sin Git usa la ubicación privada de Nexo. Puede pedirte permiso para agregar una exclusión específica. Si el archivo ya está versionado o sus permisos lo exponen a terceros, resolvelo antes de cargar credenciales.
3. Generá el token según la política del equipo y completá `JIRA_EMAIL` y `JIRA_API_TOKEN` en el archivo indicado, directamente en tu equipo. [Administrar API tokens de Atlassian](https://id.atlassian.com/manage-profile/security/api-tokens)
4. Retomá el comando en la terminal. Antes del login, Nexo pide confirmación para usar el **perfil global de ACLI**. Entrega el token por entrada estándar y verifica el sitio y la cuenta. Volvé a la misma clave de historia si el asistente había quedado esperando. Para un token vencido, revisá su vigencia localmente antes de reintentar.

La referencia oficial documenta el ingreso del token por entrada estándar. Para Windows, Linux y macOS el aislamiento de la sesión y de su almacén de credenciales sigue sin verificar. Nexo requiere confirmación de cambio global en las tres plataformas. Doctor solo consulta el estado. [Referencia de ACLI](https://developer.atlassian.com/cloud/acli/reference/commands/jira-auth-login/)

Conservá en `.nexo/.gitignore` las reglas `/config.yaml`, `/local/` y `/stories/`. Podés compartir los recursos gestionados con el equipo. Compartí el contexto solo con autorización y después de revisar su contenido.

### Azure DevOps

Configurá la organización y proyecto en `nexo init`. Conectá el servidor oficial mediante el mecanismo compatible con tu asistente y tenant:

- Remoto: `https://mcp.dev.azure.com/ORGANIZACION`, con acceso delegado.
- Stdio: comando `npx`, argumentos `-y @azure-devops/mcp ORGANIZACION`. Seguí la variante del proveedor para tu sistema operativo.

Claude Code con el servidor remoto requiere una aplicación pública de escritorio en Microsoft Entra, ID real de aplicación, flujos de cliente público y callback `http://localhost:3118/callback`. El administrador debe autorizar el MCP y los permisos delegados de lectura de work items. Configurá `X-MCP-Readonly: true` y `X-MCP-Toolsets: wit` y completá el acceso desde `/mcp`.

[Guía de Microsoft](https://github.com/microsoft/azure-devops-mcp/blob/main/docs/GETTINGSTARTED.md) · [MCP remoto y Claude Code](https://learn.microsoft.com/en-us/azure/devops/mcp-server/remote-mcp-server#claude-code).

### Markdown local

Probá Nexo sin conectar ningún servicio. Guardá un archivo `historia.md` en tu proyecto:

```md
# Buscar productos

Como usuario, quiero buscar un producto por nombre.

## Criterios de aceptación

- Una búsqueda válida muestra productos coincidentes.
- Si no hay coincidencias, se muestra un mensaje.
```

O copiá la [historia de ejemplo de GitHub](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/examples/qa/historia.md). Pedile al asistente que revise el archivo o ejecutá:

```sh
nexo story local historia.md
nexo work start local historia.md
```

## Trabajá una historia

Dentro del proyecto inicializado, abrí Codex o Claude Code y pedile **«Auditar QA-123»**. Confirmá las dudas que afecten al esperado y revisá el plan preliminar. El asistente actualiza las referencias remotas autorizadas mediante fetch, contrasta las capas y ajusta la matriz con los riesgos que encuentre. Los resultados de ejecución incluyen ambiente y evidencia. Podés pausar y retomar por clave, elegir casos para automatizar (también los que fallaron) o continuar en Chrome con los casos de frontend. Si la sesión carece de navegador nativo, el asistente te ofrece el runner visible del proyecto. Si querés reportar un defecto, revisá el texto y el vínculo antes de autorizar su envío.

Antes de leer la historia, el asistente comprueba la configuración, la memoria Engram y el origen elegido. Si falta acceso o una configuración indispensable, te guía para resolverla y retoma la misma clave. No hace un relevamiento completo ni pide conexiones de prueba antes de conocer la historia. Una historia no visible o un permiso denegado no implican cambiar de cuenta o integración.

Con `delegation: auto`, cuando corresponde un trigger del catálogo, el coordinador solicita al host el agente nativo especializado. Preparar un paquete con `nexo delegate` no es ejecutarlo. Para contrastar un hallazgo con `finding-review`, le pasa el ID del caso, el criterio, el detalle propuesto y la evidencia original. El revisor devuelve `confirma`, `refuta` o `dudoso` con referencias. El coordinador contrasta y registra los resultados, conserva Chrome visible y todas las autorizaciones y decide PASS/FAIL/descartado. Si el agente no está disponible, sigue en la sesión principal e informa el motivo; no afirma una revisión independiente. Podés elegir `off` en la sección **Delegación automática** de `nexo setup`. El reporte distingue las delegaciones efectivamente registradas.

También podés pedir una sola actividad.

| Paso | Qué pedirle al asistente |
|---|---|
| Leer y revisar | «Abrí QA-123 y revisá los criterios de aceptación». |
| Auditar | «Identificá los cambios y posibles afectaciones entre repositorios». |
| Diseñar | «Proponé escenarios de prueba trazables a los criterios». |
| Preparar y ejecutar | «Validá los casos acordados en QA con las herramientas existentes». |
| Resumir | «Mostrame PASS, FAIL, pendientes, bloqueados y hallazgos». |
| Automatizar | «Incorporá los casos que seleccioné y revisá su cobertura». |

### Acuerdo de equipo para nombrar las ramas

Para que Nexo pueda identificar los desarrollos de una historia entre repositorios, acordá con tu equipo que las ramas de desarrollo incluyan la clave exacta de la historia o subtarea correspondiente. Por ejemplo, para QA-123, usá `QA-123/buscar-producto` o `feature/QA-123-buscar-producto` en los repositorios que implementen ese trabajo. No es necesario imponer un prefijo o formato completo: lo importante es conservar el ID.

Nexo busca también las claves en los mensajes de commit y las referencias de PR disponibles. Las relaciones entre componentes permiten considerar consumidores aunque no tengan una rama de esa historia. Si la asociación no es clara, Nexo pide el dato que falta. Las ramas de validación son las referencias Git confirmadas durante la configuración; no hay que renombrarlas por historia. El análisis de una rama no garantiza que ese commit esté desplegado.

Si QA-100 tiene criterios y sus subtareas QA-101 y QA-102 identifican el trabajo de backend y frontend, pedí «Auditar QA-100». Nexo usa las claves directas de la historia guardada y busca ramas y commits en los clones autorizados. En cada fila de `scope`, `matchedKeys` identifica las claves encontradas. Cuando hay varias y hay commits, `commitKeys[i]` indica cuáles aparecen en el mensaje de `commits[i]`. Cada rama se identifica por su nombre en `candidates`. La matriz y el reporte corresponden a QA-100.

Consultá `coverage.subtasks` si faltan metadatos o referencias. Cuando Jira cambie esas asociaciones, actualizá la historia con `work start`. `subtaskChange` señala las altas y bajas para revisar la cobertura con los resultados ya registrados. Si pedís auditar directamente una subtarea, su clave identifica esa auditoría.

Indicá el ambiente de prueba autorizado antes de ejecutar. Nexo reutiliza fixtures, helpers, conectores de datos y navegadores existentes. La preparación que modifica datos requiere autorización para ese caso y ambiente.

**Un hallazgo de código no equivale a un FAIL.** PASS y FAIL corresponden a resultados observados; los casos que no se ejecutaron quedan pendientes o bloqueados.

En QA funcional podés terminar con los resultados. Si tenés un framework, elegí qué casos automatizar; los cambios sobre pruebas existentes requieren autorización.

## Retomar una historia

Las historias, aclaraciones, casos y resultados se guardan localmente en `.nexo/stories/`. No necesitás mantener el mismo chat abierto.

Al cerrar una auditoría, Nexo te sugiere revisar sus reglas funcionales aunque todos los casos pasen o se descarte el último hallazgo. Si dejaste esa revisión pendiente, al iniciar otra auditoría del mismo proyecto te muestra el prompt para retomarla, sin frenar el trabajo actual:

> Nexo, lista las reglas funcionales de QA-123 para revisar cuales debemos incorporar, actualizar o retirar de Engram.

Las propuestas requieren tu aprobación explícita. La revisión queda confirmada solo después de guardar todos los cambios aprobados o cuando confirmás que no hay cambios que hacer. Las auditorías históricas sin el indicador no generan recordatorios retroactivos.

> Retomá la historia QA-123 y mostrame qué quedó pendiente de validar.

Si utilizás el CLI directamente, los comandos aceptan la clave de la historia o la identidad canónica devuelta por `work start`.

```sh
nexo work context QA-123 functional-audit
nexo work progress QA-123 --open
nexo validate QA-123 --latest
```

Si cambia la historia, volvé a leerla desde su origen. Nexo conserva las revisiones y señala qué debe revisarse; los resultados anteriores no se trasladan automáticamente a la nueva versión.

## Comandos para el trabajo por historia

El asistente puede invocar estos comandos durante el flujo habitual:

| Comando | Uso |
|---|---|
| `nexo story local historia.md` | Leer Markdown. |
| `nexo work start local historia.md` | Guardar la historia y obtener su identidad. |
| `nexo work start jira QA-123 --acli` | Leer y guardar mediante ACLI. |
| `nexo work context IDENTIDAD functional-audit` | Obtener las referencias de una actividad. |
| `nexo work resume QA-123` | Ver avances abiertos, cantidad de cerrados y cambios por repositorio. Con `--full` obtenés la salida completa. En `work start` también podés usar `--full` para ver los IDs del inventario. |
| `nexo work story QA-123` | Leer descripción, criterios con sus IDs y hasta 200 caracteres por comentario. Con `--full` obtenés el snapshot original completo. |
| `nexo work progress QA-123 [--open]` | Consultar el último avance por ID de la revisión vigente. |
| `nexo work record QA-123 [--full]` | Registrar avances. Devuelve el ID, estado, cantidad de abiertos y próximo paso. |
| `nexo audit QA-123 finding [--full]` | Registrar un hallazgo o conclusión y recibir una confirmación breve. Con `--full` o `audit QA-123 summary` obtenés el reporte completo. |
| `nexo schema audit finding` | Ver el ejemplo de entrada, campos y reglas. Usá `nexo schema` para listar todas las acciones. |
| `nexo audit QA-123` | Consultar repositorios y ramas candidatas de una historia. |
| `nexo audit IDENTIDAD REPO BASE CAMBIO` | Comparar referencias Git confirmadas. |
| `nexo validate IDENTIDAD` | Consultar casos con su historial de intentos. Agregá `--latest` para ver el último intento de cada caso vigente. |
| `nexo results reporte.json` | Normalizar resultados de Playwright en JSON. |

### Referencia para integraciones y resultados

Con MCP, el asistente puede pasar el objeto original por entrada estándar a `nexo story jira` o `nexo story azure` para normalizarlo; a `nexo work start jira QA-123` o `nexo work start azure 123` para guardarlo. Los criterios personalizados requieren identificar su significado en el proyecto.

Consultá `nexo schema validate observe` y reemplazá la revisión del ejemplo por la vigente. Pasá el JSON por stdin. Para resultados de una corrida de reporter, `nexo schema validate import` muestra el formato con `cases` y `runId`.

Para registrar varios avances, hallazgos o casos, enviá un arreglo de objetos a una sola acción. En validación admiten arreglos `plan`, `design`, `revise`, `observe`, `block`, `select` y `link`. La respuesta incluye los IDs guardados en orden. Si falla un elemento, el error indica su posición desde 1 y se conserva el estado anterior al lote. Para obtener la respuesta completa posterior al último elemento, agregá `--full`.

Los artefactos privados y referencias permanecen locales. No guardes credenciales ni datos innecesarios.
