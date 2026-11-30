# NEX-10 - Tono y mensajes de Nexo

**Como** usuario de Nexo, **quiero** que los mensajes y comentarios sean claros, cercanos y coherentes **para** entender qué está pasando sin tener que interpretar tecnicismos innecesarios.

## Alcance

- Revisar los mensajes visibles de la CLI: ayuda, wizard, confirmaciones, resultados, avisos y errores. Revisar también los comentarios del código propio del harness.
- Mantener la forma de hablar de Alan: español rioplatense, voseo natural, directo y profesional. Usar expresiones habituales como «revisá», «elegí», «tené en cuenta» o «si necesitás», cuando aporten claridad. No usar muletillas, saludos forzados ni un tono excesivamente informal.
- En preguntas del wizard, hablarle directamente a quien usa Nexo. En errores, explicar qué pasó y qué puede hacer para resolverlo cuando exista un siguiente paso conocido.
- En comentarios del código, explicar por qué se tomó una decisión o qué particularidad se está contemplando. Evitar comentarios que simplemente describan la instrucción siguiente, narraciones largas o jerga innecesaria.
- Conservar términos técnicos, nombres de comandos, modos, asistentes, identificadores, rutas, formatos, datos estructurados y códigos de salida. No traducir nombres propios ni modificar mensajes de terceros.
- No cambiar comportamiento, reglas de negocio, integraciones, archivos de clientes ni el contenido funcional de las skills. Mantener los textos que forman parte de contratos de procesamiento automático.

## Decisión sobre las opciones del wizard

La pregunta es **¿Cómo querés trabajar en este proyecto?** Presentá estas opciones en el orden indicado.

| Identificador interno | Opción visible | Descripción |
|---|---|---|
| `seed` | Utilizar una plantilla de automatización | Elegí un framework del catálogo para comenzar a trabajar. |
| `adopt` | Integrar un framework existente | Incorporá Nexo respetando la estructura y las tecnologías de tu proyecto. |
| `libre` | Trabajar con QA funcional | Utilizá las capacidades de Nexo sin necesidad de contar con un framework de automatización. |

Usá las nuevas denominaciones en la CLI y en la documentación de usuario. Conservá los identificadores en la configuración y los contratos internos.

## Revisión inicial de los mensajes actuales

Ya existe voseo en parte de la CLI, por ejemplo «Revisá» y «Elegí». El problema principal es la combinación de ese tono con etiquetas y mensajes demasiado impersonales. Conviene ajustar los textos en contexto, sin reemplazos masivos ni agregar palabras cuando una etiqueta corta ya funciona.

| Actual | Propuesta |
|---|---|
| `Modo del proyecto` | `¿Cómo querés trabajar en este proyecto?` |
| `Asistentes` | `¿Con qué asistentes vas a trabajar?` |
| `Semilla` | `¿Qué semilla querés utilizar?` |
| `Framework declarado (opcional)` | `¿Qué framework utilizás? (opcional)` |
| `¿Aplicar estos cambios?` | `¿Querés aplicar estos cambios?` |
| `Proyecto inicializado.` | `Listo, Nexo ya está configurado en este proyecto.` |
| `Configuración global guardada.` | `Listo, guardamos la configuración de Nexo.` |
| `Fuente Seed ausente. Solo se requiere para Seed.` | `Solo necesitás configurar el catálogo si vas a utilizar una plantilla de automatización.` |
| `Proyecto sin inicializar. Ejecutá nexo init.` | `Todavía no inicializaste Nexo en este proyecto. Ejecutá nexo init para comenzar.` |
| `Respuesta JSON inválida.` | `No pudimos leer la respuesta JSON. Revisá el formato y volvé a intentarlo.` |
| `Recursos al día.` | `Los recursos están al día.` |

Los ejemplos son referencias de tono. Ajustarlos al contexto real del comando y conservar su significado y precisión.

## Criterios de aceptación

- [x] Se revisaron los mensajes y comentarios del código propio en `src/` y se ajustaron aquellos que no mantenían el tono acordado.
- [x] Los mensajes son breves, naturales, comprensibles y mantienen el voseo de forma consistente. No se incorporan explicaciones redundantes.
- [x] Los errores mantienen su significado, permiten identificar la causa y ofrecen una acción concreta cuando se conoce.
- [x] No se modificó la lógica ni los contratos de salida, incluyendo JSON, rutas, nombres de comandos y códigos de retorno.
- [x] Se verificaron los flujos interactivos y las pruebas existentes. Ajustar únicamente las expectativas textuales de las pruebas propias de Nexo cuando corresponda, sin reducir la cobertura.
- [x] Pasan `npm run typecheck`, `npm run build` y `npm test`.

## Verificación

Pasaron npm run typecheck, npm run build y npm test en Windows con Node 24.13.0 y en Linux con Node 24.22.3 (32 pruebas en 9 archivos por plataforma). Se recorrieron las tres opciones en una terminal Windows de 150 columnas y se inspeccionaron la pregunta, las etiquetas y la descripción de cada selección. Ctrl+C devolvió 130. La prueba de terminal completó los tres flujos, comprobó los identificadores escritos en .nexo/config.yaml y las denominaciones visibles en nexo doctor. Las pruebas de story y results conservaron los contratos estructurados.
