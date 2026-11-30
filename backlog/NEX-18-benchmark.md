# NEX-18 - Evaluación reproducible de calidad y consumo

**Como** mantenedor de Nexo, **quiero** comparar configuraciones de modelo, esfuerzo y contexto **para** actualizar manualmente las recomendaciones con evidencia, sin desperdiciar la cuota del equipo.

## Alcance

- Preparar un conjunto pequeño de historias, frameworks y resultados sintéticos representativos de QA, con respuestas esperadas verificables. No usar datos de clientes, secretos o producción. Comparar alternativas en las mismas tareas, versiones, insumos, permisos y condiciones comparables.
- Medir revisión de requisitos (ambigüedades reales y falsos positivos), diseño (cobertura de criterios/casos límite), automatización (resultados del runner, aserciones y mantenibilidad), revisión independiente (defectos funcionales conocidos y falsos positivos), regresión, informes y recuperación de contexto entre sesiones. Incluir al menos una comparación con asistente tradicional en un chat y Nexo con contexto acotado, y comparar diferentes esfuerzos del mismo modelo y modelos alternativos relevantes (por ejemplo Sol max frente a Astra high si ambos están disponibles).
- Medir modelo y esfuerzo reales, host/versión, resultados, tiempos, correcciones y métricas de uso que el host exponga de manera soportada, incluyendo subagentes. Diferenciar tokens de cuota/uso de suscripción y precios API de cargos reales. No calcular costos efectivos si los datos faltan; no asumir ahorro por delegación. Repetir casos según variabilidad y presupuesto autorizado. Los resultados se presentan al responsable o se conservan fuera del repositorio; no versionar logs, capturas, informes ni salidas de benchmark.
- Preparar un procedimiento/ejecutor local reproducible de evaluación que no requiera claves API adicionales ni un servicio externo, y que pueda reutilizarse al aparecer modelos nuevos. Las pruebas normales del CLI siguen siendo offline y no consumen IA. Las evaluaciones reales se ejecutan de forma expresamente solicitada con cuentas/consumo autorizados.
- El objetivo es priorizar la configuración con menor consumo y tiempo razonable que alcance el estándar de calidad del caso. Mantener solo la justificación breve de la recomendación en el catálogo; la decisión de modificarlo es manual, a cargo de Alan. No introducir ranking automático, actualización automática de modelos ni escalamiento ilimitado.

## Criterios de aceptación

- [x] Fixtures, criterios esperados y procedimiento permiten repetir y comparar resultados sin depender de un proveedor de IA o de una cuenta externa para las pruebas del CLI.
- [x] Se registra calidad y falsos positivos/negativos, trazabilidad, tiempo y consumo observado cuando disponible; no se fabrican métricas ni equivalencias entre planes.
- [x] El benchmark permite comparar configuraciones nuevas con la vigente, incluyendo revisión con contexto independiente y recuperación de memoria entre sesiones; se separa la evidencia original de conclusiones.
- [ ] Se comparan las combinaciones disponibles y se comunican resultados y limitaciones al responsable sin versionar informes de ejecución.
- [x] Se documenta el procedimiento de mantenimiento manual del catálogo, la justificación de cambios y cómo distribuirlos mediante `nexo update`.

## Referencias

Los benchmarks externos son una referencia inicial, no resultados de Nexo. Consultar [Artificial Analysis](https://artificialanalysis.ai/providers/openai/) y las recomendaciones oficiales de los proveedores para orientar las comparaciones.
