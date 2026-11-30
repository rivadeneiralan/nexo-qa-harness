# NEX-05 — Adaptación a Codex y Claude Code

**Como** usuario de Codex o Claude Code, **quiero** abrir mi asistente normalmente con mi cuenta **para** trabajar con Nexo sin otra suscripción de API ni un motor adicional.

## Alcance

- Verificar documentación oficial actual de Codex y Claude Code sobre instrucciones de proyecto, skills, integración de herramientas y autenticación nativa.
- Fuente canónica de skills en Markdown con frontmatter name/description; instalar desde esa fuente en ubicaciones nativas de cada asistente seleccionado (por ejemplo `.agents/skills` y `.claude/skills` si siguen siendo las rutas admitidas).
- Mantener instrucciones comunes y adaptaciones específicas pequeñas. Conservar `AGENTS.md`, `CLAUDE.md` y configuraciones existentes; no duplicar contenido si ya está instalado.
- Usar la sesión autenticada del asistente: el usuario inicia sesión mediante su procedimiento oficial y abre Codex/Claude Code desde el proyecto. Nexo no administra credenciales del modelo, no lee sus archivos de autenticación ni hace llamadas directas de LLM.
- Disponibilidad de herramientas, skills e instrucciones comprobable por `doctor` sin acceder a secretos. No dar la sesión por autenticada únicamente porque un ejecutable fue detectado.
- Aprovechar subagentes nativos solo cuando se necesite independencia de revisión; si el host no los ofrece, pedir revisión explícita o informar el límite.

## Criterios de aceptación

- [x] Se configuran Codex, Claude Code o ambos, sin exigir el otro.
- [x] Las skills instaladas son reconocidas por los mecanismos nativos de los asistentes seleccionados, con verificación manual documentada si la máquina carece de sesión real.
- [x] Reinstalar no borra ni duplica instrucciones de usuario.
- [x] Ninguna ruta de código solicita una API key de IA, extrae tokens de suscripción o llama a OpenAI/Anthropic directamente.
- [x] Las pruebas automatizadas no requieren cuentas ni consumo de IA; documentación separa pruebas automatizadas y validación real.

## Referencias oficiales a consultar

- https://developers.openai.com/codex/
- https://code.claude.com/docs/
- https://agentskills.io/specification
- Referencia conceptual: https://github.com/upex-galaxy/agentic-qa-boilerplate

## Verificación

Documentación oficial consultada y procedimiento manual en docs/asistentes.md. Pasaron npm run typecheck, npm run build y npm test (15 pruebas). Instalación nativa individual y conjunta; reconocimiento en sesiones reales pendiente.
