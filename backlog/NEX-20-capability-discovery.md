# NEX-20 - Discovery y reutilización de capacidades existentes

**Como** QA, **quiero** que Nexo reconozca las herramientas que ya tengo en mi proyecto y asistente **para** que utilice la solución existente en vez de instalar otra equivalente.

## Alcance

- Ampliar el discovery actual (NEX-04) para identificar capacidades relevantes del repositorio de QA y, cuando haga falta, los repositorios de producto configurados. Priorizar manifests, configuraciones, comandos existentes, convenciones de fixtures y helpers, sin ejecutar scripts arbitrarios para detectar herramientas.
- Distinguir capacidades: lectura de historias, revisión de cambios, testing API y web, testing mobile, preparación de datos, mocks, accesibilidad y matrices de prueba. No imponer tecnologías ni confundir una librería instalada con un entorno de pruebas operativo.
- Reconocer señales de frameworks existentes, en particular Playwright/Pytest y otras tecnologías cuando haya indicios comprobables. Reutilizar scripts, clientes HTTP, fixtures, comandos, configuraciones y utilidades ya disponibles. Si un proyecto TypeScript ya utiliza Playwright para orquestar pruebas de backend/BFF o web, no instalar otro Playwright por defecto.
- Aprovechar capacidades nativas del asistente y MCP/CLI previamente autorizados (por ejemplo navegador o acceso a datos). Comprobar disponibilidad en la sesión efectiva cuando no sea detectable desde el CLI; distinguir detectado, disponible, no configurado o desconocido, sin inventar permisos.
- Mantener un inventario pequeño de capacidades comprobables en el contexto existente; permitir consultarlo y actualizarlo a demanda mediante las herramientas de Nexo. No crear un servicio de indexación, inventario central ni sistema genérico de plugins.
- Una utilidad complementaria solo se propone si resuelve una necesidad real que el proyecto no cubre. La habilitación específica de herramientas adicionales se define en NEX-23.

## Criterios de aceptación

- [ ] Un repositorio de prueba que ya usa Playwright, Pytest u otra herramienta reconocible conserva y reutiliza sus capacidades, sin instalar soluciones equivalentes.
- [ ] Un proyecto en Libre puede utilizar las capacidades nativas autorizadas sin requerir un framework de automatización.
- [ ] Nexo identifica las capacidades disponibles, distingue las que necesitan comprobarse con el host y explica alternativas cuando faltan; no declara operativo un MCP solo porque existe su configuración.
- [ ] El inventario se puede actualizar y consumir desde las skills sin inyectar configuraciones, manifests o logs completos en cada actividad.
- [ ] Pruebas offline cubren herramientas presentes, ausentes, desconocidas y configuraciones existentes; no requieren servicios externos ni modifican los frameworks.
