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

## Memoria opcional con Engram

Engram permite recordar aprendizajes y decisiones entre sesiones. No reemplaza los requisitos originales ni los archivos de trabajo de Nexo.

1. Elegí **Memoria local con Engram** en `nexo init` o ejecutá `nexo memory enable`.
2. Si falta el binario en Windows x64 o ARM64, podés elegir **Descargar Engram 3.7.2 desde GitHub**. Nexo verifica el SHA-256 y coloca `engram.exe` en `%APPDATA%\npm` si esa carpeta ya está en tu PATH y permite escritura. Revisá el destino antes de elegir. También podés instalarlo con Homebrew o Go cuando el asistente detecta uno de esos gestores. También podés descargar la versión estable para tu sistema, colocar el ejecutable en una carpeta de tu PATH y elegir **Ya lo instalé, volver a comprobar**. En Windows el archivo es `engram.exe`. Si cambiaste el PATH, elegí **Recordarme que lo conecte después**, abrí otra terminal y ejecutá `nexo memory enable`. [Instalación oficial](https://github.com/Gentleman-Programming/engram/blob/main/docs/INSTALLATION.md).
3. Reiniciá el asistente, autorizá el servidor `nexo-engram` cuando corresponda y revisá su estado con `/mcp` y `nexo doctor`.

Probá guardar un aprendizaje no sensible, cerrá la sesión y pedile al asistente que lo recupere. Comprobá que `mem_current_project` coincida con el proyecto configurado antes de consultar o guardar memorias.

Engram utiliza almacenamiento local (por defecto `~/.engram`). Nexo registra el transporte stdio, verifica soporte de `--tools` y `--project`, y establece `ENGRAM_CLOUD_AUTOSYNC=0` para ese servidor. No instala hooks ni plugins de captura automática. Revisá las otras sincronizaciones que hayas configurado.

Para desconectarlo, ejecutá `nexo memory disable` y reiniciá el asistente. Los recuerdos no se eliminan y podés seguir trabajando con archivos locales.

[Guía oficial de Engram](https://github.com/Gentleman-Programming/engram/blob/main/docs/AGENT-SETUP.md)

## Actividades y subagentes

Consultá las actividades disponibles con:

```sh
nexo activities
nexo activities automation-review
```

Nexo recomienda un modelo y esfuerzo para el **subagente especializado**. Tu conversación principal conserva su configuración.

> Revisá de forma independiente la automatización de esta historia. Contrastá criterios, código y resultados de pruebas.

El coordinador puede preparar `nexo delegate automation-review IDENTIDAD` y utilizar el agente nativo con las referencias pertinentes, sin transferir todo el historial.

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
