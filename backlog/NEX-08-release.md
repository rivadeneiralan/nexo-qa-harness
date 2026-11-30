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

- [x] Build, typecheck y tests aprobados y reproducibles; registrar comandos y resultados.
- [x] Pruebas de integración del CLI para los tres modos y escenarios de error.
- [x] README permite instalar y utilizar el producto sin conocimiento interno.
- [x] No hay dependencias de servicios propios ni procesos residentes.
- [x] Entrega final indica qué se verificó en vivo, qué se verificó con fixtures y qué sigue pendiente por falta de credenciales.
- [x] Todas las historias actualizadas en `INDEX.md` con estado y evidencia de aceptación.

## Verificación

Windows 10, Node 24.13.0, npm 11.8.0. npm ci --offline con caché precargada, npm run typecheck, npm run build y npm test aprobados (29 pruebas en 8 archivos). La prueba de terminal invocó el binario compilado con Clack, una configuración aislada, tres proyectos y Git local. Verificó configure, Seed, Adopt, Libre, doctor, update y Ctrl+C (130). Seed también se verificó con rama, tag y commit apuntando a una revisión anterior. La prueba de actualización verificó hashes, bloque de instrucciones, conflictos, cancelación, idempotencia y preservación del framework/contexto. npm pack e instalación offline del tarball en un directorio temporal; nexo --help, --version, story local y results funcionaron. El tarball contiene siete skills y excluye el catálogo de ejemplo. Los dos runners pasaron sus ejemplos. Sesiones reales de asistentes y acceso a Jira/Azure pendientes según docs/asistentes.md y docs/historias.md.

Linux x86_64 en Docker Desktop, imagen node:24-bookworm, Node 24.22.3, npm 11.19.1 y Git 2.39.5. Se instalaron las dependencias con npm ci y se precargó la caché del paquete. En un contenedor temporal sin red pasaron npm run typecheck, npm run build y npm test (29 pruebas en 8 archivos). npm pack e instalación del tarball con npm install --offline en un prefijo vacío completadas. Desde fuera del proyecto, el binario instalado respondió a nexo --version (0.1.0), --help, doctor, story local y results.
