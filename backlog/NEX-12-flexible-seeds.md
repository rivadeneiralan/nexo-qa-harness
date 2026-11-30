# NEX-12 - Catálogo flexible de plantillas

**Como** QA de una consultora, **quiero** elegir el repositorio de plantillas de mi equipo y conocer las tecnologías de cada opción **para** utilizar Nexo en distintos proyectos sin modificar el harness.

## Flujo

- `nexo configure` permite definir o cambiar el catálogo Git predeterminado (URL y referencia opcional).
- Al elegir **Utilizar una plantilla de automatización** en `nexo init`, ofrecer el catálogo predeterminado si existe o la opción de indicar otro repositorio y referencia para este proyecto. Si no hay un catálogo global, permitir indicar el origen directamente. No pedir estos datos en los otros modos.
- Leer `catalog.yaml` del repositorio elegido, mostrar el nombre, las tecnologías y la descripción disponibles de cada plantilla, y permitir elegir una sola.
- Registrar el origen, la referencia y el commit efectivo de la plantilla seleccionada en `.nexo/config.yaml`. Elegir otro catálogo en `init` no cambia el predeterminado global.

## Alcance

- Eliminar la exigencia de que el repositorio se llame `nexo-qa-seeds`. Conservar la validación de URLs Git admitidas, referencias, ausencia de credenciales en la URL y las garantías de rutas y colisiones de NEX-03.
- Mantener un único catálogo efectivo por inicialización; no agregar perfiles, agregación de catálogos, servicios ni nuevas dependencias innecesarias.
- Extender el catálogo externo con `technologies` (lista de strings no vacíos) y `description` (string no vacío), ambos opcionales. Los campos existentes `id`, `name` y `path` siguen siendo obligatorios. Los catálogos antiguos siguen funcionando sin migración.
- Mostrar los metadatos declarados en el selector y conservarlos como contexto de la plantilla elegida para el asistente. Distinguir tecnologías declaradas por el catálogo de las detectadas en los archivos. No inferir tecnologías ausentes ni incorporar un listado fijo de frameworks al selector.
- Mantener el discovery existente, la autenticación Git del usuario, la vista previa y la confirmación antes de copiar. No ejecutar scripts de las plantillas ni modificar los frameworks ya instalados.
- Actualizar los ejemplos, README, guía de mantenimiento y ayuda/mensajes afectados con el tono de NEX-10. Los ejemplos siguen siendo referencias, no un catálogo incorporado al CLI.

## Ejemplo de catálogo

```yaml
seeds:
  - id: api-pytest
    name: Automatización de APIs
    path: api-pytest
    technologies: [Python, Pytest, Requests]
    description: Framework para pruebas REST
```

## Criterios de aceptación

- [x] `nexo configure` admite repositorios Git válidos con nombres distintos a `nexo-qa-seeds` y sigue rechazando entradas inválidas o con credenciales.
- [x] `nexo init` permite usar el catálogo predeterminado o elegir otro solo para el proyecto; funciona también sin predeterminado y no cambia la configuración global al elegir otro origen.
- [x] Los modos de framework existente y QA funcional no requieren catálogo ni agregan preguntas sobre él.
- [x] Dos repositorios Git locales de prueba con catálogos diferentes presentan sus propias opciones, incluida una tecnología o plantilla agregada sin modificar el CLI.
- [x] El selector presenta los metadatos disponibles; se conservan como contexto de la plantilla elegida y los catálogos antiguos siguen funcionando.
- [x] Los metadatos opcionales inválidos producen un error comprensible antes de instalar. La cancelación, los conflictos, las rutas inválidas y los fallos Git no dejan una instalación parcial.
- [x] Se copia únicamente la plantilla seleccionada y se registra su repositorio, referencia y commit real. No se modifican plantillas instaladas previamente ni se ejecutan scripts automáticamente.
- [x] Se actualizan los ejemplos y la documentación. Las pruebas unitarias, de integración y del wizard cubren el nuevo flujo y las regresiones.
- [x] Pasan `npm ci`, `npm run typecheck`, `npm run build` y `npm test`. El paquete de `npm pack` funciona en un proyecto temporal; registrar los sistemas operativos realmente comprobados y cualquier limitación.

## Verificación

Verificada en Windows con Node.js 24.13.0, npm 11.8.0 y Git 2.52.0.windows.1.

- `npm ci --cache "$env:TEMP/nexo-npm-cache" --no-audit --no-fund` instaló las dependencias del lockfile. `npm run typecheck` y `npm run build` finalizaron con código 0.
- `npm test` pasó las 51 pruebas de los 9 archivos. Las pruebas de integración comprobaron la lectura de entradas antiguas, los metadatos inválidos en una entrada sin seleccionar, la resolución de rama, tag y commit, y la conservación del destino ante cancelación, colisión, ruta inválida o fallo Git.
- El wizard se ejecutó con dos repositorios Git locales. En `catalogo-equipo` ofreció el catálogo de ejemplo e instaló Pytest desde `HEAD`. En `catalogo-cliente` mostró «Equipo Lua», «Lua, Busted» y «Pruebas de dominio». Instaló el contenido del tag `v1` aun cuando la rama ya tenía otro commit. El origen, la referencia y el hash guardados coincidieron con Git. La declaración de tecnologías quedó separada de los indicios de discovery.
- El mismo recorrido probó la elección por proyecto con y sin predeterminado. Comprobó el contenido del archivo global en el primer caso y su ausencia en el segundo. Los otros dos modos completaron el wizard sin preguntas de catálogo. Repetir `init` y ejecutar `update` conservó una edición local de la plantilla. El script `postinstall` de prueba no se ejecutó.
- `npm pack --pack-destination <temporal>` generó `nexo-qa-harness-0.1.0.tgz` con 29 archivos, incluido el CLI y sin un catálogo incorporado. Desde ese directorio, `npm install --prefix install --offline --cache "$env:TEMP/nexo-npm-cache" --no-audit --no-fund ./nexo-qa-harness-0.1.0.tgz` instaló el paquete. El ejecutable instalado respondió a `--help` y `--version` (0.1.0). Con `NEXO_TEST_CLI` apuntando al CLI instalado, `npm test -- terminal.test.ts` volvió a pasar el recorrido con los dos repositorios.
- La verificación de esta historia se ejecutó en Windows. Docker no pudo conectar con el daemon y WSL devolvió «Acceso denegado». Las pruebas de catálogos usaron Git local.
