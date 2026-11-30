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
| D-10 | Sin servidor permanente propio, base de datos propia, dashboards, telemetría central ni memoria vectorial. Engram opcional según D-14. |
| D-11 | Skills como fuente común, contexto bajo demanda, adaptadores pequeños y automatización determinística cuando no haga falta IA. |
| D-12 | El catálogo puede declarar tecnologías y descripción opcionales por plantilla. Nexo muestra y conserva esos metadatos sin imponer una lista de tecnologías y mantiene compatibilidad con catálogos existentes. |
| D-13 | Jira Cloud: MCP oficial o ACLI oficial, elegibles por proyecto. ACLI puede utilizarse sin MCP cuando esté autorizado; fallback únicamente por indisponibilidad técnica y dentro de los permisos del usuario. Solo lectura. |
| D-14 | Engram es una integración opcional de memoria local para ambos asistentes. Reutilizar su almacenamiento y protocolo oficiales; no crear base de datos ni servicio de memoria propio. Sin sincronización externa por defecto. |
| D-15 | Separar memoria del proyecto, artefactos de trabajo por historia y contexto por actividad. Preservar requisitos, decisiones y evidencias originales fuera de la memoria resumida. La memoria corporativa compartida es una evolución futura pendiente de aprobación, no parte de esta etapa. |
| D-16 | Un catálogo declarativo y versionado relaciona actividades, modelos y esfuerzo recomendados por proveedor. Alan actualiza manualmente el catálogo y `nexo update` distribuye sus cambios. No detectar ni adoptar automáticamente nuevos modelos. |
| D-17 | El modelo y esfuerzo recomendados se aplican al subagente nativo especializado con contexto acotado e independiente cuando esté disponible. El agente principal conserva su configuración y conversación; no duplicar el selector nativo ni crear un runtime de LLM. Operaciones determinísticas sin razonamiento adicional. Si no se verifica el aislamiento o la selección efectiva, informarlo. |
| D-18 | Evaluar calidad, consumo y tiempo con un benchmark reproducible de QA. Las recomendaciones iniciales son provisionales; los cambios son manuales, respaldados por evidencia, sin escalamiento automático ilimitado. |
| D-19 | Nexo puede consultar repositorios del producto (backend, frontend, BFF, microservicios, etc.) seleccionados por el QA, independientemente del repositorio de automatización. Discovery local acotado, configuración de rutas privada y acceso dentro de los permisos vigentes. |
| D-20 | El QA indica primera y segunda rama de prueba (segunda opcional), con excepciones por repositorio. No imponer nombres de ramas ni equiparar una rama Git con la versión desplegada de un ambiente. |
| D-21 | Priorizar las capacidades del framework, herramientas y asistente existentes. Las utilidades adicionales son opcionales, se habilitan bajo demanda cuando aportan una capacidad faltante y no duplican frameworks instalados. |
| D-22 | Estandarizar auditoría funcional de historias, análisis de impacto entre repositorios, diseño de escenarios, preparación de datos y ejecución funcional; automatizar los casos seleccionados por el QA. Hallazgos de análisis y resultados observados se mantienen separados. No modificar repositorios del producto ni tickets al auditar. |
| D-23 | Los ambientes, las conexiones de datos y los casos de ejecución se limitan a recursos de prueba autorizados. La futura fuente corporativa de reglas y dependencias será complementaria; su implementación y actualización vía CI quedan pendientes de aprobación del equipo. |

## Decisiones técnicas propuestas

Los nombres internos de directorios y esquemas del documento de arquitectura son una propuesta inicial para facilitar la implementación, no una obligación de diseño rígido. Se pueden ajustar con justificación breve si existe una alternativa más simple y compatible. La URL real del catálogo de plantillas, los tenants Jira/Azure y los detalles de registro OAuth los suministra el responsable durante la configuración; no inventarlos ni crear cuentas/proyectos remotos.

La disponibilidad de un conector o modalidad OAuth concreta depende del proveedor y del entorno corporativo. Verificar documentación oficial y preferir integración nativa disponible. Si requiere registro de una aplicación o permisos del administrador, documentar exactamente lo que falta y no fingir una autenticación exitosa. No introducir un servicio OAuth propio sin acordarlo.
