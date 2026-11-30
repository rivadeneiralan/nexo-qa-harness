# NEX-19 - Repositorios del producto y ramas de prueba

**Como** QA, **quiero** indicar dónde tengo clonados los repositorios del producto y qué ramas utilizamos para probar **para** que Nexo pueda consultar los cambios y sus posibles afectaciones sin tener que explicarle mi entorno en cada historia.

## Alcance

- En `nexo init`, después de identificar el proyecto de QA, preguntar: **¿Dónde tenés clonados los repositorios del producto que validás?** Ayuda: «Indicá la carpeta donde tenés los repositorios de backend, frontend, BFF, microservicios y otros componentes relacionados. Nexo podrá consultarlos para analizar cambios e identificar posibles afectaciones.» Permitir omitir el paso en cualquiera de los tres modos.
- Detectar repositorios Git dentro de la carpeta indicada y presentar una selección múltiple. Permitir agregar otra carpeta o repositorio concreto si están distribuidos en distintas ubicaciones. No explorar todo el equipo ni incorporar repositorios que el usuario no haya seleccionado. Distinguir el proyecto de automatización desde el que se utiliza Nexo de los repositorios del producto; el propio repositorio puede también contener código del producto.
- Preguntar **¿Cuál es la primera rama que utilizás para realizar pruebas?** (ejemplos: `develop`, `dev`, `integration`) y **¿Cuál es la segunda rama que utilizás para realizar pruebas?** (ejemplos: `qa`, `qa_branch`, `staging`; opcional, puede quedar vacía). Son nombres Git elegidos por el usuario, no ambientes predeterminados. Ofrecer las ramas comunes como valores iniciales por repositorio y permitir excepciones individuales.
- Comprobar las ramas contra las referencias Git disponibles; informar ausencias, referencias ambiguas o repositorios inaccesibles. No asumir que un nombre identifica un ambiente desplegado, ni que su último commit está desplegado. No realizar checkout, pull, fetch o cambios en ramas automáticamente.
- Guardar rutas y selecciones en configuración local de este proyecto, excluida de Git por defecto; conservar identidades de repositorio para distinguir clones y rutas repetidas. No copiar código de otros repositorios a `.nexo/`. La selección no concede permisos de acceso que el host no tenga.
- Incorporar `nexo repos` para consultar y modificar la selección, las ubicaciones y las ramas en proyectos ya inicializados; `nexo doctor` informa estado de repositorios y referencias. Las versiones anteriores siguen funcionando sin configurarlos. `nexo update` conserva la configuración local.

## Criterios de aceptación

- [x] Seed, Adopt y Libre permiten configurar u omitir repositorios del producto con el mensaje acordado, sin confundirlos con el framework de QA.
- [x] A partir de una carpeta de prueba con varios repositorios Git se muestran las opciones y solo se conservan los seleccionados; repositorios adicionales de otras carpetas y rutas no disponibles se manejan de forma comprensible.
- [x] Se admiten ramas con nombres arbitrarios válidos, una o dos ramas y excepciones por repositorio, sin imponer `develop`, `main` o `qa`.
- [x] La selección se modifica desde `nexo repos` sin reinstalar; `doctor` informa configuración y referencias inexistentes. No se cambia el estado Git ni se versionan rutas personales.
- [x] Pruebas offline con repositorios temporales cubren detección, cancelación, duplicados, configuración de ramas, compatibilidad y preservación de archivos ajenos.
