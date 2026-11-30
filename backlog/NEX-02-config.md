# NEX-02 — Configuración global y diagnóstico

**Como** responsable de un equipo, **quiero** configurar una sola vez la fuente de semillas **para** reutilizarla en todos los proyectos.

## Alcance

- `nexo configure`: solicitar URL Git del repositorio `nexo-qa-seeds` y referencia (rama, tag o commit; default de rama remota si corresponde). Persistir globalmente por usuario. Permitir cambiar explícitamente esta configuración con el mismo comando.
- No solicitar credenciales Git: el cliente Git utiliza la autenticación ya disponible. No aceptar secretos embebidos en configuración persistente.
- Implementar lectura/validación y detectar ausencia de configuración. Repositorio inaccesible: explicar el problema y cómo volver a intentar.
- `nexo doctor`: informar versión de Nexo, Node, Git, asistentes disponibles y estado de proyecto si existe. Verificar requisitos según modo; no bloquear Libre o Adopt por ausencia de catálogo.

## Criterios de aceptación

- [x] Configuración de semillas reutilizada entre dos proyectos; no se solicita de nuevo en `init`.
- [x] El nombre del repositorio corresponde a `nexo-qa-seeds` y no se elige una fuente alternativa en wizard.
- [x] Configuración inválida/cancelada no corrompe la anterior.
- [x] `doctor` no lee/expone tokens ni requiere acceso al modelo.
- [x] Pruebas con directorio de configuración aislado y valores simulados.

## Verificación

Pasaron npm run build, npm run typecheck y npm test (6 pruebas). node dist/cli.js doctor informó herramientas y configuración ausente. Pruebas aisladas de reutilización desde dos proyectos y preservación tras cancelación y valores inválidos. La integración con init se comprueba en NEX-03.
