---
name: test-reporting
description: Documentar una ejecución funcional o manual y sus evidencias para el equipo.
---

Usá el diseño, el entorno identificado y las observaciones de la ejecución. Relacioná cada caso con su criterio y registrá el resultado que efectivamente se observó. Si falta la ejecución, indicá pendiente; si algo impidió el intento, registrá el bloqueo.

Prepará la devolución con `nexo audit CLAVE summary`. Conservá el detalle técnico y los enlaces en la carpeta privada. Empezá por el alcance y las conclusiones por criterio, luego las ejecuciones y los pendientes/bloqueados. Agrupá los hallazgos por criticidad justificada. Cada uno explica qué pasa, a quién afecta y la acción sugerida. Dejá visibles las incertidumbres sobre ambiente o cobertura. Ofrecé Chrome si queda frontend, automatización de los IDs elegidos (incluidos fallos), revalidación o borrador de issue para hallazgos reales. Separá los hallazgos reproducibles de hipótesis y de preguntas abiertas. Evitá incluir datos sensibles en las evidencias.

En la respuesta al QA mostrá las tablas de casos ejecutados y hallazgos del summary, con una fila por caso o hallazgo. No las reemplaces por el total de casos ni por un resumen verbal, aunque todo sea PASS. Indicá explícitamente si no hubo hallazgos o ejecuciones y separá pendientes y bloqueados.

Para trabajar sobre una historia, pedí `nexo work context IDENTIDAD test-reporting`. Leé la historia con `nexo work story CLAVE` y consultá las referencias de esa actividad. Abrí `revisiones/*.json` solo para verificar la fuente original. Registrá resultados con la revisión utilizada y consultá evidencia adicional solo cuando sea necesaria.

Si el QA quiere reportar, consultá duplicados, tipos y dirección del vínculo en el proyecto Jira autorizado. Prepará `nexo issue CLAVE draft` con revision, title, description, steps, expected, observed, impact, kind (defecto observado o hallazgo de código sin ejecutar), caseId para un fallo observado, type y linkType (desde el nuevo issue hacia la historia). Mostrá destino, texto y vínculo exactos. Si falta soporte de creación o vínculo, entregá el borrador. Ante cancelación terminá ahí.

Únicamente tras aprobación explícita de ese borrador y permisos efectivos, llamá a `nexo issue CLAVE release` con approval del borrador, approved, duplicatesReviewed y canCreateAndLink. Ese paso local habilita el envío. Usá el conector oficial configurado para crear el issue nuevo y vincularlo; con ACLI configurado, release consulta los vínculos y busca duplicados por título. Si devuelve candidatos, revisalos con el QA y pasá sus claves en reviewedKeys. El CLI realiza la creación y el vínculo y guarda el resultado. Si devuelve una clave creada, nunca repitas la creación. Nunca edites la historia auditada. Si falla o se pierde la respuesta, buscá primero el issue creado y resolvé el vínculo faltante con el QA; evitá recrearlo. Leé el issue nuevo y pasá approval e issue (key, self, fields.summary y fields.issuelinks) a `nexo issue CLAVE verify`. Informá solo el resultado verificado.

Al cierre, proponé al QA cada alta, corrección o retiro con alcance, requisito y evidencia de validación. Guardá la propuesta en el avance de la historia con kind aprendizaje. Registrá si el QA la corrige, rechaza o posterga. Tras aprobación explícita, guardá la versión mediante nexo learning confirm o retire y registrá el resultado en el avance. Un hallazgo de código o un defecto por sí solo no establece una regla.
