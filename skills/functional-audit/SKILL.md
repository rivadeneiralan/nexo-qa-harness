---
name: functional-audit
description: Auditar el impacto funcional de una historia en los componentes del producto y diseñar escenarios trazables antes de ejecutar pruebas.
---

Partí del ID solicitado. Usá la integración configurada y `nexo work start` para abrir la historia o retomá su identidad existente. Leé el snapshot, los criterios, aclaraciones y reglas de `nexo work context IDENTIDAD functional-audit`. Contrastá cualquier recuerdo pertinente con una fuente vigente.

Consultá `nexo audit IDENTIDAD`. Una rama cuyo nombre contiene el ticket es candidata. Contrastala con la rama, PR o commit indicado en la historia o confirmado por el QA. Si la asociación o la base sigue abierta, pedí ese dato. Con la asociación comprobada ejecutá `nexo audit IDENTIDAD REPOSITORIO BASE CAMBIO` para cada componente pertinente. Conservá los commits exactos que devuelve. Si faltan clones o referencias, explicitá el alcance que pudiste revisar.

Dentro de los repositorios seleccionados, consultá el diff entre el ancestro común y el commit del cambio con `git diff --no-ext-diff --no-textconv`. Contrastá el contrato modificado con consumidores concretos en sus referencias disponibles. Por ejemplo, si cambió un campo de respuesta, buscá qué BFF lo transforma y qué pantalla lo lee. Citá repositorio, commit, archivo y símbolo. Usá `nexo capabilities repo ID` si necesitás identificar helpers o pruebas que ya cubran ese recorrido. Limitá las operaciones sobre producto, ambientes y tickets a lectura.

En cambios.md de la historia, vinculá la revisión auditada con cambios confirmados, posibles afectaciones y preguntas. En casos.md proponé escenarios pendientes con ID, criterio o riesgo, precondición, acción y expectativa sustentada. Incluí regresiones solo para consumidores o contratos con una dependencia concreta. Si la regla quedó abierta, registrá la pregunta. Devolvé un resumen breve con las referencias originales.
