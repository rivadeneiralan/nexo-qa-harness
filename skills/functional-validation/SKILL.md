---
name: functional-validation
description: Preparar datos y ejecutar escenarios funcionales acordados en un ambiente de prueba autorizado, registrar lo observado y retomar una historia.
---

Consultá `nexo validate IDENTIDAD` y el contexto de functional-validation. Podés empezar por la actividad solicitada. Para cada caso acordado registrá con `plan` el ID, criterio, revisión del snapshot, datos necesarios y expectativa sustentada. Conservá en estado.md los pendientes de preparación. Una revisión nueva requiere contrastar los escenarios anteriores con sus criterios actuales.

Antes de actuar, confirmá el ambiente de prueba, alcance del caso y permisos efectivos. Contrastá la versión desplegada con una fuente del ambiente si el caso depende de ella. Si falta información necesaria, registrá el bloqueo. Para preparar datos, buscá fixtures, factories, cuentas sintéticas o helpers con `nexo capabilities`. Usá un conector existente solo si está disponible y autorizado. Para una escritura necesitás autorización específica para ese caso y ambiente, datos de prueba propios y una forma acordada de limpiarlos. Conservá referencias y evitá copiar credenciales o registros privados.

Ejecutá el caso con el helper HTTP, runner, navegador nativo o herramienta ya disponible que corresponda. Si pidieron navegador visible, usá la modalidad visible soportada e informá si falta. Compará esperado y observado. Con `observe` registrá PASS o FAIL únicamente después de la ejecución, con instrumento, ambiente, comportamiento y referencia a evidencia original. Usá `block` ante impedimentos; un caso diseñado sigue pendiente. Mantené el análisis del código en cambios.md y los resultados de ejecución en validaciones.json.

Consultá la selección del QA antes de pasar casos a automatización. En los modos con framework, registrá cada elección mediante `select` y aplicá test-automation. Confirmá el permiso para editar pruebas existentes y solicitá revisión independiente con las fuentes originales. En QA funcional entregá el resumen de estados y pendientes. Conservá el trabajo en la historia local.

Solo cuando falte una capacidad, consultá `nexo utilities for data|web|mobile`. Para datos sintéticos guardá semilla, cantidad, locale y versión de Faker.js. Antes de explorar web o mobile, comprobá autorización para ese ambiente y que el navegador o dispositivo está efectivamente disponible en la sesión. Identificá si probaste un navegador, un simulador nativo o un dispositivo físico.
