# Decisiones del producto

Confirmadas durante la planificación (30/11/2026):

| ID | Decisión |
|---|---|
| D-01 | Nombre: Nexo. CLI: `nexo`. Repositorio de implementación: `nexo-qa-harness`. |
| D-02 | Código simple, funciones claras y acotadas, comentarios breves; evitar sobreingeniería. |
| D-03 | TypeScript, Node.js y Clack para la terminal interactiva; configuración local declarativa. |
| D-04 | Tres modos: Seed, Adopt y Libre; mismo core para todos. |
| D-05 | Catálogo Git externo predeterminado mediante `nexo configure`. En `init`, al elegir una plantilla, se puede usar ese catálogo o indicar otro para el proyecto sin cambiar el global. No se exige un nombre de repositorio concreto. Esta decisión reemplaza la restricción inicial de NEX-03 (NEX-12, 30/11/2026). |
| D-06 | Catálogo dinámico externo: la organización modifica las semillas sin cambiar Nexo. No sincronizar código de frameworks ya creados. |
| D-07 | Adopt respeta el framework existente; Libre trabaja sin framework. Seed y Adopt comparten discovery. |
| D-08 | Codex y Claude Code exclusivamente mediante sesiones autenticadas nativas. Sin API keys de modelos, sin llamadas directas de Nexo a LLM, sin copiar tokens ni implementar un runtime propio. |
| D-09 | MVP de historias: Jira, Azure DevOps y archivos locales; OAuth/autenticación delegada cuando corresponda. |
| D-10 | Sin servidor permanente propio, DB, dashboards, telemetría central ni memoria vectorial. |
| D-11 | Skills como fuente común, contexto bajo demanda, adaptadores pequeños y automatización determinística cuando no haga falta IA. |
| D-12 | El catálogo puede declarar tecnologías y descripción opcionales por plantilla. Nexo muestra y conserva esos metadatos sin imponer una lista de tecnologías y mantiene compatibilidad con catálogos existentes. |

## Decisiones técnicas propuestas

Los nombres internos de directorios y esquemas del documento de arquitectura son una propuesta inicial para facilitar la implementación, no una obligación de diseño rígido. Se pueden ajustar con justificación breve si existe una alternativa más simple y compatible. La URL real del catálogo de plantillas, los tenants Jira/Azure y los detalles de registro OAuth los suministra el responsable durante la configuración; no inventarlos ni crear cuentas/proyectos remotos.

La disponibilidad de un conector o modalidad OAuth concreta depende del proveedor y del entorno corporativo. Verificar documentación oficial y preferir integración nativa disponible. Si requiere registro de una aplicación o permisos del administrador, documentar exactamente lo que falta y no fingir una autenticación exitosa. No introducir un servicio OAuth propio sin acordarlo.
