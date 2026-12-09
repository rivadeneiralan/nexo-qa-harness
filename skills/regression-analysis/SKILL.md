---
name: regression-analysis
description: Analizar resultados de regresión de un framework integrado o creado desde una plantilla de automatización a partir de reportes locales y evidencias.
---

Identificá la ejecución, entorno y reporte. Para JSON de Playwright ejecutá `nexo results <archivo.json>`. Agrupá por prueba y proyecto, conservá los reintentos y distinguí el estado final de cada intento. Leé errores globales aunque el listado de pruebas esté vacío. Con otros formatos usá como evidencia el texto local disponible y explicitá sus límites.

Entregá cantidades por estado, fallas con referencia al reporte, omitidas y pendientes. Si hay una ejecución comparable, citá ambas antes de afirmar una regresión. Presentá causas posibles como hipótesis con una comprobación siguiente. La aprobación de release corresponde al responsable.

Para trabajar sobre una historia, pedí `nexo work context IDENTIDAD regression-analysis`. Leé la historia con `nexo work story CLAVE` y consultá las referencias de esa actividad. Abrí `revisiones/*.json` solo para verificar la fuente original. Registrá resultados con la revisión utilizada y consultá evidencia adicional solo cuando sea necesaria.
