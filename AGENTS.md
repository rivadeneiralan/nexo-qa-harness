# Nexo — instrucciones para el agente implementador

Leé primero `backlog/plan.md`, `backlog/architecture.md` y `backlog/decisions.md`. Implementá las historias en el orden establecido en `backlog/INDEX.md`. El backlog define alcance y criterios de aceptación; no es código existente.

- Código simple, legible, con responsabilidades acotadas. Preferí funciones pequeñas, nombres expresivos y dependencias mínimas. No construyas abstracciones sin una necesidad concreta.
- Comentarios cortos y claros que expliquen el motivo de una decisión; no describas lo que ya dice el código. Evitá comentarios redundantes y documentación duplicada.
- Mantené el tono de Alan en los mensajes y comentarios propios de Nexo: español rioplatense, voseo natural, directo, cercano y profesional. Hacé preguntas claras («¿Cómo querés trabajar?») y explicá qué pasó y cómo resolverlo cuando corresponda. No fuerces informalidad ni modifiques nombres técnicos, formatos o contratos de salida. Consultá `backlog/NEX-10-voice.md` como referencia de tono.
- Reutilizá las capacidades nativas de Codex y Claude Code con sus sesiones autenticadas. Nexo no implementa un motor de LLM ni solicita claves de API de modelos.
- Preservá archivos, convenciones y decisiones del repositorio que adopta Nexo. No modifiques código de las pruebas sin autorización.
- Priorizá pruebas verificables, errores comprensibles y ejecución local. No agregues servidores, bases de datos, dashboards, servicios en segundo plano ni infraestructura ajena al alcance.
- No inventes requisitos, proveedores, credenciales o decisiones de negocio. Si una decisión pendiente impide avanzar, consultá al responsable; seguí con trabajo independiente.
- Ejecutá las pruebas necesarias y actualizá los criterios de aceptación y el estado de cada historia en `backlog/INDEX.md`. Informá las limitaciones reales de forma breve, sin generar informes, capturas, logs ni archivos de evidencia de implementación en el repositorio. No declares aprobaciones no obtenidas.
