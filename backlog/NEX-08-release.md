# NEX-08 — Actualización, pruebas y entrega

**Como** mantenedor, **quiero** actualizar las capacidades de Nexo y verificar el MVP **para** mantenerlo sin alterar el framework de cada cliente.

## Alcance

- `nexo update`: actualizar únicamente recursos gestionados por la versión instalada de Nexo. Mostrar cambios y conflictos; conservar contenido no gestionado/modificado localmente. No actualizar automáticamente el framework obtenido por Seed.
- `nexo doctor`: completar diagnóstico de modo, archivos gestionados, compatibilidad y disponibilidad de herramientas. No informar éxito de autenticaciones aún no verificadas.
- Documentar instalación, comandos, configuración global, catálogo oficial, tres modos, integración y actualización. Incluir instrucciones para trasladar las semillas de referencia de NEX-03 al repositorio independiente `nexo-qa-seeds`; no crear/publicar repositorios externos sin autorización.
- Validar todos los flujos con proyectos temporales y Git local. Configuración y tests sin red. Preparar pruebas manuales de los dos asistentes y las dos integraciones remotas cuando el usuario cuente con acceso.
- Revisar el código final por claridad, dependencias innecesarias, duplicaciones y comentarios largos. Simplificar lo que no aporte valor y ejecutar de nuevo todos los gates.

## Matriz de aceptación del MVP

| Escenario | Resultado esperado |
|---|---|
| Seed con catálogo dinámico | Selección, copia y trazabilidad sin origen alternativo |
| Adopt Pytest | Framework original intacto, contexto detectado |
| Adopt Playwright | Framework original intacto, contexto detectado |
| Libre | Capacidades funcionales sin runner, catálogo ni servidor |
| Cancelación/error | Sin pérdida de archivos ni estado engañoso |
| Reinstalación/actualización | Sin duplicación ni sobreescritura no autorizada |
| Codex/Claude | Recursos nativos; sesión del usuario, sin API key adicional |
| Jira/Azure/local | Lectura normalizada; acceso remoto condicionado a permisos reales |
| Regresión | Reporte fundamentado en resultados reales |

## Criterios de aceptación

- [x] Build, typecheck y tests aprobados y reproducibles.
- [x] Pruebas de integración del CLI para los tres modos y escenarios de error.
- [x] README permite instalar y utilizar el producto sin conocimiento interno.
- [x] No hay dependencias de servicios propios ni procesos residentes.
- [x] Entrega final indica qué se verificó en vivo, qué se verificó con fixtures y qué sigue pendiente por falta de credenciales.
- [x] Todas las historias actualizadas en `INDEX.md` con su estado.
