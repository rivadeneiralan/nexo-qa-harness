export const utilities = {
  pict: { capability: 'matrix', purpose: 'Matrices combinatorias con restricciones confirmadas', platforms: 'Windows, Linux y macOS',
    requires: 'Ejecutable pict en PATH', invocation: 'pict modelo.txt', source: 'https://github.com/microsoft/pict' },
  faker: { capability: 'data', purpose: 'Datos sintéticos reproducibles con semilla', platforms: 'Node.js compatible con la versión de Faker instalada',
    requires: '@faker-js/faker disponible en el proyecto', invocation: 'faker.seed(semilla)', source: 'https://fakerjs.dev/guide/usage' },
  'playwright-cli': { capability: 'web', purpose: 'Exploración web en un navegador autorizado', platforms: 'Windows, Linux y macOS compatibles con el navegador',
    requires: 'CLI y navegador compatibles, o conexión MCP autorizada en la sesión', invocation: 'playwright-cli open URL --headed',
    source: 'https://github.com/microsoft/playwright-cli' },
  'mobile-mcp': { capability: 'mobile', purpose: 'Validación nativa en un dispositivo autorizado', platforms: 'Android con ADB; simulador iOS en macOS con Xcode',
    requires: 'MCP autorizado y dispositivo visible para mobile_list_available_devices',
    invocation: 'mobile_list_available_devices', source: 'https://github.com/mobile-next/mobile-mcp' }
} as const
export type Utility = keyof typeof utilities
// Limita la selección al catálogo de utilidades de Nexo.
export function utilityId(id: string): id is Utility { return Object.hasOwn(utilities, id) }
