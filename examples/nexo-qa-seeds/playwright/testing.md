# Auditar pruebas Full Stack

Elegí la capa que expone la regla de la historia. Los proyectos y sus directorios están en [playwright.config.ts](playwright.config.ts).

| Capa      | Qué comprobar                                                                                                              | Ejemplo y comando                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Backend   | Seguí la fixture hasta el Request Object. Verificá el status exacto, el contrato publicado y la regla funcional por campo. | [Búsqueda de catálogo](tests/api/catalog/search.spec.ts) · `npm run test:backend` |
| BFF       | Contrastá el idioma, el envelope y los campos transformados con lo que consume la pantalla.                                | [Resumen del catálogo](tests/bff/catalog/summary.spec.ts) · `npm run test:bff`    |
| Frontend  | Ejecutá la acción con un selector accesible y esperá el cambio visible.                                                    | [Búsqueda en pantalla](tests/front/search.spec.ts) · `npm run test:front`         |
| Contratos | Revisá qué método, ruta y status declara el documento OpenAPI.                                                             | [Inventario local](tests/contracts/inventory.spec.ts) · `npm run test:contracts`  |

En una mutación, verificá que cada intento prepare sus datos y registre la limpieza al crearlos. Los [casos de notas](tests/api/notes/notes.spec.ts) muestran cómo aislar creación y modificación.

Registrá la capa, el caso ejecutado y las fuentes contrastadas. Los ejemplos se sirven en loopback. Si la historia requiere PostgreSQL o AWS, confirmá el ambiente autorizado y dejá constancia de qué conexión probaste. Consultá los [comandos y reportes](README.md#comandos-reportes-y-diagnóstico) para interpretar el resultado.
