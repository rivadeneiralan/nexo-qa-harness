# Verificación con una cuenta del equipo

Inicializá un proyecto temporal, seleccioná el asistente y ejecutá `nexo doctor`. En Codex iniciá sesión con ChatGPT y abrí el proyecto. En Claude Code ejecutá `claude` desde la raíz y completá el acceso con tu cuenta autorizada. Los conectores se habilitan en el host mediante su configuración nativa de herramientas.

En una sesión nueva buscá `project-discovery` en el selector de skills de Codex o invocá `/project-discovery` en Claude Code. Pedí que identifique el modo y cite un hecho observable del proyecto. Contrastá la respuesta con los archivos y repetí con el segundo asistente. La instalación de archivos se prueba offline. El reconocimiento y la respuesta de una sesión real requieren esta comprobación.

Referencias oficiales de Codex. [Skills](https://developers.openai.com/codex/skills/) · [Instrucciones](https://developers.openai.com/codex/guides/agents-md/) · [Acceso](https://developers.openai.com/codex/auth/) · [MCP](https://developers.openai.com/codex/mcp/).

Referencias oficiales de Claude Code. [Skills](https://code.claude.com/docs/en/skills) · [Memoria](https://code.claude.com/docs/en/memory) · [Acceso](https://code.claude.com/docs/en/authentication) · [MCP](https://code.claude.com/docs/en/mcp). [Especificación de Agent Skills](https://agentskills.io/specification).

## Memoria opcional

Elegí Engram entre las integraciones de `nexo init` o ejecutá `nexo memory enable`. Instalá el binario oficial si decidís usarlo. Nexo registra el transporte stdio en la configuración del proyecto de los asistentes elegidos y conserva la identidad nativa de `.engram/config.json`. No instala plugins ni hooks de captura. Engram guarda los datos en su directorio local (por defecto `~/.engram`). El registro local fija `ENGRAM_CLOUD_AUTOSYNC=0` para el proceso MCP de Nexo. Revisá también las exportaciones, la sincronización y los hooks que hayas configurado por separado en el host. [Instalación](https://github.com/Gentleman-Programming/engram/releases) · [Protocolo oficial](https://github.com/Gentleman-Programming/engram/blob/main/docs/AGENT-SETUP.md).

Reiniciá el asistente, confiá en el proyecto si corresponde y autorizá el servidor `nexo-engram`. Comprobá su estado en `/mcp` y compará `mem_current_project` con `memory.project`. Nexo consulta `engram version` y `engram help` antes de registrar el servidor. Comprueba que el comando MCP anuncie `--tools` y `--project`. La disponibilidad de las herramientas y el ámbito efectivos se comprueban en la sesión. [Referencia de Engram 3.7.2](https://github.com/Gentleman-Programming/engram/tree/v3.7.2). Si falta alguna o el ámbito es ambiguo, seguí con los archivos. Filtrá cada búsqueda por proyecto y relevancia. Guardá solo hechos confirmados, con su fuente. Para probar recuperación usá un aprendizaje sintético, abrí una sesión nueva y verificá que la búsqueda acotada a otro proyecto no lo devuelva. Con `nexo memory disable` y un reinicio desconectás el servidor y conservás los recuerdos.

## Actividades

Usá `nexo activities` o `nexo activities test-design` para consultar las actividades de tu modo, las fuentes habilitadas y el motivo de la recomendación por asistente. La política aplica al subagente. El trabajo determinístico usa la herramienta directamente. Antes de delegar, comprobá las opciones disponibles en la cuenta y respetá las restricciones del host. Si el modelo o esfuerzo no está disponible, explicá la limitación y ofrecé la configuración del host en una sesión separada. El CLI no observa el modelo efectivo.

Alan mantiene `resources/activities.yaml`. Cada cambio lleva versión, fecha, fuentes y motivo. Las recomendaciones iniciales son provisionales. Probá el catálogo y distribuí su versión mediante `nexo update`. [OpenAI Docs](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Configuración de modelos de Claude Code](https://code.claude.com/docs/en/model-config).

## Delegación nativa

Pedile al coordinador «Revisá la automatización de esta historia de forma independiente». El coordinador prepara `nexo delegate automation-review IDENTIDAD`, agrega el objetivo y las restricciones, y pide una instancia nueva del agente indicado con esas referencias. Para relevamiento usá `nexo delegate project-discovery`. El paquete contiene referencias a archivos. El coordinador agrega las rutas de diffs y resultados originales registradas en las notas de la historia. No transfieras la conversación, memoria completa ni razonamientos de otro agente.

En Codex, revisá el TOML en `.codex/agents/` y la actividad de la sesión. Los permisos y servidores MCP se heredan del principal. Si se requiere solo lectura garantizada, usá una sesión separada con `codex --sandbox read-only`, herramientas externas de solo lectura y las aprobaciones vigentes. En Claude Code, revisá `.claude/agents/`, `/agents` y `/tasks`; desde 2.1.242 esta última vista permite comprobar modelo y esfuerzo del subagente. El revisor tiene habilitados Read, Grep y Glob. La disponibilidad depende de la cuenta, versión y políticas.

Comprobá el aislamiento con un dato sintético irrelevante presente solo en el principal y una revisión basada en el snapshot original. Si el host hereda el historial o no expone la configuración efectiva, indicá qué pudiste observar. Usá la skill en una sesión nueva cuando falte delegación. Las afirmaciones del revisor requieren contraste con la evidencia. [Agentes de Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Agentes de Claude Code](https://code.claude.com/docs/en/sub-agents).

Al abrir un proyecto nuevo en Codex, revisá que la sesión confíe en esa carpeta antes de pedir una delegación. En un proyecto sin confianza, Codex puede desactivar la configuración local aunque el usuario ya esté autenticado. Podés consultar las instrucciones del agente en `.codex/agents/`. [Agentes de Codex](https://developers.openai.com/codex/subagents/)
