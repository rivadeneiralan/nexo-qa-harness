# Auditar pruebas móviles

- **Configuración.** Ejecutá `npm test` para comprobar el driver de Android e iOS y el puerto predeterminado. Estos casos construyen las opciones de sesión en memoria. [Casos de configuración](tests/config.test.ts)
- **Recorrido en dispositivo.** Confirmá plataforma, dispositivo o simulador, aplicación instalada o paquete disponible y servidor Appium. Revisá cómo se resuelven las capacidades en [session.ts](session.ts) y prepará la plataforma según el [README](README.md).
- **Interacción visible.** Ejecutá `npm run test:device`. El caso abre Forms mediante su identificador de accesibilidad, escribe texto, espera a que aparezca en el resultado y cierra la sesión en `finally`. [Caso del formulario](tests/formulario.test.ts)

Registrá por separado el resultado de configuración y el del recorrido, indicando la plataforma y la aplicación probadas. Si falta el dispositivo o el servidor, dejá el recorrido como pendiente de ejecución.
