# NEX-06 — Integraciones de historias

**Como** QA, **quiero** leer historias de Jira, Azure DevOps o archivos locales **para** trabajar con criterios de aceptación reales sin copiar y pegar manualmente.

## Alcance

- Jira, Azure DevOps y Markdown local. Acceso de lectura únicamente para MVP; no transicionar tickets, modificar historias ni publicar comentarios automáticamente.
- Configurar por proyecto el proveedor y valores no sensibles (instancia/organización/proyecto cuando corresponda). Seleccionar integraciones necesarias en la configuración de proyecto; el wizard no solicita credenciales de modelo.
- Priorizar conectores, MCP o CLI oficiales compatibles con el asistente, con OAuth/autenticación delegada y sesión del usuario. Validar las opciones vigentes con la documentación del proveedor. No implementar proveedor de identidad ni copiar tokens de la cuenta de IA. Si la modalidad exige registro de aplicación o permisos administrados, documentar el paso real para el usuario; no inventar client IDs, tenants ni callbacks.
- Normalizar resultados a un contrato pequeño: identificador, título, descripción, criterios disponibles, URL/origen, otros campos útiles si están presentes. No exigir campos que el proveedor no entregue.
- Usar archivos locales como alternativa offline. El consumidor de historias no depende de Jira/Azure concretamente.
- Si un conector no está configurado, informar con precisión y permitir el resto del trabajo. No simular lectura de un ticket real.

## Criterios de aceptación

- [x] Una misma skill puede consumir una historia de cada uno de los tres orígenes usando el mismo contrato.
- [x] Autenticación delegada documentada para Jira y Azure DevOps; pruebas de adaptación con fixtures, incluyendo campos faltantes, acceso denegado y ticket inexistente.
- [ ] Validación real contra Jira/Azure cuando el responsable aporte la cuenta y permisos; si no hay acceso, reportar pendiente de validación, no darlo por aprobado.
- [x] No almacenar credenciales en `.nexo`, repositorio ni logs.
- [x] Se puede usar Nexo sin integración remota.

## Verificación

npm run typecheck, npm run build y npm test pasaron (18 pruebas). Contrato común comprobado con fixtures locales, acceso denegado y ticket inexistente. OAuth y lectura asistida documentados en docs/historias.md. Sin ticket ni acceso corporativo suministrados.
