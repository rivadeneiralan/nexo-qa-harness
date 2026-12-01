# NEX-22 - Preparación de datos y validación funcional asistida

**Como** QA, **quiero** continuar desde la auditoría y ejecutar los escenarios acordados **para** obtener resultados reales y decidir qué casos incorporar a la automatización del proyecto.

## Alcance

- Estandarizar un flujo retomable por historia: auditoría, diseño, preparación de datos, ejecución, resumen de hallazgos y automatización de casos elegidos por el QA. No obligar a ejecutar todas las etapas si el usuario solicita una actividad concreta. Reutilizar las skills existentes y extenderlas solo donde haga falta.
- Antes de ejecutar, identificar el ambiente de prueba autorizado y sus recursos disponibles. Separar el ambiente ejecutado de la rama de código analizada; no inferir despliegues ni versiones efectivas. Distinguir lo observado de lo no verificable.
- Para preparar datos, reutilizar factories, fixtures y helpers del proyecto o conectores de datos nativos ya configurados y autorizados, por ejemplo PostgreSQL MCP. Priorizar datos sintéticos y mecanismos de prueba existentes. No escribir en producción ni alterar datos ajenos; cualquier preparación que modifique datos debe estar autorizada para ese ambiente y caso. No guardar credenciales ni datos sensibles en memoria o reportes.
- Para ejecutar, elegir según el caso: API con los clientes/helpers ya disponibles, automatización existente, navegador nativo autorizado o utilidad complementaria cuando falte una capacidad. No reemplazar el framework ni instalar nuevas dependencias por el solo hecho de ejecutar un escenario. Permitir ejecución visible del navegador cuando se solicite y la herramienta lo permita.
- Normalizar el estado de cada caso como PASS, FAIL, pendiente o bloqueado; distinguir resultados observados del análisis de código. Referenciar ambiente, comportamiento esperado y observado (y fuente/revisión si se conoce). Si faltan datos, acceso, herramienta o versión desplegada necesaria, explicar la limitación; no simular ejecuciones ni aprobar resultados no observados.
- Permitir seleccionar casos para automatizar en Seed/Adopt utilizando convenciones y tecnologías del proyecto, con autorización para cambios en pruebas existentes y revisión independiente de NEX-17. En Libre, ofrecer resultados de QA funcional sin imponer un framework. No actualizar automáticamente Jira ni publicar evidencias.
- Conservar estado y resultados de trabajo localmente según NEX-15, con salida breve en el asistente. No generar informes o evidencias de implementación en el repositorio de Nexo.

## Criterios de aceptación

- [x] Se puede pasar de una auditoría a la preparación y ejecución de escenarios, retomar trabajo pendiente y elegir casos para automatizar sin repetir todo el flujo.
- [x] Se reutilizan datos y herramientas de prueba existentes cuando son compatibles; un ambiente o conector no autorizado no se utiliza. La rama analizada no se presenta como versión desplegada sin verificación.
- [x] Casos sintéticos ejercitan PASS, FAIL, pendiente y bloqueado; solo la ejecución observada produce PASS/FAIL. Los hallazgos de análisis permanecen separados.
- [x] En un framework de ejemplo existente, los casos autorizados se incorporan respetando sus convenciones, se ejecutan con su runner y pueden revisarse de forma independiente. Libre no instala automatización.
- [x] Pruebas offline validan continuidad de estado y selección de capacidades; cuando haya acceso a un entorno real autorizado, se comprueba un flujo representativo y se informa cualquier limitación sin versionar informes.
