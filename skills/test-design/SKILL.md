---
name: test-design
description: Diseñar casos funcionales trazables para criterios de aceptación y riesgos de una historia.
---

Tomá la historia normalizada y las respuestas confirmadas de requirements-review. Identificá clases de datos, límites y recorridos que cambien un resultado observable. Para los puntos abiertos señalá qué decisión habilita una expectativa verificable.

Entregá una fila por caso con ID, criterio de origen, prioridad justificada, precondición, datos concretos, acción y resultado esperado. Si trabajás con QA funcional, los pasos deben poder ejecutarse manualmente. Marcá cada caso como diseñado, pendiente de ejecución.

Para trabajar sobre una historia, pedí `nexo work context IDENTIDAD test-design`. Usá el snapshot y las referencias de esa actividad. Registrá resultados con la revisión utilizada y consultá evidencia adicional solo cuando sea necesaria.

Si necesitás cubrir combinaciones, verificá primero las utilidades de matrices del proyecto y del host. Si faltan, consultá `nexo utilities for matrix`. Con PICT habilitado, pasá un modelo con parámetros, valores y restricciones confirmadas a `nexo utilities matrix ARCHIVO`. Vinculá cada fila con su criterio y definí las expectativas a partir de reglas confirmadas.
