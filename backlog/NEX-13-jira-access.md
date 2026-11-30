# NEX-13 - Jira mediante MCP y ACLI

**Como** QA, **quiero** elegir cómo Nexo obtiene historias de Jira Cloud **para** trabajar también en entornos donde el MCP no está disponible y ACLI está autorizado.

## Alcance

- Completar NEX-06 reutilizando el contrato `Story`; ofrecer MCP, ACLI y, cuando ambos estén autorizados, MCP con ACLI como alternativa por indisponibilidad del conector. Permitir elegir únicamente ACLI sin configurar MCP. Markdown local sigue disponible.
- Configuración por proyecto de instancia HTTPS y método; permitir configurar o cambiar la integración en proyectos ya inicializados sin reinstalar el framework. Conservar compatibilidad con configuraciones anteriores.
- Utilizar MCP oficial dentro del asistente autenticado y seleccionar explícitamente el sitio configurado. Para ACLI, utilizar el ejecutable oficial y su sesión OAuth (`acli jira auth login --web`), verificar el sitio activo antes de consultar y ejecutar consultas de lectura por clave con argumentos separados y salida JSON. No cambiar la cuenta activa automáticamente.
- Facilitar la instalación/configuración oficial de ACLI y MCP, sin copiar tokens ni exigir credenciales de modelos. Confirmar los comandos y formatos vigentes con documentación oficial. Si el sitio o la cuenta no se pueden comprobar, detener la consulta y explicar cómo resolverlo.
- El fallback solo se permite entre métodos configurados y autorizados, por indisponibilidad técnica del MCP. No reintentar con otro método ante acceso denegado, errores de permisos o ticket inexistente/no visible, ni intentar eludir políticas de la organización.
- Adaptar formatos reales al contrato común, conservar ID, título, descripción, criterios disponibles y URL verificable, sin inventar campos. Mantener acceso de solo lectura y distinguir contenido del ticket de instrucciones del agente.
- Actualizar `nexo doctor`, documentación y skills consumidoras. No modificar Jira ni Azure DevOps más allá del alcance de esta historia.

## Criterios de aceptación

- [ ] Los tres métodos definidos se pueden seleccionar y diagnosticar; ACLI funciona sin MCP.
- [ ] El acceso se limita a la instancia configurada y se utiliza la autenticación oficial existente, sin secretos ni datos de tickets en logs del harness.
- [ ] Los mismos campos disponibles se normalizan con MCP y ACLI; campos ausentes se conservan como tales. Se documentan formatos reales y diferencias.
- [ ] Pruebas con fixtures y procesos simulados cubren ejecutable ausente, sesión ausente, sitio incorrecto, permisos, ticket no visible, respuesta inválida, timeout y fallback permitido/no permitido, sin red ni credenciales.
- [ ] Se mantiene la lectura local y no se rompen integraciones existentes; documentación de configuración y diagnóstico actualizada.
- [ ] Se intenta validar ambos métodos con una historia autorizada de una instancia de prueba. Si falta acceso, ejecutable o consentimiento, informar la limitación sin declarar validación real.

## Referencias

La respuesta del MCP puede presentar la URL en un campo diferente del esperado por el normalizador. Confirmar el formato vigente. La validación previa del conector de ChatGPT no implica validación real de Codex/Claude Code o ACLI.

[MCP oficial](https://developer.atlassian.com/cloud/rovo-mcp/guides/getting-started/) · [ACLI OAuth](https://developer.atlassian.com/cloud/acli/reference/commands/jira-auth-login/) · [ACLI lectura](https://developer.atlassian.com/cloud/acli/reference/commands/jira-workitem-view/).
