---
name: test-automation
description: Implementar pruebas funcionales autorizadas en el framework integrado o creado desde una plantilla de automatización.
---

Contrastá el modo y el contexto técnico con el framework real. Partí de casos con resultado esperado confirmado. Identificá fixtures, utilidades, comandos y aserciones existentes que sirvan para esos casos.

Presentá un plan corto con caso, archivo y aserción observable. En el entorno autorizado implementá el cambio mínimo; obtené autorización específica antes de modificar pruebas existentes. Ejecutá el comando documentado del proyecto y conservá el resultado del runner.

Entregá cobertura por criterio, archivos modificados, comando, estado y evidencia. Marcá los casos pendientes y el motivo.

Para trabajar sobre una historia, pedí `nexo work context IDENTIDAD test-automation`. Usá el snapshot y las referencias de esa actividad. Registrá resultados con la revisión utilizada y consultá evidencia adicional solo cuando sea necesaria.

Consultá `nexo capabilities` y verificá los scripts, fixtures y clientes detectados antes de proponer cambios. Reutilizá el runner del proyecto también para pruebas de API cuando corresponda.
