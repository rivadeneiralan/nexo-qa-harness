# NEX-11 - Preparar Nexo para GitHub

**Como** responsable de Nexo, **quiero** publicar el proyecto con un historial de cambios claro y un README sencillo **para** que cualquier persona pueda conocerlo, instalarlo y comenzar a trabajar sin una curva de aprendizaje alta.

## README

- Incorporar el logo original de Nexo al comienzo del README, manteniendo el personaje, la estética retro, el verde `#00FF00`, el blanco y la firma `by alanRivadeneira`. Usar un recurso visual local al repositorio, derivado del ASCII aprobado en NEX-09, que se vea correctamente en GitHub con tema claro y oscuro. No depender de ANSI ni servicios externos para renderizarlo.
- Explicar en pocas líneas qué es Nexo, qué problema resuelve y qué puede hacer un QA con él. Dejar claro que aprovecha las sesiones nativas de Codex y Claude Code y no requiere otro servicio de IA ni una API key adicional.
- Priorizar un inicio rápido: requisitos mínimos reales, instrucciones de instalación reproducibles, `nexo init` desde el proyecto y cómo comenzar a utilizar el asistente. Mostrar `nexo configure` solo cuando sea necesario seleccionar una plantilla del catálogo.
- Presentar las tres formas de trabajo con las denominaciones y descripciones acordadas en NEX-10. No exigir que el usuario conozca términos internos como Seed, Adopt o Libre.
- Incluir un ejemplo breve de uso real y una referencia compacta de los comandos más útiles. Los comandos y ejemplos deben corresponder al producto implementado; no sugerir una instalación desde un registro npm que todavía no esté publicado.
- Mantener el tono de Alan: directo, natural, cercano y profesional. Evitar explicaciones extensas, lenguaje publicitario, jerga propia del harness o información técnica que el usuario no necesita para comenzar.
- Mover las explicaciones de mantenimiento, estructura, configuración avanzada del catálogo y detalles de integraciones a documentos específicos en `docs/` cuando corresponda. Enlazarlos desde el README sin duplicar información ni perder instrucciones necesarias. El backlog queda como referencia de desarrollo, no como requisito para utilizar Nexo.
- Documentar de forma honesta las capacidades verificadas y las que todavía dependen de una sesión autenticada o permisos externos. No prometer integraciones en vivo que no se hayan comprobado.

## Historial y publicación

- Revisar el estado real del proyecto, el backlog y Git una vez finalizadas NEX-01 a NEX-10. Si no existe un repositorio local, inicializarlo en la carpeta del proyecto. No sobrescribir configuraciones o historial existentes.
- Preservar una copia íntegra de la implementación validada antes de reorganizar cambios. Mantener esa copia fuera del árbol que se va a publicar y comprobar que se puede recuperar.
- Preparar un plan de commits incrementales por responsabilidad e historia, teniendo en cuenta las dependencias reales y los archivos compartidos. Evitar un único commit gigante, commits artificiales o ramas sin una utilidad concreta. Usar ramas funcionales cuando ayuden a separar cambios coherentes.
- Usar Conventional Commits en inglés. Mantener fechas reales de los commits y explicar que se está organizando una implementación previa; no simular días de actividad que no ocurrieron.
- Validar cada incremento de acuerdo con su alcance y comprobar que la versión final conserva la implementación completa, las pruebas y los recursos aprobados. Si un cambio transversal impide separar una historia sin duplicaciones o estados rotos, agruparlo de forma justificada.
- Revisar los archivos incluidos y las exclusiones: no publicar `node_modules`, compilaciones locales, archivos temporales, credenciales, tokens, configuración privada ni datos de clientes. Mantener el código fuente, lockfile, documentación, recursos, ejemplos y tests necesarios para reproducir el proyecto.
- Mantener el repositorio de semillas independiente. Las semillas de referencia se documentan y permanecen como ejemplos hasta que se autorice su publicación en `nexo-qa-seeds`; no crear otra fuente de catálogo ni acoplar los ciclos de mantenimiento.
- Verificar la identidad del repositorio GitHub de destino, su visibilidad y la licencia antes de publicar. Si todavía no están acordadas, consultarle a Alan sin inventarlas.
- Preparar el historial local y presentar el resumen de commits, ramas y destino. **No crear repositorios remotos, hacer push ni publicar paquetes sin autorización expresa de Alan.** Tras obtenerla, publicar únicamente en el destino aprobado y verificar el resultado remoto. No forzar pushes ni alterar ramas remotas existentes sin autorización.

## Criterios de aceptación

- [x] El README comienza con el logo y una explicación breve y clara del propósito de Nexo.
- [x] Una persona que no conoce Nexo puede identificar qué opción elegir, instalarlo y comenzar a trabajar siguiendo el inicio rápido, sin leer el backlog ni la arquitectura.
- [ ] El logo se renderiza en GitHub en los temas claro y oscuro, y los enlaces y comandos del README son válidos.
- [x] El detalle técnico sigue disponible en documentación enlazada; las capacidades y limitaciones se describen sin exagerar lo verificado.
- [x] Existe una copia recuperable de la implementación completa previa a la organización del historial.
- [x] El historial local contiene commits funcionales, coherentes y trazables, con Conventional Commits en inglés y fechas reales. Cada incremento cuenta con la validación que corresponda.
- [x] La rama final contiene el producto completo y pasa `npm ci`, `npm run typecheck`, `npm run build` y `npm test`; verificar también la instalación y el uso del paquete generado con `npm pack`.
- [x] Se revisaron los archivos que se van a publicar y no contienen dependencias instaladas, secretos ni información privada.
- [x] El destino y la visibilidad del repositorio, la licencia y el push fueron autorizados. Una vez publicado, verificar el README y el historial remoto, y comprobar el inicio rápido desde un clon limpio.

## Verificación

Se recuperaron y compararon por contenido los 1.304 archivos del respaldo externo previo a Git. Antes de organizar el historial se cotejaron los 67 archivos originales de desarrollo con esa copia. Se revisaron las exclusiones y los archivos seleccionados para Git, incluidos los ejemplos sintéticos.

El historial organiza trabajo ya implementado. Plan y reglas en 433389a, ejemplos en 7fc7a2c, skills y guías en 2324bee, CLI y pruebas en 6e5e598 e inicio rápido en 28d8e3f. Se agrupó el CLI con sus pruebas porque el punto de entrada depende de los comandos y recursos compartidos. Pasaron los ejemplos de Pytest y Playwright, la validación de las siete skills y la comprobación de los enlaces relativos. Se inspeccionó el PNG derivado del ASCII con fondo propio para ambos temas.

En un clon local limpio de main en Windows pasaron npm ci --offline con caché precargada, npm run typecheck, npm run build y npm test (32 pruebas). Se ejecutaron npm pack e instalación global del tarball con prefijo temporal. El binario instalado devolvió 0.1.0 y leyó la historia de ejemplo.

Alan autorizó el destino privado rivadeneiralan/nexo-qa-harness, las ramas main y develop y el push, sin archivo de licencia. GitHub confirmó la visibilidad privada. Se conservó el commit inicial 1935949a y se integró el historial local en fa99d71. Se publicaron main y develop con git push --atomic, sin forzar cambios.

Desde un clon limpio del remoto en Windows se comprobó que ambas ramas apuntaban al mismo commit. Pasaron npm ci --offline con caché precargada, npm run typecheck, el build y npm test (32 pruebas). Se instaló el tarball de npm pack en un prefijo vacío. El CLI instalado informó la versión 0.1.0, leyó la historia de ejemplo, inicializó un proyecto de QA funcional y comprobó sus recursos con nexo doctor.

Se leyó el [README publicado](https://github.com/rivadeneiralan/nexo-qa-harness/blob/main/README.md) mediante la API autenticada y se cotejó el identificador del PNG remoto con el local. Falta inspeccionar la página en GitHub con ambos temas. El navegador de esta sesión no estuvo disponible.
