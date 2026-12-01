---
name: project-discovery
description: Relevar el proyecto al adoptar un framework o preparar contexto de QA funcional.
---

Leé el modo en `.nexo/config.yaml` y el contexto existente en `.nexo/context/`. Si trabajás con QA funcional, identificá alcance funcional, fuentes y actores disponibles. Si integraste un framework existente o utilizaste una plantilla de automatización, contrastá los indicios detectados con manifests, configuración, pruebas y CI. Rastreá comandos, fixtures, datos y reportes hasta sus definiciones.

Entregá una tabla con hecho, ubicación y evidencia. Separá las incógnitas y formulá las preguntas que condicionen el trabajo. Incorporá los hallazgos al contexto cuando se solicite, conservando las notas del equipo.

Consultá `nexo capabilities refresh` al relevar el proyecto y `nexo capabilities` para retomar el inventario. Para un componente necesario, usá `nexo repos` y `nexo capabilities repo ID`. Contrastá los indicios con los archivos referidos. En la sesión actual verificá herramientas nativas ofrecidas, consentimiento y disponibilidad con una operación de lectura pertinente. Distinguí disponible, detectado, no configurado y desconocido. Devolvé solo las capacidades aplicables y su fuente. Priorizá clientes, fixtures y comandos existentes. En QA funcional podés usar navegador o conectores autorizados sin runner.
