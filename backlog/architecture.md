# Arquitectura propuesta

## Principios

Local-first, sin procesos residentes propios de Nexo, independiente del runner de pruebas y del proveedor de IA. Usar código determinístico para detección, lectura, validación, copia y normalización; IA para actividades cuyo valor dependa del razonamiento. No toda tarea necesita subagentes. Separar generación de pruebas de revisión independiente cuando aporte valor, usando únicamente capacidades nativas del asistente.

## Componentes

```text
nexo-qa-harness/
  src/
    cli/          # comandos y Clack
    config/       # configuración y validación
    installer/    # preparación e instalación
    discovery/    # detección de repositorios
    seeds/        # catálogo y adquisición Git
    adapters/     # asistentes e integraciones
  skills/         # fuente única de procedimientos
  tests/
  backlog/
  package.json
```

La estructura es orientativa: eliminar directorios o capas innecesarias. No introducir un contenedor DI, buses de eventos, un sistema de plugins genérico ni jerarquías de clases sin una necesidad probada. Usar funciones y datos simples. Los adaptadores son pequeños módulos para las diferencias reales de cada herramienta.

## Proyecto inicializado

```text
project/
  .nexo/
    config.yaml
    context/
      project.md
      testing.md
    managed.json
  # ubicación nativa de instrucciones y skills del asistente seleccionado
  # framework existente/generado, cuando corresponda
```

El CLI conserva un único origen de las skills y materializa los recursos en las ubicaciones nativas vigentes de cada asistente. Verificar sus especificaciones oficiales antes de implementar los adaptadores. No usar symlinks como requisito para Windows. Los archivos existentes del usuario se conservan; si es necesario añadir instrucciones, utilizar una sección identificable o una integración no invasiva y prever conflictos.

## Configuraciones

- Global: archivo de configuración del usuario en una ubicación de datos de aplicación apropiada al sistema operativo; no almacenar credenciales de modelos ni tokens Git. `nexo configure` define el repositorio de plantillas predeterminado; `init` permite utilizarlo o indicar otro origen solo para el proyecto en modo Seed.
- Proyecto: modo, asistentes elegidos, framework detectado si existe, origen de semilla cuando aplique e integraciones. Solo datos no sensibles.
- `managed.json`: versión del harness y huellas/identidad de recursos que gestiona Nexo; permite actualizar sin sobrescribir cambios ajenos. Mantener el formato mínimo que permita cumplir ese propósito.

## Catálogo externo de seeds

Un único repositorio Git efectivo por inicialización, con un catálogo en su raíz, sin exigir un nombre de repositorio concreto. Convención del catálogo (el esquema se valida):

```yaml
seeds:
  - id: pytest
    name: Python + Pytest
    path: pytest
    technologies: [Python, Pytest]
    description: Framework para pruebas de servicios
  - id: playwright
    name: TypeScript + Playwright
    path: playwright
```

Cada directorio contiene un framework funcional y sus instrucciones. El catálogo no está incorporado al CLI. Las rutas referidas deben quedar dentro del contenido obtenido. El repositorio se obtiene por Git utilizando autenticación ya disponible. Registrar repositorio, referencia y commit efectivo; no sincronizar el framework con la semilla después de su creación. No ejecutar scripts arbitrarios de una semilla por el solo hecho de copiarla; explicar los comandos de preparación y dejar que el usuario decida cuándo ejecutarlos.

`technologies` y `description` son opcionales. Mostrar y conservar estos metadatos declarados cuando existan, diferenciándolos del discovery determinístico de archivos. Los catálogos previos siguen siendo válidos.

## Modo de instalación

Seed y Adopt convergen en discovery; Libre omite la detección de runner como requisito. Todos convergen en escritura de configuración y recursos nativos. Usar un plan de instalación comprobable previo a escribir, detener ante colisiones y respetar la cancelación del wizard.

## Contratos comunes

Definir tipos pequeños para configuración, entrada del catálogo, resultado de discovery, historia (id, título, descripción, criterios de aceptación, origen/URL y campos disponibles) y resultados de pruebas (identidad, estado, duración y evidencia/referencia si existe). No fabricar datos ausentes. El análisis de regresión consume archivos de reportes normalizados o un formato documentado, no necesita conocer el runner concreto.

## Actualización y validación

Versionar paquete y recursos; actualización explícita de archivos gestionados, no sincronización de pruebas. Detectar modificaciones locales y mostrar los conflictos en vez de sobrescribirlos. `doctor` no necesita leer o imprimir secretos. Tests unitarios e integraciones locales con directorios temporales, catálogo Git de prueba y fixtures sintéticas. No crear infraestructura de QA aparte para probar Nexo.

## Memoria y ejecución especializada (evolución NEX-13 a NEX-18)

- Jira: reutilizar MCP nativo y ACLI oficial con sesión autorizada, una instancia explícita por proyecto y contrato de historia común. La selección de transporte no cambia permisos; el fallback no se usa para eludir restricciones.
- Memoria: integración opcional con Engram, gestionada mediante sus capacidades oficiales, local por defecto. No administrar su SQLite directamente. Separar memoria recuperable del proyecto de los artefactos originales de cada historia. `.nexo/stories/` es una ubicación propuesta para esos artefactos privados, identificados sin colisiones por origen y proyecto. No incluir los artefactos de trabajo en las actualizaciones de recursos gestionados.
- Contexto: proporcionar a cada actividad las fuentes, decisiones confirmadas y referencias necesarias; no inyectar toda la memoria ni todo el historial. El conocimiento funcional se consume por referencias con origen y ámbito, dejando abierta una futura fuente externa sin implementar infraestructura ni abstraer innecesariamente.
- Política: un catálogo versionado contiene actividades, modelo y esfuerzo por asistente, alternativas compatibles y justificación. Alan mantiene las recomendaciones manualmente. El CLI distribuye los recursos nativos derivados del catálogo; no modifica la configuración principal global del asistente ni añade otro selector de modelos.
- Ejecución: el agente principal conserva su conversación, modelo y esfuerzo. Las actividades especializadas delegables usan subagentes nativos nuevos con contexto acotado e independiente; no se considera limpio un fork del historial. Informar configuración recomendada y efectiva cuando sea observable. Verificar capacidades reales por versión y host, y degradar de forma explícita si no hay soporte.
- Evidencia: el resultado del subagente referencia requisitos y evidencias originales; revisión independiente no equivale a aprobación automática. Benchmark local reproducible, con entradas y criterios esperados sintéticos, calidad, tiempos y consumo observado; no depender de IA para ejecutar la suite normal del CLI.

## Flujo transversal de QA (evolución NEX-19 a NEX-23)

- Repositorios: el directorio donde se instala Nexo es el proyecto de trabajo, no necesariamente el código del producto. Una configuración local por proyecto conserva los repositorios Git seleccionados, sus identidades, primera y segunda rama de prueba y excepciones individuales. Las rutas de cada equipo no se versionan. `nexo repos` permite mantener esa selección; no se amplían permisos ni se modifican ramas al consultar.
- Ambiente: la rama asociada a una historia, las bases de comparación y el ambiente real de pruebas son datos distintos. Confirmar las referencias disponibles y la versión desplegada cuando sea necesario; informar si no se puede comprobar.
- Capacidades: el discovery combina señales de manifests y archivos del proyecto con herramientas autorizadas disponibles en el host. Usar lo que ya funciona, sin copiar configuraciones sensibles ni afirmar disponibilidad inferida. Las utilidades optativas complementan capacidades faltantes.
- Auditoría funcional: a partir de la historia y referencias Git comprobadas se realiza análisis acotado de cambios e impacto potencial en los componentes seleccionados; se generan escenarios con criterios y fuentes. El catálogo de actividades y el contexto por historia incorporan las nuevas actividades, aprovechando la política nativa existente.
- Validación: el QA continúa con preparación de datos y ejecución en el entorno autorizado utilizando herramientas existentes (por ejemplo helpers HTTP, conectores de datos, Playwright o navegador nativo). Los hallazgos de análisis no son resultados PASS/FAIL. Los resultados observados y decisiones se guardan como trabajo local por historia; la automatización se integra al framework del proyecto autorizado.
- Conocimiento: referencias a reglas, dependencias y fuentes de información mantienen separado el conocimiento funcional de memoria/artefactos de trabajo, de modo que una fuente corporativa futura pueda complementar las actuales. No construir base ni servicio compartido en esta etapa.
