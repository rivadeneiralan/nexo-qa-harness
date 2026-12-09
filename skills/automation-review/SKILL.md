---
name: automation-review
description: Revisar independientemente la cobertura y mantenibilidad de cambios de pruebas en un framework integrado o creado desde una plantilla de automatización.
---

Tomá historia, diseño, diff y resultados originales. Cuando esté disponible y autorizado, pedí a un revisor nativo con contexto independiente que inspeccione esos insumos. Si el host carece de esa capacidad, explicitá el límite y solicitá revisión independiente al equipo.

Seguí cada criterio hasta una aserción que pudiera fallar ante la regresión. Revisá precondiciones, aislamiento de datos, esperas y reutilización de convenciones. Contrastá los estados informados con la evidencia original.

Por hallazgo entregá impacto, archivo y línea, criterio afectado, evidencia y corrección sugerida. Registrá lo que quedó sin comprobar y conservá los resultados originales.

Para trabajar sobre una historia, pedí `nexo work context IDENTIDAD automation-review`. Leé la historia con `nexo work story CLAVE` y consultá las referencias de esa actividad. Abrí `revisiones/*.json` solo para verificar la fuente original. Registrá resultados con la revisión utilizada y consultá evidencia adicional solo cuando sea necesaria.
