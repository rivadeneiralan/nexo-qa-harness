# Contribuir a Nexo

Nexo está en beta. Podés colaborar reportando errores, proponiendo mejoras, ajustando la documentación o mejorando las plantillas de QA.

## Reportar un problema

Incluí la versión de Nexo (`nexo --version`), el asistente y entorno que utilizás, los pasos para reproducirlo y el resultado esperado y observado. Usá un ejemplo mínimo con datos sintéticos. No compartas credenciales, información de clientes ni evidencias privadas.

## Proponer un cambio

- Trabajá sobre `develop` y mantené el alcance del cambio acotado.
- Priorizá las herramientas existentes, las operaciones deterministas y las capacidades nativas de Codex o Claude Code.
- Actualizá la documentación si cambia el comportamiento público.
- Incluí pruebas que permitan verificar el cambio sin credenciales reales ni consumo de IA.

En el repositorio de desarrollo, ejecutá:

```sh
npm ci
npm run typecheck
npm run build
npm test
```

Si modificás una plantilla o el empaquetado, revisá también el contenido de `npm pack` y probá el paquete en una carpeta limpia.

Enviá tu pull request a `develop` con una descripción breve de qué cambió, por qué y cómo lo verificaste. Las publicaciones se preparan desde `main`.
