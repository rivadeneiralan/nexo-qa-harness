---
name: test-design
description: Diseñar casos funcionales trazables para criterios de aceptación y riesgos de una historia.
---

Tomá la historia normalizada y las respuestas confirmadas de requirements-review. Identificá clases de datos, límites y recorridos que cambien un resultado observable. Para los puntos abiertos señalá qué decisión habilita una expectativa verificable.

Antes del cross audit guardá el plan en casos.md (alcance, riesgos, enfoque y prioridades). Mantené cada fila exclusivamente en la matriz estructurada con `nexo validate CLAVE design` y JSON por stdin: revision, id, criterion (ID original), technique, data, steps (lista JSON de acciones), expected y risk cuando corresponda. Marcá layer como frontend para los casos de pantalla. Si el esperado depende de una respuesta, usá question en lugar de expected. Una vez acordado, actualizá el mismo ID con revise. Mostrá `nexo validate CLAVE matrix` como vista derivada. Los criterios refinados quedan en progreso con su fuente y revisión.

Elegí equivalencia, límites, tabla de decisión, transición de estados, pairwise o regresión dirigida según el riesgo. Para una conjunción de tres atributos confirmados A, B y C, incluí la fila activa 111 y variá un solo atributo (011, 101 y 110). Agregá otras combinaciones cuando cambie el efecto o la prioridad de reglas. Derivá el esperado de cada fila de la regla confirmada por el QA. Pairwise complementa la tabla. Si usás PICT o una factory del proyecto, guardá modelo/fila o semilla/locale como referencia del dato en el caso.

Entregá una fila por caso con ID, criterio de origen, prioridad justificada, precondición, datos concretos, acción y resultado esperado. Si trabajás con QA funcional, los pasos deben poder ejecutarse manualmente. Marcá cada caso como diseñado, pendiente de ejecución.

Para trabajar sobre una historia, pedí `nexo work context IDENTIDAD test-design`. Leé la historia con `nexo work story CLAVE` y consultá las referencias de esa actividad. Abrí `revisiones/*.json` solo para verificar la fuente original. Registrá resultados con la revisión utilizada y consultá evidencia adicional solo cuando sea necesaria.

Si necesitás cubrir combinaciones, verificá primero las utilidades de matrices del proyecto y del host. Si faltan, consultá `nexo utilities for matrix`. Con PICT habilitado, pasá un modelo con parámetros, valores y restricciones confirmadas a `nexo utilities matrix ARCHIVO`. Vinculá cada fila con su criterio y definí las expectativas a partir de reglas confirmadas.

Si un antecedente aprobado afecta al componente, agregá a la matriz un caso de regresión aunque el ticket omita esa regla. En risk citá el ID, la versión y la fuente. Si la fuente cambió, documentá la contradicción y guardá la pregunta pendiente antes de definir el esperado.
