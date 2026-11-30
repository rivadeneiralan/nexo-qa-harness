# NEX-16 - Catálogo de actividades y recomendaciones de ejecución

**Como** QA, **quiero** saber qué actividades ofrece Nexo y que cada una tenga una configuración de IA recomendada **para** no tener que entender los modelos y niveles de razonamiento disponibles.

## Alcance

- Centralizar en un archivo declarativo versionado del harness el catálogo de actividades, skill asociada, modo aplicable y política de ejecución por asistente (modelo, esfuerzo, alternativa compatible cuando corresponda). Mantener un único origen de verdad; no repetir IDs de modelos en skills o lógica TypeScript ni crear un router basado en otro LLM.
- El propietario de Nexo actualiza las recomendaciones manualmente. Registrar versión, fecha y fuente/justificación, diferenciando recomendaciones iniciales de las validadas por NEX-18. No detectar lanzamientos mediante un servicio automático ni adoptar un modelo nuevo sin evaluación. Distribuir cambios mediante actualización de recursos gestionados de Nexo; no modificar configuración global del asistente.
- El modelo y esfuerzo recomendados corresponden exclusivamente al subagente especializado que ejecuta la actividad con contexto acotado e independiente cuando sea compatible. El agente principal conserva el modelo, esfuerzo y conversación elegidos por el usuario en su CLI. Mostrar la recomendación y, cuando el host lo permita verificarlo, la configuración efectiva; no incorporar un segundo selector de modelo/esfuerzo en Nexo ni forzar cambios al principal.
- Las operaciones determinísticas (obtener una historia mediante herramienta, validar/copiar archivos, normalizar resultados, etc.) no necesitan un subagente de IA. Permitir listar/consultar las actividades desde el asistente y mostrar únicamente las disponibles para el modo e integraciones del proyecto. Las actividades futuras no se publicitan como implementadas.
- Verificar los modelos/alias, niveles de esfuerzo y capacidades vigentes en las fuentes oficiales y, si el host ofrece descubrimiento nativo, comprobar disponibilidad efectiva para la cuenta. No asumir que los mismos esfuerzos existen en ambos proveedores; respetar permisos, políticas y preferencias establecidas del usuario.

## Política inicial (provisional, no benchmark validado)

| Actividad | Codex | Claude Code | Contexto |
|---|---|---|---|
| Lectura y normalización de historia | Herramienta, sin razonamiento dedicado | Herramienta, sin razonamiento dedicado | Origen e ID |
| Relevar proyecto/framework | GPT-6 Luna / high | Haiku / medium (si compatible) | Proyecto |
| Revisar requisitos | GPT-6.2 Sol / medium | Sonnet / medium | Historia y reglas relevantes |
| Diseñar casos de prueba | GPT-6.2 Sol / high | Sonnet / high | Criterios y contexto relevante |
| Implementar automatización | GPT-6.2 Sol / high | Sonnet / high | Casos y framework |
| Revisar código y cobertura | GPT-6.2 Sol / high | Sonnet / high | Independiente, evidencia original |
| Analizar regresiones | GPT-6.2 Sol / medium | Sonnet / medium | Resultados y cambios |
| Generar informes simples | GPT-6 Luna / high | Haiku / medium (si compatible) | Casos y resultados |

Para tareas especialmente complejas se pueden recomendar GPT-6.2 Astra / high u Opus / high según el proveedor, si están disponibles. Son recomendaciones puntuales, no un escalamiento automático ilimitado ni un criterio de aprobación de calidad. Ajustar el catálogo al modelo realmente soportado y explicitar cualquier cambio. Si no se puede seleccionar un modelo/esfuerzo, ofrecer la alternativa compatible o trabajar con el modelo del host informándolo, sin afirmar que se aplicó la recomendación.

## Criterios de aceptación

- [ ] Una modificación declarativa de modelo/esfuerzo actualiza la recomendación y los recursos nativos asociados sin cambiar skills, frameworks ni pruebas instaladas.
- [ ] El catálogo cubre las actividades existentes, contempla Seed/Adopt/Libre y distingue tareas determinísticas de tareas con IA.
- [ ] Se valida el esquema y las referencias a skills; modelos/esfuerzos no disponibles se explican y no provocan un cambio silencioso del modelo principal.
- [ ] El usuario puede consultar la lista, la recomendación y su motivo por actividad; no se le obliga a elegir un modelo en Nexo.
- [ ] Pruebas offline cubren ambos proveedores, actividades no aplicables, catálogo inválido, actualización y fallback; documentación indica que recomendaciones no verificadas son provisionales.

## Referencias

[Codex subagentes](https://developers.openai.com/codex/subagents) · [Modelos Codex](https://learn.chatgpt.com/docs/models) · [Claude Code modelos](https://code.claude.com/docs/en/model-config) · [Claude Code subagentes](https://code.claude.com/docs/en/sub-agents).
