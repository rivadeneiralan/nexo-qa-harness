# Backlog de implementación — Nexo

La evidencia de verificación figura al pie de cada historia.

## Lectura obligatoria

1. [Plan](plan.md): objetivo, límites y definición del MVP.
2. [Arquitectura](architecture.md): contratos, límites y estructura propuesta.
3. [Decisiones](decisions.md): decisiones confirmadas y pendientes.

## Orden recomendado

| ID | Historia | Dependencias | Estado |
|---|---|---|---|
| NEX-01 | [Fundación del CLI](NEX-01-cli.md) | — | Verificada |
| NEX-02 | [Configuración global y diagnóstico](NEX-02-config.md) | 01 | Verificada |
| NEX-03 | [Inicialización y catálogo de semillas](NEX-03-init-seed.md) | 02 | Verificada |
| NEX-04 | [Adopción y modo Libre](NEX-04-adopt-libre.md) | 03 | Verificada |
| NEX-05 | [Compatibilidad Codex y Claude](NEX-05-agents.md) | 03, 04 | Verificada offline |
| NEX-06 | [Integraciones de historias](NEX-06-integrations.md) | 02, 05 | Verificada offline |
| NEX-07 | [Skills de QA](NEX-07-skills.md) | 04, 05, 06 | Verificada offline |
| NEX-08 | [Actualizaciones y comprobación integral](NEX-08-release.md) | 01–07 | Verificada en Windows y Linux |
| NEX-09 | [Identidad visual de la CLI](NEX-09-logo.md) | 08 | Verificada en Windows |
| NEX-10 | [Tono y mensajes de Nexo](NEX-10-voice.md) | 09 | Verificada en Windows y Linux |
| NEX-11 | [Preparar Nexo para GitHub](NEX-11-publication.md) | 01-10 | Publicada; revisión visual en GitHub pendiente |
| NEX-12 | [Catálogo flexible de plantillas](NEX-12-flexible-seeds.md) | 02, 03, 04, 08, 10 | Verificada en Windows |

Cada historia incluye criterios de aceptación. Implementar y verificar incrementalmente; no crear infraestructura extra para completar una historia.
