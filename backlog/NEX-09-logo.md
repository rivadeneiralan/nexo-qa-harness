# NEX-09 - Identidad visual de la CLI

**Como** usuario de Nexo, **quiero** ver su logotipo al abrir la CLI o consultar la ayuda **para** reconocer el producto y mantener una identidad visual propia.

## Alcance

- Usar el diseño original de `nexo logo ascii.txt`, ubicado en la raíz del proyecto. Mantener su estética retro y pixel art, incluyendo el personaje y la firma `by alanRivadeneira`.
- Renderizar `@` en blanco y `+` en verde `#00FF00` mediante ANSI, sin establecer un fondo. La firma debe quedar en texto simple, sin estilos ni colores explícitos. Restablecer el estilo antes de la firma y del resto de la salida.
- Preservar exactamente los caracteres, espacios, alineación y saltos de línea del diseño original. No redibujar, recortar, centrar ni ajustar el ancho del logo.
- Centralizar el logo y su renderizado en un único recurso reutilizable, disponible también en el paquete instalado. Evitar duplicar el dibujo o incorporar dependencias innecesarias.
- Mostrar el logo antes de la ayuda al ejecutar `nexo` sin argumentos o `nexo --help` desde una terminal interactiva.
- En terminales sin soporte de color o con `NO_COLOR` presente y no vacío, mostrar el mismo logo en texto plano si la ejecución es interactiva. No forzar colores.
- Omitir por completo el logo en CI, ejecuciones no interactivas, salidas redirigidas o destinadas a procesamiento automático. Mantener las salidas de los demás comandos sin el logo.

## Criterios de aceptación

- [x] El logo de `nexo` y `nexo --help` coincide con el ASCII original, independientemente del color.
- [x] En una terminal compatible con color verdadero, `@` se renderiza en blanco y `+` en verde RGB (0, 255, 0), sin modificar el fondo ni arrastrar estilos a la firma o ayuda.
- [x] `NO_COLOR` y las terminales sin soporte de colores muestran el diseño interactivo en texto plano, sin secuencias ANSI de color.
- [x] Los flujos automatizados, CI y stdout redirigido no incluyen el logo. `--version`, `story`, `results` y el resto de comandos conservan sus salidas y contratos.
- [x] El recurso está disponible al instalar el tarball generado con `npm pack`, sin depender de la carpeta de desarrollo.
- [x] Hay pruebas determinísticas del renderizado, las condiciones de presentación y la conservación del ASCII; verificar además la presentación visible en una terminal.
- [x] Pasan `npm run typecheck`, `npm run build` y `npm test`. Registrar resultados y plataformas realmente verificadas.

## Verificación

Windows, Node 24.13.0. Pasaron npm run typecheck, npm run build y npm test (32 pruebas). Instalación del tarball de npm pack en un directorio temporal. El SHA-256 del recurso instalado coincidió con el original. Se inspeccionaron nexo y nexo --help desde la terminal del paquete instalado a 150 columnas, en RGB y en texto plano. Las pruebas compararon el ASCII completo, los colores por carácter, el reinicio de estilos y la omisión en CI y con flujos redirigidos.
