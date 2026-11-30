# NEX-14 - Memoria local opcional con Engram

**Como** QA, **quiero** conservar y recuperar aprendizajes relevantes del proyecto entre sesiones **para** no repetir descubrimientos ni depender de un único chat.

## Alcance

- Ofrecer Engram como integración opcional, local por defecto, en `nexo init` y permitir habilitarla después sin reinicializar el proyecto. Detectar el binario y su versión; si falta, facilitar su instalación oficial con autorización del usuario. Si no puede instalarse o configurarse, permitir continuar sin Engram.
- Reutilizar la configuración y el protocolo oficiales de Engram para Codex y Claude Code, verificar compatibilidad por versión y preservar configuración existente. Nexo no instala un motor propio de memoria ni administra directamente SQLite. Usar el transporte y ciclo de vida soportados por la integración oficial; no crear un servicio residente de Nexo.
- La identidad de memoria debe corresponder al proyecto/repositorio real, sin recuperar recuerdos de otros clientes o proyectos. Confirmar el alcance con el mecanismo nativo de Engram. No activar sincronización Git, Cloud ni exportaciones automáticas.
- Guardar aprendizajes relevantes y confirmados (convenciones, decisiones, descubrimientos) y resúmenes acotados para retomar sesiones. Buscar antes de guardar duplicados; recuperar por relevancia y ámbito, no inyectar toda la memoria. No persistir credenciales ni volcados de herramientas o conversaciones completas como parte del protocolo de Nexo. Revisar también el comportamiento de captura automática de la integración oficial; no habilitar captura incompatible con el alcance.
- La memoria no sustituye requisitos originales, resultados ni evidencia de QA; si entra en conflicto con fuentes vigentes, verificarlas y señalar la discrepancia. Preparar las skills para funcionar sin Engram y no acoplarlas a un repositorio corporativo futuro.
- `nexo doctor` informa disponibilidad, configuración y límites verificables, sin exponer secretos ni contenido de memorias. `nexo update` no borra recuerdos ni altera configuración ajena. Documentar datos locales y cómo deshabilitar la integración.

## Criterios de aceptación

- [ ] Con Engram disponible, el usuario puede habilitar y verificar la integración con cada asistente soportado; las configuraciones previas se conservan.
- [ ] Con Engram ausente, deshabilitado, incompatible o con MCP no autorizado, Nexo mantiene sus capacidades de QA y explica la situación.
- [ ] En una prueba autorizada se guarda un aprendizaje sintético, se recupera desde una sesión nueva y se comprueba que no aparece al consultar otro proyecto. No se comparte información fuera del proyecto.
- [ ] El ciclo de instalación/actualización respeta recursos existentes, cancelación y datos de memoria. No incorpora una base de datos propia ni activa sincronización externa.
- [ ] Pruebas offline cubren detección, configuración, preservación, errores y ausencia del ejecutable. La integración real se verifica por host y versión cuando haya acceso.

## Referencias

Consultar [Engram](https://github.com/Gentleman-Programming/engram) y su [guía de integración oficial](https://github.com/Gentleman-Programming/engram/blob/main/docs/AGENT-SETUP.md) antes de implementar.
