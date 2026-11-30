# NEX-21 - Auditoría funcional de historias y análisis de impacto

**Como** QA, **quiero** solicitar la auditoría de una historia mediante su ID **para** entender qué cambios funcionales contiene, a qué componentes pueden afectar y qué debo verificar.

## Alcance

- Incorporar la auditoría funcional como actividad propia en el catálogo de NEX-16 y una skill reutilizable desde Codex y Claude Code. Reutilizar lectura de historias, memoria de trabajo, repositorios autorizados y discovery de capacidades, sin crear otro orquestador.
- Recuperar historia y criterios originales, aclaraciones y contexto pertinente. Identificar la rama/PR asociada con evidencia disponible y las referencias de prueba configuradas en NEX-19. Si la asociación no es inequívoca, pedir el dato mínimo al usuario; no adivinar ramas o atribuir cambios a una historia sin fundamento.
- Comparar cambios concretos (referencias base y modificada, commits y archivos relevantes) en los repositorios relacionados. Analizar exclusivamente impacto funcional y técnico sobre el comportamiento esperado, contratos e integraciones: backend, BFF, frontend, consumidores o dependencias relevantes. Limitar lecturas a los repositorios seleccionados y a los permisos efectivos. No cambiar ramas, código, entornos ni tickets durante la auditoría.
- Usar conocimiento confirmado del proyecto y, si aporta valor, Engram como apoyo; contrastar recuerdos con código y requisitos vigentes. Distinguir cambios confirmados, posibles afectaciones y dudas no resueltas. Una afectación potencial no es un defecto demostrado.
- Generar escenarios trazables a criterios y cambios, con precondiciones y resultados esperados sustentados. Incluir casos de regresión relevantes de los componentes afectados, no generar regresiones indiscriminadas. Si una regla funcional no está confirmada, explicitarla como pregunta o hipótesis y no inventar su resultado esperado.
- Presentar una salida breve, separando hallazgos de análisis de resultados de ejecución. Los casos quedan pendientes de ejecutar hasta NEX-22. Conservar solo los artefactos de trabajo necesarios por historia, localmente. Reutilizar subagentes nativos con contexto acotado y recomendaciones provisionales del catálogo cuando aporte valor.
- El análisis actual se apoya en los repositorios locales y fuentes disponibles; no diseñar todavía la base corporativa de conocimiento ni el CI que la actualizaría. Mantener referencias a fuente, alcance y dependencias para poder consumir conocimiento funcional compartido en el futuro.

## Criterios de aceptación

- [x] Al solicitar una historia, se recuperan los requisitos y se identifica el cambio a revisar; las asociaciones ambiguas o referencias no disponibles se informan sin asumirlas.
- [x] Una fixture con varios repositorios y un cambio funcional conocido permite identificar afectados y distinguir afectaciones potenciales de cambios comprobados, citando archivos y referencias Git relevantes.
- [x] Los escenarios se vinculan a requisitos, cambios o riesgos funcionales y no declaran PASS/FAIL sin ejecución. Las dudas de negocio siguen visibles.
- [x] La actividad funciona en los tres modos, con repositorios configurados o con alcance limitado explícito, sin modificar repositorios del producto ni requerir Engram.
- [x] El catálogo, el contexto por historia y la delegación nativa contemplan auditoría e impacto funcional; se preservan los flujos anteriores. Pruebas offline con ejemplos sintéticos.
