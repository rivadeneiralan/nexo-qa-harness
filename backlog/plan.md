# Nexo — Plan de implementación

## Objetivo

Estandarizar cómo los equipos de QA de una consultora utilizan IA, sin reemplazar sus herramientas ni imponer un framework de testing. Nexo aporta procedimientos, contexto y capacidades reutilizables para Codex y Claude Code. Debe ser funcional, liviano y sencillo de mantener.

## Producto

CLI multiplataforma llamado `nexo`. TypeScript, Node.js y wizard interactivo con `@clack/prompts`. Configuración declarativa y skills en Markdown; YAML/JSON para datos estructurados. Tests unitarios con Vitest. Usar herramientas existentes antes que construir equivalentes.

## Experiencia prevista

1. El responsable puede configurar un catálogo predeterminado de plantillas (`nexo configure`).
2. En la raíz de un proyecto ejecuta `nexo init`. Selecciona Seed, Adopt o Libre y el asistente con el que trabaja.
3. **Seed:** utiliza el catálogo predeterminado o uno indicado para ese proyecto; presenta las plantillas con sus tecnologías y descripción disponibles, materializa la elegida y ejecuta discovery.
4. **Adopt:** detecta el framework existente y genera contexto de sus convenciones, sin reemplazarlo.
5. **Libre:** instala capacidades de QA funcional sin instalar ni requerir un framework de automatización.
6. El usuario configura las integraciones de historias que necesita. Acceso con autenticación delegada/OAuth cuando corresponda; opción de trabajar con archivos locales.
7. Abre Codex o Claude Code normalmente, con su propia cuenta autenticada. El asistente utiliza las instrucciones y skills instaladas en el proyecto.
8. `nexo doctor` informa el estado de configuración, archivos, herramientas y requisitos relevantes. `nexo update` actualiza exclusivamente los recursos gestionados por Nexo.

En la siguiente etapa, `nexo init` también permitirá seleccionar los repositorios clonados del producto y las ramas de prueba habituales. Desde el asistente el QA podrá solicitar la auditoría funcional de una historia y continuar con diseño, preparación de datos, ejecución y automatización de los casos seleccionados, reutilizando el framework y las herramientas disponibles.

## MVP

- CLI, configuración global, diagnóstico e inicialización interactiva.
- Tres modos con un core compartido; catálogo dinámico externo de semillas.
- Dos semillas de referencia funcionales (Pytest y Playwright) preparadas para alojarse en `nexo-qa-seeds`; nunca incorporadas como un catálogo fijo del CLI.
- Discovery determinístico inicial y enriquecimiento contextual por el asistente, bajo demanda.
- Compatibilidad real con Codex y Claude Code mediante su configuración nativa.
- Integración con gestores de historias según alcance confirmado en `decisions.md`.
- Skills funcionales de revisión de requisitos, diseño de pruebas, documentación, automatización y revisión, análisis de regresión.
- Pruebas, ejemplos, documentación mínima de instalación y mantenimiento.

## Fuera del alcance

Motor/orquestador propio de LLM, llamadas directas a APIs de modelos, servidor permanente propio, base de datos propia, memoria vectorial, dashboard, SaaS, telemetría centralizada, arquitectura obligatoria de automatización, gestión autónoma de releases o cambios de tickets, reestructuración automática de repositorios y pruebas de seguridad ofensivas. Integrar Engram opcionalmente no implica desarrollar infraestructura de memoria de Nexo. La memoria funcional corporativa compartida y actualización de reglas desde CI quedan fuera de esta etapa hasta aprobación del equipo.

## Evolución posterior a la publicación inicial (NEX-13 a NEX-18)

- Completar la lectura de Jira utilizando MCP y ACLI oficiales.
- Ofrecer memoria persistente opcional con Engram, conservando trabajo y evidencias originales en archivos locales por historia.
- Mantener un catálogo versionado de actividades y recomendaciones de modelo/esfuerzo por asistente, actualizado manualmente por Alan.
- Aplicar las recomendaciones a subagentes nativos especializados con contexto acotado e independiente cuando sea compatible, sin cambiar la configuración principal del usuario ni duplicar su selector.
- Evaluar la calidad, consumo, tiempo y recuperación de contexto con casos de QA reproducibles. No afirmar ahorros hasta medirlos; preservar un flujo funcional sin Engram ni subagentes.

## Flujo de QA transversal (NEX-19 a NEX-23)

- Descubrir los repositorios del producto clonados en las carpetas elegidas por el QA y permitir seleccionar cuáles consultar. Configurar primera y segunda rama de prueba (segunda opcional) sin imponer nombres.
- Identificar y reutilizar capacidades del framework y del asistente antes de recomendar una utilidad complementaria.
- Auditar cambios funcionales asociados a una historia y posibles impactos entre los repositorios seleccionados, sin modificar el código del producto ni asumir la versión desplegada.
- Continuar con escenarios, preparación de datos autorizada, ejecución funcional y automatización de casos seleccionados. Distinguir hallazgos del análisis de resultados observados de pruebas.
- Ofrecer utilidades adicionales bajo demanda: matrices, datos sintéticos y capacidades de testing web/mobile que falten en el proyecto. No instalar herramientas redundantes.

Esta etapa prepara la incorporación futura de conocimiento funcional compartido, pero funciona usando únicamente fuentes locales e integraciones autorizadas. La base corporativa y su actualización por CI no forman parte del alcance actual.

## Definición de éxito

- Se puede instalar en Windows y en entornos Unix soportados por Node.
- Seed funciona con un catálogo externo y no tiene frameworks hardcodeados en el CLI.
- Adopt preserva un framework preexistente y Libre funciona sin automatización.
- Las mismas capacidades de QA están disponibles desde Codex y Claude Code usando sus sesiones autenticadas.
- El código es entendible para un mantenedor que conoce TypeScript pero no participó del proyecto.
- Las pruebas del CLI funcionan sin credenciales reales, acceso a servicios externos ni consumo de tokens de IA.
- La documentación distingue el flujo realmente verificado de las integraciones que requieren acceso de un usuario real.

## Implementación

Implementar y comprobar una historia por vez; mantener las decisiones confirmadas. No agregar servicios ni patrones de diseño para anticipar necesidades futuras. Cualquier elección no acordada que cambie el producto requiere validación del responsable. Las decisiones rutinarias y reversibles de implementación deben elegir la alternativa más simple.
