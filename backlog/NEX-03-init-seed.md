# NEX-03 — Inicialización y modo Seed

> Historia original verificada. NEX-12 amplía el origen del catálogo y sus metadatos según las decisiones D-05 y D-12 vigentes.

**Como** QA de un nuevo proyecto, **quiero** seleccionar un framework del catálogo corporativo **para** arrancar desde una base mantenida por mi equipo.

## Flujo

`nexo init` desde la raíz del proyecto → elegir Seed, Adopt o Libre → elegir asistente(s) y opciones relevantes → mostrar cambios previstos → aplicar instalación. Para Seed, cargar únicamente `nexo-qa-seeds` desde la configuración global, leer `catalog.yaml`, presentar entradas disponibles y copiar solo la seleccionada a la ubicación de trabajo. No ofrecer Git personalizado, directorio local ni URL alternativa durante `init`.

## Alcance

- Implementar extracción Git a un directorio temporal usando la autenticación existente; resolver la referencia a commit. No conservar `.git` de la fuente en el framework generado.
- Validar catálogo y rutas sin salir del repositorio obtenido. No seguir referencias que escapen del contenido de la semilla.
- Verificar colisiones, mostrar cambios y evitar sobreescritura de archivos existentes. Limpiar temporales propios tras éxito o error.
- Registrar id de semilla, repositorio, referencia y commit en `.nexo/config.yaml`.
- Preparar dos semillas de referencia pequeñas y funcionales (Pytest y Playwright) y un `catalog.yaml` en `examples/nexo-qa-seeds/`, listos para trasladarse al repositorio independiente. Cada una incluye dependencias, configuración, instrucciones mínimas y una prueba de ejemplo que no depende de un servicio externo. No añadirlas al paquete CLI como fallback ni catálogo fijo. Usar un repositorio Git local temporal para validar el flujo. No crear un repositorio remoto oficial ni inventar su URL.
- Integrar con discovery de NEX-04 e instalación de recursos de NEX-05.

## Criterios de aceptación

- [x] Agregar una entrada nueva a un catálogo de prueba la hace seleccionable sin modificar código de Nexo.
- [x] Seed funciona con distintas semillas; únicamente consulta el repositorio configurado.
- [x] Falla de acceso o catálogo inválido no deja instalación parcial marcada como correcta.
- [x] Una colisión no sobrescribe archivos; cancelar no modifica el destino.
- [x] No ejecuta scripts de una semilla automáticamente ni impone una arquitectura adicional.
- [x] Registra el commit efectivo, no solo una referencia mutable.
- [x] Ambas semillas de referencia tienen una prueba de ejemplo ejecutable y documentación breve; el CLI funciona con el catálogo externo, no con estas copias como origen alternativo.

## Verificación

npm run typecheck, npm run build y npm test pasaron (11 pruebas). Git temporal con tres semillas, colisión, cancelación, ruta inválida y fuente inaccesible. python -m pytest y npm test de la semilla Playwright pasaron una prueba cada uno. Discovery y recursos nativos se integran en las historias siguientes.
