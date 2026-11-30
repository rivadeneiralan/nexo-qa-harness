---
name: requirements-review
description: Revisar una historia local, de Jira o Azure DevOps e identificar requisitos ambiguos antes de diseñar pruebas.
---

Identificá el origen y el ID o archivo solicitado. Consultá las integraciones habilitadas en `.nexo/config.yaml`.

- Markdown local. Ejecutá `nexo story local <archivo.md>`.
- Jira. Con el MCP oficial del host, seleccioná la instancia configurada entre los recursos accesibles y obtené el issue por clave con una herramienta de lectura.
- Azure DevOps. En la organización y proyecto configurados obtené el work item por ID con la acción de lectura del conector oficial.

Para una respuesta JSON del conector, pasá el objeto por entrada estándar a `nexo story jira` o `nexo story azure`. Si el host entrega texto, extraé el mismo contrato a partir de los campos visibles. Conservá origen, ID, título, descripción, criterios y URL cuando existan. Si falta el conector, el ticket o el permiso, identificá cuál falta y ofrecé trabajar con el archivo local. Usá solo lecturas.

Para cada criterio citá el comportamiento observable y la evidencia textual. Ante ambigüedad, explicitá las interpretaciones que cambian el resultado y formulá la pregunta concreta al responsable. Entregá criterio, incertidumbre, impacto y pregunta; distinguí los supuestos pendientes de los acuerdos confirmados.
