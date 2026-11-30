# NEX-15 - Memoria de trabajo y contexto por historia

**Como** QA, **quiero** iniciar y retomar una historia con contexto relevante y trazable **para** no arrastrar conversaciones anteriores ni perder información necesaria para validar.

## Alcance

- Separar contexto persistente del proyecto, artefactos locales de la historia y contexto temporal de cada actividad. Mantener `.nexo/context/` para convenciones y hechos técnicos y utilizar una ubicación local por identidad de historia (por ejemplo `.nexo/stories/`). Identificar sin colisiones por origen, instancia/proyecto e ID o referencia local; validar rutas.
- Conservar historia original o snapshot fiel de campos recibidos, fuente y revisión/fecha disponible, criterios, aclaraciones, decisiones confirmadas, casos, estado de trabajo y referencias a resultados/evidencias originales. No inventar información no disponible ni reemplazar fuentes por un resumen. Si cambia la historia, detectar cambios relevantes y señalar qué validaciones deben revisarse; preservar trazabilidad de la revisión utilizada.
- Permitir iniciar, retomar y cambiar de historia con las skills existentes desde el asistente, sin reinicializar Nexo. Una historia nueva no incorpora automáticamente conversaciones, casos ni resultados de otra. La memoria del proyecto se recupera selectivamente; Engram es opcional y su conocimiento no tiene prioridad sobre hechos comprobados.
- Definir un contrato mínimo de contexto por actividad con referencias a los archivos relevantes: análisis de requisitos, diseño, automatización, revisión independiente, regresión e informe. El revisor recibe fuentes originales, criterios confirmados, cambios y evidencia, no exclusivamente conclusiones del implementador. No copiar logs completos al prompt si basta una referencia o resumen verificable.
- Mantener artefactos y resultados de trabajo locales, no gestionados ni sobrescritos por `nexo update`; excluir de Git por defecto los artefactos privados de historia sin modificar exclusiones ajenas de forma destructiva. No guardar secretos, datos innecesarios ni publicarlos automáticamente.
- Dejar una separación simple entre conocimiento funcional consultable y memoria de trabajo. Si hay reglas locales confirmadas, asociar su origen y ámbito a las referencias de contexto. No implementar aún un repositorio externo de reglas, API, base corporativa ni sincronización de conocimiento.

## Criterios de aceptación

- [x] Dos historias sintéticas de diferentes orígenes/proyectos o con el mismo ID no comparten artefactos por error; la recuperación es específica de la identidad solicitada.
- [x] Se puede retomar una historia en una sesión nueva, con Engram o sin Engram, conservando los datos relevantes y referencias verificables.
- [x] Una actualización de la historia no invalida silenciosamente la trazabilidad de las pruebas anteriores; se identifican los cambios y pendientes.
- [x] Cada actividad carga solo el contexto requerido y puede recuperar evidencia adicional bajo demanda. Una revisión independiente puede comprobar la evidencia original.
- [x] Las actualizaciones de Nexo preservan artefactos, notas y evidencias; las pruebas offline cubren persistencia, ausencia de datos, aislamiento, recuperación y rutas inválidas.
- [x] Documentar cómo empezar y retomar una historia, dónde se guardan los datos y cómo evitar compartir información privada. Comprobar sesiones reales cuando estén disponibles; no simular aislamiento ni recuperación.

La separación de contexto no garantiza por sí sola aislamiento del historial del modelo; la ejecución nativa se verifica en NEX-17.
