# Nexo QA Harness

CLI local para preparar proyectos de QA con Codex y Claude Code. Requiere Node.js 24 o superior y npm. Para utilizar una plantilla de automatización, también necesitás Git con acceso al repositorio corporativo.

## Desarrollo local

Ejecutá `npm ci`, `npm run typecheck`, `npm test` y `npm run build`. Probá la entrada con `node dist/cli.js --help`. Para instalar la copia local ejecutá `npm install -g .` después de compilar. Para distribuirla ejecutá `npm pack` e instalá el archivo generado con npm.

## Preparar un proyecto

1. Si vas a utilizar una plantilla de automatización, ejecutá `nexo configure` una vez. Ingresá la URL HTTPS o SSH del repositorio corporativo **nexo-qa-seeds** y la referencia Git. Una referencia vacía selecciona la rama predeterminada remota. Git usa el acceso del usuario. Volvé a ejecutar el comando para cambiar la fuente.
2. Desde la raíz del proyecto, ejecutá `nexo init`. Cuando Nexo pregunte **¿Cómo querés trabajar en este proyecto?**, elegí una opción.

   - **Utilizar una plantilla de automatización**. Elegí un framework del catálogo para comenzar a trabajar.
   - **Integrar un framework existente**. Incorporá Nexo respetando la estructura y las tecnologías de tu proyecto. Nexo reconoce indicios de Pytest y Playwright y te permite describir otro framework.
   - **Trabajar con QA funcional**. Utilizá las capacidades de Nexo sin necesidad de contar con un framework de automatización.

   Después elegí uno o ambos asistentes y las fuentes de historias.
3. Revisá la lista de archivos y confirmá. El asistente podrá consultar `.nexo/config.yaml` y las notas en `.nexo/context/`. Si elegiste una plantilla, leé sus instrucciones y ejecutá sus comandos de preparación cuando corresponda.
4. Ejecutá `nexo doctor` y abrí el asistente desde el proyecto con tu cuenta. Si empezaste con QA funcional y querés incorporar automatización, repetí `nexo init` y elegí **Integrar un framework existente**. El contexto personalizado se conserva.

La configuración global está en `%APPDATA%/nexo/config.json` en Windows y en `$XDG_CONFIG_HOME/nexo/config.json` o `~/.config/nexo/config.json` en Unix. Podés integrar un framework existente o trabajar con QA funcional sin configurar el catálogo.

## Preparar el catálogo corporativo

Copiá el contenido de `examples/nexo-qa-seeds/` desde el repositorio de desarrollo a la raíz de tu repositorio independiente `nexo-qa-seeds`. Deben quedar `catalog.yaml`, `pytest/` y `playwright/` al mismo nivel. Verificá cada prueba siguiendo el README de su carpeta y registrá el cambio en Git según las convenciones del equipo. Agregá nuevas entradas con un ID único, nombre visible y ruta relativa. Para probar antes de publicar podés configurar una URL `file://` de un repositorio Git local con el mismo nombre. El paquete solo consulta el catálogo configurado.

## Uso y mantenimiento

- **Historias.** `nexo story local historia.md` devuelve la historia normalizada. Jira y Azure usan conectores de lectura en la sesión del asistente. El procedimiento de conexión y validación está en [Historias](docs/historias.md).
- **Skills.** En todos los modos se instalan discovery, revisión de requisitos, diseño y reporte. Si utilizás una plantilla de automatización o integrás un framework existente, también se instalan las skills de automatización, revisión y regresión. El comando `nexo results reporte.json` lee el JSON de Playwright. Hay un ejemplo trazable desde la historia hasta el reporte en `examples/qa/` del repositorio de desarrollo.
- **Diagnóstico.** `nexo doctor` muestra las herramientas en el PATH, el modo, los archivos y su estado. La validación dentro de una sesión se describe en [Asistentes](docs/asistentes.md).
- **Actualización.** Instalá la nueva versión del paquete y ejecutá `nexo update` en el proyecto. El plan compara los recursos con las huellas de `.nexo/managed.json`. Si hay una modificación local o un recurso ausente, informa el conflicto antes de escribir. Para resolverlo conservá una copia de tu edición, comparala con la versión instalada originalmente y decidí cómo reconciliarla. Reintentá cuando el recurso coincida con su versión registrada. El framework y el contexto del equipo quedan fuera del manifiesto.

## Verificación

Vitest usa proyectos temporales, Git local y fixtures sintéticas. Las pruebas del CLI se ejecutan sin conexión después de instalar las dependencias. La evidencia por historia figura en [el backlog](backlog/INDEX.md) del repositorio de desarrollo. Las pruebas de aceptación en sesiones de Codex y Claude Code y la lectura de tickets corporativos se registran por separado.

