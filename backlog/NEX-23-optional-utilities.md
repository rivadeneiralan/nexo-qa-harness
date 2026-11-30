# NEX-23 - Utilidades complementarias de QA bajo demanda

**Como** QA, **quiero** disponer de herramientas complementarias cuando me faltan capacidades en mi proyecto **para** resolver tareas de prueba sin mantener instalaciones duplicadas ni depender de un framework impuesto por Nexo.

## Alcance

- Incorporar un catálogo acotado de utilidades opcionales con propósito, requisitos, plataformas y forma de invocación oficial. Se consulta únicamente cuando una capacidad requerida no está cubierta por las herramientas existentes; no se instala automáticamente un conjunto de utilidades en `init`.
- Priorizar primero el asistente y el framework existentes. Si hace falta complementar, presentar la herramienta, explicar qué aporta y permitir habilitarla conscientemente. `nexo doctor` indica disponibilidad y requisitos pendientes. Conservar configuraciones ya existentes y utilizar versiones verificadas/documentación oficial; no instalar servicios permanentes propios de Nexo ni cambiar permisos del host.
- Candidatos de primera etapa: PICT para matrices combinatorias (restricciones y valores confirmados), Faker.js para datos sintéticos reproducibles, Playwright CLI/MCP para testing web exploratorio cuando el proyecto y el asistente no cubran esa necesidad, Mobile MCP para dispositivos Android/iOS autorizados cuando no exista herramienta equivalente. Verificar requisitos reales (ADB/emuladores, macOS/Xcode para iOS según método) y compatibilidad antes de ofrecer una utilidad como disponible.
- Como opciones posteriores, evaluar Chrome DevTools para diagnóstico de frontend, scrcpy para control visual Android, Pa11y/axe-core para accesibilidad, Bruno para APIs, Mockoon para mocks y k6 para rendimiento en ambientes autorizados. No exigir su integración completa en esta historia ni introducir runners alternativos donde ya hay uno adecuado.
- El generador de combinaciones no inventa reglas funcionales ni resultados esperados; la skill de diseño mantiene la trazabilidad de criterios, valores y restricciones. Las utilidades se invocan mediante su CLI/MCP oficial o capacidades nativas, no mediante implementaciones propias equivalentes.
- Extender el catálogo de actividades existente cuando una utilidad habilite una actividad nueva. No duplicar el selector de modelos, las skills de ejecución o los procedimientos de instalación de frameworks. Cada aplicación de una utilidad se limita al objetivo funcional autorizado; no incluir pruebas ofensivas, exploración de vulnerabilidades ni automatización fuera de ese alcance.

## Criterios de aceptación

- [ ] Se puede consultar qué utilidades tienen sentido para el proyecto según NEX-20. Un framework Playwright existente no provoca otra instalación predeterminada de Playwright.
- [ ] Las utilidades seleccionadas pueden habilitarse o descartarse sin modificar herramientas ni configuración ajena; requisitos faltantes y restricciones del host se explican con precisión.
- [ ] PICT o su combinación compatible genera una matriz verificable a partir de parámetros autorizados, y los datos sintéticos se pueden reproducir; los resultados esperados siguen dependiendo de las reglas confirmadas.
- [ ] La exploración web/mobile se integra solo si hay necesidad y una herramienta autorizada disponible; un emulador web no se presenta como dispositivo nativo real. Las pruebas offline no requieren instalar SDKs, navegadores ni servidores externos.
- [ ] Las herramientas adicionales no rompen los tres modos existentes y la documentación explica cómo utilizar o descartar cada utilidad efectivamente integrada.

## Referencias

[PICT](https://github.com/microsoft/pict) · [Faker.js](https://github.com/faker-js/faker) · [Playwright CLI](https://github.com/microsoft/playwright-cli) · [Playwright MCP](https://github.com/microsoft/playwright-mcp) · [Mobile MCP](https://github.com/mobile-next/mobile-mcp).
