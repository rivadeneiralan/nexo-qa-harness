# Full Stack QA

Con Node.js 20.19.5 o una versión LTS posterior y npm, ejecutá `npm ci`. Para probar API o BFF usá `npm run test:api` o `npm run test:bff`. Cada capa levanta su propio catálogo de ejemplo en un puerto local. Podés definir `QA_API_URL`, `QA_BFF_URL` o `QA_WEB_URL` para validar el mismo contrato en otro ambiente.

Para frontend instalá Chromium con `npx playwright install chromium` y ejecutá `npm run test:web`. Si ya usás Chrome o Edge, podés definir `QA_BROWSER_CHANNEL` como `chrome` o `msedge`. Con el navegador preparado, `npm test` ejecuta las tres capas. [Proyectos de Playwright](https://playwright.dev/docs/test-projects)
