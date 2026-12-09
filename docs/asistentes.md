# Codex, Claude Code y memoria local

[Volver al README](../README.md)

## Empezá con tu asistente

1. Elegí Codex, Claude Code o ambos durante `nexo init`.
2. Entrá a la raíz del proyecto inicializado y ejecutá `nexo doctor`.
3. Abrí `codex` o `claude` e iniciá sesión con tu cuenta.
4. Si el asistente solicita confiar en el proyecto, evaluá y autorizá ese acceso. En Codex, un proyecto sin confianza puede tener los agentes locales deshabilitados.
5. Pedile «Auditar QA-123» con la clave de tu historia. En la primera auditoría el asistente completa el relevamiento. Si un caso requiere configuración, te indica el archivo local y los nombres pendientes. Completá los valores en tu equipo y retomá con la misma clave.

Los conectores se configuran mediante los mecanismos nativos del asistente. No necesitás otra API key ni cambiar de aplicación.

[Codex](https://developers.openai.com/codex/) · [Claude Code](https://code.claude.com/docs/en/overview)

## Preferencias operativas del equipo

Si tu proyecto usa un comando propio, podés crear `.nexo/hosts/local.md`. Por ejemplo, «Para ejecutar los casos web desde la raíz, usá `npm run qa:web`». Codex y Claude Code consultan el mismo archivo. Nexo lo deja bajo control del equipo al instalar, actualizar o quitar un asistente.

Guardá ahí solo preferencias operativas sin secretos y compartilas cuando estén autorizadas para todo el equipo. Los permisos, las aprobaciones y la evidencia de ejecución siguen vigentes. El relevamiento del proyecto y sus capacidades sigue en `.nexo/context/project.md` y `.nexo/context/testing.md`.

## Memoria local con Engram

Los tres modos de Nexo usan Engram 3.7.2. Al empezar `nexo init`, Nexo comprueba que el ejecutable arranque y que el servidor MCP ofrezca búsqueda, lectura, escritura y actualización con ámbito de proyecto. Si falta Engram, elegí la descarga oficial, instalalo manualmente o cancelá y retomá la configuración después. [Release y huellas oficiales](https://github.com/Gentleman-Programming/engram/releases/tag/v3.7.2).

La descarga directa admite Windows, Linux/WSL y macOS en x64 y ARM64. Nexo verifica SHA-256, extrae el ejecutable con tar y comprueba su MCP antes de colocarlo en la carpeta mostrada. En Windows usa `%APPDATA%\\npm`. En Unix busca `~/.local/bin` o `~/bin` en el PATH. Si la carpeta aún no está en el PATH, agregala y abrí una terminal nueva. Si la política de tu equipo bloquea la descarga, usá una instalación autorizada de la misma versión. El wizard también reconoce Go y Homebrew cuando están disponibles.

Reiniciá Codex o Claude Code desde el proyecto, autorizá `nexo-engram` y verificá con `mem_current_project` que su identidad coincida con `memory.project` en `.nexo/config.yaml`. Nexo usa el transporte local stdio, con sincronización automática desactivada. La integración del host expone la consulta de identidad. Los comandos de Nexo consultan y guardan las reglas por el mismo protocolo. Si el host deniega acceso, resolvé el permiso antes de retomar. `nexo doctor` comprueba el registro y el transporte local. La autorización del host se verifica en su sesión. En Codex, la configuración MCP del proyecto requiere que confíes en esa carpeta. [OpenAI Docs sobre MCP](https://developers.openai.com/codex/mcp/).

### Actualizar un proyecto y sus reglas

Ejecutá `nexo update` para actualizar los recursos o `nexo memory enable` para reparar la conexión. Nexo verifica las reglas anteriores de `.nexo/context/reglas.json` y conserva el archivo como respaldo. Cada lectura aprobada debe coincidir con su texto, identidad, tema y huella original. Si hay una colisión, la migración se detiene. Revisá las fuentes y reintentá con `nexo learning migrate`. La configuración, las revisiones, los resultados y la matriz conservan sus ubicaciones.

Pedile al asistente que te muestre la regla propuesta, su alcance, su fuente y la validación que la respalda. Podés corregirla, rechazarla o postergarla. La propuesta queda en la historia. Tras tu aprobación, `nexo learning confirm` recibe por entrada estándar un objeto JSON con `id`, `topic`, `text`, `source` (archivo relativo), `confirmed: true` y `shareable: true`. Para cambiarla o retirarla, consultá `nexo learning show ID` y agregá la `version` vigente. `nexo learning retire` acepta los mismos campos y conserva las versiones en Engram. Si cambió el requisito, citá la nueva fuente.

Para una consulta específica usá `nexo learning recall TEMA`. Las actividades de auditoría, requisitos, diseño y regresión reciben hasta ocho reglas pertinentes con versión, alcance, fuente y estado de esa fuente. Una selección vacía permite continuar con los criterios de la historia. Una fuente modificada requiere revisión con el QA.

## Actividades y subagentes

Consultá las actividades disponibles con:

```sh
nexo activities
nexo activities automation-review
```

Con `delegation: auto`, el coordinador decide si delegar según los cambios, el riesgo, la incertidumbre y el valor de una revisión independiente. Un solo hallazgo crítico puede justificar `finding-review`. También puede resolver historias grandes en la sesión principal.

El host decide si puede iniciar el agente. Nexo recomienda el modelo y el esfuerzo de cada actividad. Si el host carece de subagentes, el coordinador hace el trabajo en la sesión principal. El máximo global es de tres subagentes en paralelo. Podés continuar por tandas.

En `nexo setup` elegí **Delegación automática** para cambiar la política. También podés editar `delegation: auto` u `off` en `.nexo/config.yaml` y ejecutar `nexo update` para regenerar las instrucciones y las descripciones en ambos hosts.

> Revisá de forma independiente la automatización de esta historia. Contrastá criterios, código y resultados de pruebas.

Para repartir la lectura, consultá `nexo audit CLAVE` y elegí cambios pertinentes o consumidores cuyo contrato pueda verse afectado. Con `nexo delegate functional-audit CLAVE --repo ID [ID ...]` la tanda recorre el inventario una vez. Con un ID recibís el paquete directo. Con varios, combiná `shared` con cada entrada de `packets`. El coordinador conserva `blocked`, la cobertura, los pendientes y los cambios de subtareas. Volvé a preparar la tanda cuando cambien las referencias, las subtareas, el mapa, el inventario o la etapa. Conservá todos los hallazgos y sus referencias. Si necesitás más detalle, consultá la vista indicada en el paquete.

En el paquete, `matchedKeys` identifica las claves encontradas y `commitKeys`, cuando aparece, las vincula por posición con `commits`. Contrastá esos candidatos con `changes`, que enumera los commits integrados en el SHA de `ref`. Para acreditar el despliegue de la segunda etapa, consultá `deployed`. Un repo incorporado después del avance necesita una referencia autorizada para esa etapa.

```mermaid
flowchart TD
    U[Conversación principal] --> N[Actividad solicitada]
    N --> A[Subagente especializado]
    C[Contexto relevante de la historia] --> A
    A --> R[Resultados y referencias]
    R --> U
```

Si el modelo, esfuerzo o subagente recomendado no está disponible, el asistente debe informarlo y utilizar una alternativa compatible. Nexo no comprueba por sí mismo el modelo efectivo.

Las recomendaciones son provisionales. Consultá el [benchmark del repositorio de desarrollo](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/docs/benchmark.md) para conocer cómo se evalúan.

### Comprobar agentes y permisos

- **Codex:** revisá las definiciones en `.codex/agents/` y la actividad de la sesión. Los permisos y MCP se heredan del principal. Para una revisión con solo lectura garantizada, usá una sesión separada con `codex --sandbox read-only`, conectores de solo lectura y las aprobaciones vigentes.
- **Claude Code:** revisá `.claude/agents/`, `/agents` y `/tasks` cuando estén disponibles. El agente revisor se configura con herramientas de lectura.

El aislamiento real y los modelos disponibles dependen del host, la cuenta y su versión. Si no podés comprobar independencia, realizá la revisión en una sesión separada sin darla por verificada.

[Agentes de Codex](https://developers.openai.com/codex/subagents/) · [Agentes de Claude Code](https://code.claude.com/docs/en/sub-agents) · [Modelos y esfuerzo de Claude Code](https://code.claude.com/docs/en/model-config)
