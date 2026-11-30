# Revisión y diseño

El primer criterio identifica un resultado medible. Para el segundo, ¿qué tiempo máximo acepta el responsable, en qué entorno y con cuántos productos?

| Caso | Criterio | Prioridad | Precondición y datos | Acción | Esperado |
|---|---|---|---|---|---|
| B-1 | Coincidencia parcial | Alta, flujo principal | Catálogo local con Mate, Termo, Bombilla | Buscar mat | Solo Mate |
| B-2 | Rapidez | Pendiente de aclaración | Volumen y entorno por acordar | Medir la búsqueda | Umbral pendiente |

B-1 está implementado en la semilla Playwright (`tests/catalogo.spec.ts`). Se ejecutó con el runner local. El extracto del JSON de esa ejecución se conserva en [playwright.json](playwright.json). Registró un intento aprobado de 6 ms. La duración del test incluye el trabajo del runner y no verifica el segundo criterio. B-2 sigue sin ejecutar.
