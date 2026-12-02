# Memoria de conocimiento y aprobación funcional

[Volver al README](../README.md)

> **Próxima evolución de Nexo.** Nexo ya guarda el conocimiento local en Engram. El ciclo de memoria compartida de esta guía es una visión futura: no se implementará infraestructura corporativa ni sincronización en esta etapa.

## ¿Qué buscamos?

Que el equipo pueda acumular conocimiento funcional a medida que valida historias y reutilizarlo para detectar regresiones en desarrollos posteriores. Engram es la memoria de conocimiento de Nexo, mientras que cada historia conservará su estado de auditoría, matriz y resultados de forma estructurada.

No se trata de guardar cada conversación o cada auditoría en la memoria. Se trata de recuperar únicamente las reglas, decisiones y aprendizajes necesarios para el trabajo actual.

## ¿Cómo nace una regla de negocio?

Un proyecto nuevo puede comenzar sin conocimiento previo. El ciclo propuesto es:

| Paso | Qué ocurre |
|---|---|
| 1. Desarrollo | El equipo publica la historia y sus criterios; el desarrollo llega a la rama de validación inicial configurada. |
| 2. Auditoría | Nexo recupera la historia y las reglas vigentes relacionadas, si existen. Diseña la matriz, contrasta los cambios y ejecuta las validaciones autorizadas. |
| 3. Resultados | El QA recibe la matriz con los casos ejecutados, PASS/FAIL observados, pendientes y hallazgos ordenados por criticidad. Los defectos se corrigen y vuelven a validar. |
| 4. Propuesta | Nexo identifica reglas nuevas o modificadas, con su fuente, alcance y justificación. No toma el código ni los defectos como definición funcional. |
| 5. Aprobación | El QA revisa cada propuesta. Puede aprobarla, corregirla, rechazarla o dejarla pendiente. |
| 6. Conocimiento vigente | Las reglas aprobadas quedan disponibles para auditorías posteriores, con identidad, versión y procedencia. El mismo ciclo comienza con la siguiente historia. |

Si todavía no hay reglas en memoria, el QA valida contra los criterios y las fuentes disponibles. La ausencia de antecedentes no es un PASS.

## Ejemplo de dos historias

**Ejemplo hipotético, no resultado de una prueba real.** En una primera historia sobre alta de comercios, el criterio de aceptación indica que el CUIT debe ser único. Nexo diseña el caso de duplicidad y el QA verifica su resultado. Tras corregir los defectos y confirmar la regla, el QA aprueba incorporarla al conocimiento funcional.

Más adelante, una segunda historia permite editar los datos de un comercio, sin volver a mencionar la unicidad. Nexo recupera la regla vigente y agrega a la matriz un caso de regresión para comprobar que la edición tampoco permita CUIT duplicados.

Si el código contradice la regla, Nexo identifica la discrepancia y ayuda a comprobarla. Si el cambio es intencional, el QA confirma el nuevo comportamiento con la fuente de requisitos correspondiente y aprueba la modificación de la regla. No se cambia automáticamente la memoria porque cambió el código.

## El QA controla la memoria

| Acción | Responsabilidad |
|---|---|
| Proponer | Nexo prepara el conocimiento candidato y sus referencias. |
| Aprobar | El QA confirma que la regla es válida y puede incorporarse. |
| Modificar | El QA revisa el cambio y aprueba una nueva versión. |
| Retirar | El QA confirma que una regla ya no aplica; deja de utilizarse sin borrar su historial. |
| Rechazar o postergar | La propuesta no se incorpora como conocimiento vigente. |

Cada decisión conserva su referencia a la historia, fuente, alcance y versión. La aprobación funcional no sustituye el resultado observado de una prueba.

## Una sola memoria lógica

| Componente | Qué conserva |
|---|---|
| Nexo local | Historia original y sus revisiones, matriz de pruebas, resultados, progreso y configuración operativa. |
| Engram local | Reglas, decisiones y aprendizajes pertinentes para recuperar conocimiento entre sesiones y auditorías. |
| Memoria compartida (futura) | La extensión de esa misma memoria de conocimiento a las personas autorizadas de un proyecto. Las reglas aprobadas por el equipo son la referencia funcional. |

El flujo local y el compartido utilizarán el mismo contrato de conocimiento y el mismo ciclo de aprobación. No se pretende consultar tres memorias enteras ni copiar cada historia en Engram. Cuando exista una fuente de equipo autorizada, Nexo recuperará una selección pertinente de sus reglas vigentes, sin duplicar contexto local y remoto.

Si una fuente de memoria no está disponible o no puede confirmarse su actualidad, Nexo deberá informar esa limitación. No podrá afirmar que verificó reglas que no pudo recuperar.

## Evolución del uso en el equipo

Un QA que se incorpora a un producto podrá aprovechar el conocimiento aprobado por sus compañeros, sin empezar de cero. Más adelante, un agente de CI/CD podrá contrastar cambios con las mismas reglas y advertir posibles regresiones antes de la validación de QA. No tendrá autoridad para aprobar, modificar ni retirar reglas.

La información compartida se limita al proyecto autorizado. No se incluyen secretos, datos privados, conversaciones completas ni resultados masivos. La sincronización y la infraestructura compartida requerirán autorización del equipo.

La eficiencia se evaluará comparando calidad de las auditorías, tiempo y consumo de IA en tareas equivalentes. El objetivo es evitar descubrimientos y lecturas repetidas, sin prometer ahorros que todavía no se midieron.
