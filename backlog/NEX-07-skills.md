# NEX-07 — Skills de ingeniería de calidad

**Como** QA de la consultora, **quiero** procedimientos reutilizables **para** obtener entregables consistentes independientemente del proyecto o asistente.

## Skills iniciales

| ID | Skill | Resultado esperado | Modos |
|---|---|---|---|
| S1 | project-discovery | Contexto técnico y convenciones verificadas; incógnitas explícitas | Todos |
| S2 | requirements-review | Ambigüedades, supuestos y preguntas para criterios de aceptación | Todos |
| S3 | test-design | Casos trazables a criterios, prioridades, datos y resultados esperados | Todos |
| S4 | test-reporting | Evidencias y reporte funcional, distinguiendo observado de inferido | Todos |
| S5 | test-automation | Plan e implementación de pruebas respetando el framework y diseño existente | Seed/Adopt |
| S6 | automation-review | Revisión independiente de cobertura funcional, mantenibilidad y aserciones; hallazgos sustentados | Seed/Adopt |
| S7 | regression-analysis | Resumen de ejecución, fallas y análisis con evidencia; sin afirmar causas no verificadas | Seed/Adopt |

## Alcance

- Cada skill contiene instrucciones breves, cuándo activarla, entradas, procedimiento y formato de salida. Agregar referencias solo cuando haga falta; no cargar todo el backlog en cada interacción.
- Revisar requisitos y diseñar pruebas sin asumir información faltante. Las preguntas importantes se formulan explícitamente.
- Para automatización funcional: planificar, reutilizar componentes, implementar en el entorno autorizado, ejecutar el runner existente y revisar el resultado. No generar una segunda arquitectura de testing ni sobrescribir tests existentes sin aprobación.
- Para revisión, aprovechar separación de contexto mediante capacidades nativas si están disponibles. La IA no altera resultados del runner para hacerlos pasar.
- Para regresión, empezar con JUnit XML y/o salida estructurada de Playwright si se dispone de fixtures representativas. Normalizar solo lo necesario; permitir texto/evidencia local cuando no existe un formato soportado. No crear una plataforma de reportes.
- Solo pruebas funcionales, integración y regresión autorizadas; no desarrollar flujos de intrusión, exploits ni pruebas ofensivas autónomas.

## Criterios de aceptación

- [x] Las capacidades de cada modo son coherentes: Libre no obliga a ejecutar un runner ni generar automatización.
- [x] Todas las skills son legibles y pequeñas, con resultados concretos vinculados al contexto.
- [x] Ejemplo de una historia ambigua, diseño de casos, prueba funcional sencilla y reporte de regresión con evidencia; ejemplos offline, sin datos de clientes.
- [x] Validar estructura de skills y contratos con tests; evaluación manual de outputs reales cuando exista sesión autenticada.
- [x] Diferenciar pruebas ejecutadas, no ejecutadas e hipótesis; no garantizar calidad ni aprobación de release basándose solo en una respuesta del agente.

## Verificación

Pasaron npm run typecheck, npm run build, npm test (22 pruebas) y quick_validate.py en las siete skills. nexo results procesó el extracto de una ejecución real de Playwright de examples/qa. Revisión de outputs en sesiones de proyecto pendiente según docs/asistentes.md.
