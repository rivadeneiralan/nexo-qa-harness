# Decisiones del producto

Confirmadas durante la planificación (30/11/2026):

| ID | Decisión |
|---|---|
| D-01 | Nombre: Nexo. CLI: `nexo`. Repositorio de implementación: `nexo-qa-harness`. |
| D-02 | Código simple, funciones claras y acotadas, comentarios breves; evitar sobreingeniería. |
| D-03 | TypeScript, Node.js y Clack para la terminal interactiva; configuración local declarativa. |
| D-04 | Tres modos: Seed, Adopt y Libre; mismo core para todos. |
| D-05 | Fuente única de semillas: repositorio Git `nexo-qa-seeds`, configurado una vez mediante `nexo configure`. No hay selector de origen en `init`. |
| D-06 | Catálogo dinámico externo: la organización modifica las semillas sin cambiar Nexo. No sincronizar código de frameworks ya creados. |
| D-07 | Adopt respeta el framework existente; Libre trabaja sin framework. Seed y Adopt comparten discovery. |
| D-08 | Codex y Claude Code exclusivamente mediante sesiones autenticadas nativas. Sin API keys de modelos, sin llamadas directas de Nexo a LLM, sin copiar tokens ni implementar un runtime propio. |
| D-09 | MVP de historias: Jira, Azure DevOps y archivos locales; OAuth/autenticación delegada cuando corresponda. |
| D-10 | Sin servidor permanente propio, DB, dashboards, telemetría central ni memoria vectorial. |
| D-11 | Skills como fuente común, contexto bajo demanda, adaptadores pequeños y automatización determinística cuando no haga falta IA. |

## Decisiones técnicas propuestas

Los nombres internos de directorios y esquemas del documento de arquitectura son una propuesta inicial para facilitar la implementación, no una obligación de diseño rígido. Se pueden ajustar con justificación breve si existe una alternativa más simple y compatible. La URL real de `nexo-qa-seeds`, los tenants Jira/Azure y los detalles de registro OAuth los suministra el responsable durante la configuración; no inventarlos ni crear cuentas/proyectos remotos.

La disponibilidad de un conector o modalidad OAuth concreta depende del proveedor y del entorno corporativo. Verificar documentación oficial y preferir integración nativa disponible. Si requiere registro de una aplicación o permisos del administrador, documentar exactamente lo que falta y no fingir una autenticación exitosa. No introducir un servicio OAuth propio sin acordarlo.
