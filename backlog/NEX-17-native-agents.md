# NEX-17 - Ejecución nativa con subagentes y contexto acotado

**Como** QA, **quiero** solicitar una actividad desde mi conversación habitual **para** que Nexo ejecute el trabajo especializado con el modelo y esfuerzo recomendados y con el contexto necesario, sin modificar la sesión principal.

## Alcance

- Materializar definiciones nativas de agentes de Codex y Claude Code desde la política de NEX-16 y procedimientos compartidos. Usar ubicaciones y formatos oficiales compatibles con las versiones admitidas; integrar con manifiesto, instalación, diagnóstico y actualización preservando archivos del usuario.
- El asistente principal coordina las actividades; cuando corresponda, delega mediante capacidades nativas a un subagente nuevo sin historial conversacional completo ni razonamiento del implementador. Pasar instrucciones, identidad de historia, restricciones, fuentes y referencias estrictamente pertinentes del contrato NEX-15. No usar un fork del chat como equivalente a contexto limpio.
- No todas las tareas requieren IA ni todos los trabajos requieren delegación. Priorizar subagentes en revisión independiente, análisis complejo o trabajo que contamine el contexto principal; cuando se ejecuta una actividad bajo la política de modelo/esfuerzo de Nexo, explicitar que se aplica al subagente, no al principal. No duplicar el selector nativo de modelo/esfuerzo, cambiar el modelo de la sesión principal, crear procesos residentes ni montar un orquestador de LLM.
- El subagente devuelve resultados acotados con referencias a evidencias originales y limitaciones. El coordinador conserva decisiones relevantes y presenta resultados verificables; no aprobar pruebas por la sola afirmación de un agente. El revisor trabaja independientemente y no modifica el código; respetar permisos y autorizaciones nativas, incluida la modificación de pruebas existentes. Las instrucciones no equivalen a un sandbox de solo lectura: documentar y utilizar los controles realmente soportados sin elevar permisos.
- Si el host no puede delegar con contexto limpio o aplicar la combinación recomendada, comunicarlo y ofrecer una sesión nueva/revisión separada o alternativa compatible. No afirmar independencia ni modelo real cuando no se pueda comprobar. No deshabilitar controles de aprobación del asistente ni almacenar secretos. Engram se consulta solo cuando aporta contexto pertinente.
- Mantener uso de las siete skills existentes desde ambos asistentes, sin servicios de modelos ni API keys adicionales. Documentar cómo comprobar la configuración de cada agente y la delegación nativa.

## Criterios de aceptación

- [x] `nexo init` y `nexo update` instalan/actualizan agentes nativos coherentes con el catálogo para cada host elegido y preservan recursos ajenos y artefactos de historias.
- [ ] En una sesión real se solicita una actividad y se observa el subagente nativo, con modelo y esfuerzo recomendados o alternativa explícita, sin cambiar la configuración principal. Informar los límites de la cuenta cuando corresponda.
- [x] Una prueba de contexto con información sintética irrelevante en el principal verifica qué datos recibe el subagente, y el revisor utiliza el material original sin depender del resumen del implementador. Si no es posible comprobar ausencia de herencia, no declarar contexto limpio verificado.
- [x] El acceso nativo respeta las autorizaciones vigentes y el flujo de solo lectura del revisor; tareas determinísticas no requieren otro agente. Las acciones de escritura sobre pruebas existentes siguen requiriendo autorización.
- [x] Sin Engram o sin capacidades de subagente, las skills siguen disponibles con limitaciones transparentes y sin simular delegación.
- [x] Pruebas offline validan generación, actualización, colisiones, configuración y aislamiento lógico de los insumos suministrados. Verificación real independiente para Codex y Claude Code cuando haya acceso.

Verificar especificaciones nativas actuales antes de implementar, incluyendo transferencia de contexto y opciones disponibles según versión y cuenta.
