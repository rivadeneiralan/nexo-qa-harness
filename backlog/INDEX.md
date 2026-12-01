# Backlog de implementación — Nexo

Las historias contienen alcance y criterios de aceptación. El índice registra el estado y, cuando corresponde, la limitación de validación. No conservar informes ni archivos de evidencia de implementación en el repositorio.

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
| NEX-13 | [Jira mediante MCP y ACLI](NEX-13-jira-access.md) | 02, 05, 06, 07 | Verificada offline. Sin ACLI local ni ticket de prueba autorizado |
| NEX-14 | [Memoria local opcional con Engram](NEX-14-engram.md) | 05, 08 | Verificada offline. Recuperación entre sesiones pendiente en ambos hosts |
| NEX-15 | [Memoria de trabajo y contexto por historia](NEX-15-story-context.md) | 07, 13, 14 | Verificada offline. Recuperación comprobada desde el CLI |
| NEX-16 | [Catálogo de actividades y recomendaciones de ejecución](NEX-16-execution-policy.md) | 05, 07, 15 | Verificada offline |
| NEX-17 | [Ejecución nativa con subagentes y contexto acotado](NEX-17-native-agents.md) | 14, 15, 16 | Probada delegación en esta sesión de Codex. Carga autenticada en CLI y Claude pendiente |
| NEX-18 | [Evaluación reproducible de calidad y consumo](NEX-18-benchmark.md) | 15, 16, 17 | Evaluador verificado offline. Comparación con consumo autorizado pendiente |
| NEX-19 | [Repositorios del producto y ramas de prueba](NEX-19-product-repositories.md) | 02, 04, 08, 10 | Verificada con Git local en Windows |
| NEX-20 | [Discovery y reutilización de capacidades existentes](NEX-20-capability-discovery.md) | 04, 05, 19 | Verificada con proyectos sintéticos en Windows |
| NEX-21 | [Auditoría funcional de historias y análisis de impacto](NEX-21-functional-audit.md) | 13, 15, 16, 17, 19, 20 | Verificada con historia y dos repositorios sintéticos |
| NEX-22 | [Preparación de datos y validación funcional asistida](NEX-22-functional-validation.md) | 07, 15, 17, 20, 21 | Verificada con ejecución local sintética. Sin ambiente externo autorizado |
| NEX-23 | [Utilidades complementarias de QA bajo demanda](NEX-23-optional-utilities.md) | 08, 16, 20, 22 | Verificada con PICT 3.7.4 y Faker.js 10.1.0. Web y mobile sin sesión de prueba externa |

Cada historia incluye criterios de aceptación. Implementar y verificar incrementalmente; no crear infraestructura extra para completar una historia.
