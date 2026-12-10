# Full Stack QA

Este proyecto automatiza un catálogo de ejemplo con TypeScript estricto y Playwright. Necesitás npm y Node.js 20 desde 20.19.0, Node.js 22 desde 22.12.0 o Node.js 24 en adelante. Elegí backend para las reglas del servicio, BFF para el contrato que consume una pantalla y front para el comportamiento visible. Podés trabajar en una sola capa. El inventario de contratos lee archivos y la suite de utilidades usa dobles locales.

Para la primera auditoría, seguí la [guía de pruebas Full Stack](testing.md).

El override de `minimatch` corrige la dependencia del parser de TypeScript y conserva el soporte de Node.js 22.12. Revisalo al actualizar `typescript-eslint`.

## Primer recorrido

Desde la raíz, en PowerShell o en una terminal Linux, ejecutá:

```sh
npm ci
npm run typecheck
npm run lint
npm run test:api
npx playwright install chromium
npm test
```

En Linux, si faltan bibliotecas del sistema, usá `npx playwright install --with-deps chromium` con permisos de instalación. Backend, BFF, contratos y utilidades funcionan sin navegador. Tras instalar las dependencias y el navegador, la suite puede correr offline. Cada caso funcional abre un servicio efímero en loopback y lo cierra al terminar. La UI filtra dos productos. El BFF transforma el resultado y las notas mutables viven en memoria durante un solo caso.

## Organización

| Ubicación                                           | Qué agregás ahí                                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/apis/<servicio>/` y `src/apis/bff/<servicio>/` | Request Objects con operaciones funcionales y DTO cuando ayude a entender la respuesta. Cada capa conserva su contrato.     |
| `src/config/`, `src/auth/`, `src/http/`             | Selección de ambiente, obtención de tokens bajo demanda y transporte con APIRequestContext.                                 |
| `src/openapi/`, `tests/contracts/`                  | Documento versionado, carga, matcher e inventario de operaciones. El matcher se exporta desde `tests/assertions/expect.ts`. |
| `src/db/sql/<servicio>/`, `src/db/`                 | SQL aprobado y parametrizado, pool y compensación transaccional.                                                            |
| `src/test-run/`, `src/aws/`, `src/reporting/`       | Identidad y limpieza por intento, adaptadores del SDK y evidencia.                                                          |
| `tests/fixture/`, `tests/utilities/`                | Ciclo de vida del cliente, servicio sintético y pruebas de infraestructura.                                                 |
| `tests/api/`, `tests/bff/`, `tests/front/`          | Casos por capa. Ubicá un Page Object junto a la pantalla cuando haya interacción repetida.                                  |

Usá imports ESM relativos con extensión `.js` incluso desde TypeScript (NodeNext). Las clases y tipos usan PascalCase, las funciones y variables camelCase y los archivos kebab-case. Para trabajar con Codex o Claude Code, usá este README como referencia de convenciones.

## De la operación al primer caso

En el ejemplo, `Catalog.search(query)` llama a `http.send('GET', '/products', 'catalog.search', { params: { q: query } })`. La fixture `catalog` construye el Request Object con el cliente de ese intento. El siguiente archivo completo se ejecuta con `npm run test:backend -- search.spec.ts`.

```ts
import { test, expect } from '../../fixture/test.js'
import { contracts } from '../../../src/openapi/document.js'
/**
 * Search the catalog by label.
 * Only matching products appear in the result.
 */
test('Search for a matching product', async ({ catalog }) => {
  const response = await test.step('[CATALOG][GET] Search products', () => catalog.search('mat'))
  expect(response.status()).toBe(200)
  const items: unknown = await response.json()
  expect(items).toMatchContract(await contracts.load(), {
    method: 'GET',
    path: '/products',
    status: 200,
  })
  if (!Array.isArray(items)) throw new Error('Se esperaba una colección')
  expect(items.find((p: { id: string }) => p.id === 'p-1')).toHaveProperty('label', 'Mate')
  expect(items.every((p: { label: string }) => p.label.toLowerCase().includes('mat'))).toBe(true)
})
```

Para un segundo servicio, creá su clase junto a `Catalog`, declarale en `src/http/client.ts` una operación de evidencia estática y sumá una fixture tipada a `tests/fixture/test.ts`. Para un producto autorizado usá su origen, ruta, contrato, status y datos confirmados. Los ejemplos sintéticos siempre usan `withSample`. Esta es la implementación mínima de una fixture privada para un servicio cuyo Request Object sea compatible con `Catalog`:

```ts
import { test as base } from './test.js'
import { Catalog } from '../../src/apis/catalog/catalog.js'
import { serviceUrl } from '../../src/config/environment.js'
import { withClient } from '../../src/http/client.js'

export const test = base.extend<{ productCatalog: Catalog }>({
  productCatalog: async ({ auth }, use) => {
    const token = await auth.valid('reader')
    await withClient(serviceUrl('catalog'), (http) => use(new Catalog(http)), token)
  },
})
```

Para un endpoint público, omití el argumento de token. Para una API con login propio inyectá un `TokenProvider` en `tokens(settings, login)`. Los métodos aceptan token válido por rol, ausencia, inválido sintético o expirado suministrado por el ambiente. Los specs importan `test` y `expect` desde su fachada.

- **BFF.** `tests/bff/catalog/summary.spec.ts` solicita el resumen en español. Busca el producto por `key` y valida su `title` y el idioma del envelope. Este BFF sintético carece de OpenAPI. Si el tuyo publica uno, cargá su documento. Indicá la ruta de frontend en el JSDoc sólo si comprobaste que esa pantalla consume el BFF.
- **Front.** `tests/front/search.spec.ts` completa el textbox accesible «Buscar», activa el botón y espera el contenido de la lista. Preferí roles, nombres accesibles y eventos observables.
- **Mutaciones.** `tests/api/notes/notes.spec.ts` separa crear y renombrar. Para el PATCH prepara su propia nota, comprueba la respuesta del setup y ejecuta la modificación en un step independiente. `Notes.create` registra la compensación por ID conocido antes del POST, incluso si se pierde la respuesta.
- **Persistencia.** En un proyecto con persistencia autorizada compará el ID y cada campo de la respuesta con `await notes.persisted()`. La fixture inyecta el pool al construir `new Notes(client, owner, cleanup, { db, cleanup: 'api' })`. El spec accede a la persistencia a través del mismo recurso. `tests/utilities/postgres.spec.ts` muestra el enlace con un pool doble. El catálogo sintético documenta sus valores de lectura. Los ejemplos locales no verifican PostgreSQL real.

## Ambiente y conexiones

Copiá `.env.example` a `.env` sólo para configurar un caso propio. Playwright carga el archivo al arrancar y respeta el entorno del proceso. Los scripts son iguales en Windows y Linux. Ejemplo de configuración ficticia:

```dotenv
QA_ENV=test
QA_TEST_CATALOG_URL=https://catalog.example.invalid
QA_TEST_OPENAPI_URL=https://contracts.example.invalid/catalog.yaml
```

`QA_ENV` vale `local` por defecto. `serviceUrl('catalog')` busca primero `QA_CATALOG_URL` y después `QA_<AMBIENTE>_CATALOG_URL`. Sólo consulta el servicio solicitado. `tokens().valid('reader')` usa `QA_<AMBIENTE>_READER_TOKEN` y `expired('reader')` usa `QA_<AMBIENTE>_READER_EXPIRED_TOKEN`. Inyectá los valores privados en el proceso o en el archivo ignorado. La configuración admite HTTPS verificado y HTTP en loopback. El cliente usa rutas absolutas al origen, evita redirecciones y conserva la respuesta nativa de Playwright.

| Módulo                                    | Capacidad y configuración                                                                                                                                                                                           | Ejemplo reproducible y límites                                                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config/environment`, `auth/tokens`       | Resolver un servicio y un rol bajo demanda con el entorno o un proveedor inyectado.                                                                                                                                 | `npm run test:utilities -- lifecycle`. Para el ejemplo offline alcanza el origen de la fixture.                                                                                                  |
| `http/client`                             | `withClient(baseURL, use, token?, record?)` libera el contexto. `send` admite GET/POST/PUT/PATCH/DELETE, params, headers, data y timeout.                                                                           | `npm run test:backend`. Encapsulá los detalles de transporte en el Request Object.                                                                                                               |
| `openapi/document`, `openapi/validate`    | `contracts.load()` usa el catálogo local. Para un archivo JSON/YAML usá una URL `file:` y para el documento remoto, `contracts.load(new URL(serviceUrl('openapi')))`.                                               | `npm run test:contracts` lee método, ruta y status declarados. La caché en memoria admite 16 documentos por worker, distingue ambientes y reintenta cargas fallidas. HTTP tiene un plazo de 5 s. |
| `test-run/ownership`, `cleanup-registry`  | `qaDataPrefix()` usa el ID de corrida; `testOwner()` agrega un UUID por intento. `add(fn)` apila compensaciones y `run(fn)` garantiza el drenado.                                                                   | `npm run test:utilities -- lifecycle`. Registrá el cierre de conexiones primero para que se ejecute al final. El registro intenta todas las acciones y conserva ambos errores.                   |
| `db/pg-client`, `postgres-cleaner`        | `PgClient.open()` crea un pool `pg` bajo demanda con TLS verificado. Requiere `QA_DB_HOST`, `QA_DB_NAME`, `QA_DB_USER`, `QA_DB_PASSWORD`. Puerto opcional `QA_DB_PORT` (5432), CA privada opcional `QA_DB_CA_FILE`. | `npm run test:utilities -- postgres`. SQL de muestra contra `qa_example.notes(id, owner, label)`. El equipo confirma el esquema y la fuente de verdad antes de adaptar las consultas.            |
| `aws/s3`                                  | `TestObject(client, bucket, scope, cleanup)` sube sin sobrescribir, obtiene, descarga a una ruta nueva y borra la clave del intento.                                                                                | `npm run test:utilities -- aws -g S3`. Usá un bucket de ensayo sin versionado para que el borrado quite el objeto.                                                                               |
| `aws/sqs`                                 | `TestQueue(client, queueUrl, scope, cleanup)` envía y recibe un mensaje propio a la vez con plazo; borra por receipt propio.                                                                                        | `npm run test:utilities -- aws -g SQS`. Requiere cola estándar exclusiva cuyo nombre sea el owner del intento; una cola compartida no sirve como fuente de pruebas.                              |
| `aws/batch`                               | `TestJobs(client, queue, definition, scope, cleanup)` inicia un job, consulta estado, lista una página (acepta nextToken), espera con plazo y termina jobs propios.                                                 | `npm run test:utilities -- aws -g Batch`. Usá una definición y cola de ensayo autorizadas.                                                                                                       |
| `reporting/evidence`, `reporting/summary` | Adjuntos acotados y resumen por caso e intento.                                                                                                                                                                     | `npm run test:utilities -- reporting`. La evidencia propia permite sólo operación conocida, método, status y duración.                                                                           |

### Contratos

El matcher admite OpenAPI **3.1.0** con esquemas JSON inline, componentes y referencias locales a esquemas. Usa Ajv 2020 y ajv-formats. La suite comprueba objetos, arrays, required, tipos, enum, oneOf, el tipo null y el formato date. Para JSON nullable usá una unión con null. Requiere coincidencia exacta de método, ruta, status numérico y media type declarado (por defecto application/json). Para otro media type JSON publicado, pasá `mediaType`. También podés usar `{ component: 'Product' }` o `{ schema: ... }`. Versiones distintas, dialectos personalizados, referencias externas y referencias a operaciones o respuestas quedan fuera de este recorrido. Los errores señalan rutas en el esquema. Una carga o compilación fallida interrumpe el caso.

### Datos y limpieza

Usá constantes para catálogos de lectura documentados. Para datos existentes, descubrí explícitamente un registro elegible. Para mutaciones generá datos propios y registrá la compensación al adquirirlos. Compará conjuntos persistidos por ID y verificá filtros, orden y paginación cuando formen parte del contrato. Si falta acceso a la fuente, registrá qué regla quedó pendiente.

Preferí la API de limpieza. Para un proyecto que autorice compensación por base, registrá primero `cleanup.add(() => db.close())`, y construí `new Notes(client, owner, cleanup, { db, cleanup: 'database' })` en la fixture. Cada creación registra una sola compensación por fila. La operación exige que `QA_DB_WRITE_ENV` coincida con `QA_ENV` (local, test o sandbox), comprueba ID y owner, usa parámetros y hace rollback si la cantidad difiere de una fila. Asigná al rol sólo SELECT o DELETE sobre las filas de prueba requeridas. El wrapper admite SQL versionado bajo `src/db/sql/`. Evitá SQL en specs, borrados globales y limpiezas de caché sin una necesidad confirmada.

### AWS opcional

El lockfile instala los módulos oficiales v3 de S3, SQS, Batch y STS junto a las dependencias de desarrollo. Las pruebas locales usan dobles. En una cuenta de ensayo confirmá recurso, región, permisos y costo con el responsable. El SDK resuelve credenciales con su cadena estándar. Configurá `AWS_REGION` y, para SSO, el perfil `AWS_PROFILE` del equipo; iniciá vos la sesión mediante `aws sso login --profile <perfil>`. CI puede delegar credenciales mediante OIDC. Para verificar identidad manualmente, ejecutá `npm run aws:identity` con el entorno del proceso configurado. Realiza GetCallerIdentity y sólo informa si pudo verificarla.

Para escribir, establecé `QA_AWS_WRITE_ENV` con el mismo valor que `QA_ENV` (local, test o sandbox). Usá credenciales y destinos exclusivos de ensayo. En una fixture, creá el cliente del SDK que corresponda, registrá `cleanup.add(async () => client.destroy())` antes de registrar recursos, instanciá el adaptador y envolvé su uso en `cleanup.run(...)`. Los dobles de `tests/utilities/aws.spec.ts` muestran cada constructor y operación. Para SQS, el aprovisionamiento de la cola por intento lo resuelve el entorno de ensayo; el adaptador comprueba nombre, ID enviado y atributo de ownership. Un mensaje inesperado se devuelve con visibilidad inmediata y se interrumpe el caso.

| Servicio | Acciones IAM según las operaciones habilitadas                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| S3       | s3:PutObject, s3:GetObject, s3:DeleteObject sobre el prefijo QA del bucket de ensayo.                                                       |
| SQS      | sqs:SendMessage, sqs:ReceiveMessage, sqs:DeleteMessage, sqs:ChangeMessageVisibility en la cola dedicada.                                    |
| Batch    | batch:SubmitJob, batch:DescribeJobs, batch:ListJobs, batch:TerminateJob según el caso, restringidos a los recursos y condiciones admitidos. |

Las peticiones S3/SQS, el almacenamiento y el cómputo Batch pueden generar cargos. Una prueba con el doble comprueba los comandos enviados y las guardas locales; la conectividad, los permisos y la ejecución real requieren un sandbox autorizado.

## Comandos, reportes y diagnóstico

| Comando                                                          | Resultado                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `npm ci`, `npm run typecheck`, `npm run lint`                    | Instalación bloqueada, tipos estrictos y ESLint.                         |
| `npm run format`, `npm run format:check`                         | Aplicar o verificar Prettier.                                            |
| `npm run test:list`                                              | Descubrir los casos sin ejecutarlos.                                     |
| `npm run test:backend`, `npm run test:bff`, `npm run test:front` | Ejecutar una capa. Los alias `test:api` y `test:web` siguen disponibles. |
| `npm run test:contracts`, `npm run test:utilities`               | Inventario local o pruebas de infraestructura.                           |
| `npm test -- --project=backend -g "Create a note"`               | Focalizar un caso. `npm test` corre todos los proyectos.                 |
| `npm run report`                                                 | Abrir manualmente el HTML de la última ejecución.                        |

El workflow instala Chromium y ejecuta los mismos controles en Linux. Genera `playwright-report/`, `test-results/junit.xml` para CI y `test-results/qa-summary.json`. El JSON identifica el caso con un hash, agrupa intentos y contabiliza una vez cada resultado final, incluido flaky. Los retries están desactivados por defecto. Una clasificación OPENAPI puede provenir de un step fallido del matcher y TEARDOWN de la fixture. Si confirmaste otra causa, usá una anotación `qa-cause` con TEST, SERVICIO, CONFIGURACION, OPENAPI o TEARDOWN. Sin señal suficiente figura INDETERMINADO.

Ante un rojo, abrí el step fallido, contrastá status, contrato y regla con su fuente y revisá el teardown aunque haya fallado antes una aserción. Reejecutá ese caso por nombre. Un HTTP 500 orienta la investigación y requiere evidencia adicional para atribuir causa. Corregí la causa confirmada; conservá la expectativa acordada. Diferenciá FAIL observado de bloqueo o caso sin ejecutar.

El adjunto HTTP tiene un máximo de 20 operaciones por intento. Las trazas, screenshots y video están desactivados. Los reportes nativos, errores, títulos, rutas y salidas del proceso pueden incluir datos privados. En un ambiente autorizado, revisá el contenido y la retención antes de habilitar capturas o subir artefactos. El workflow distribuido ejecuta únicamente los ejemplos sintéticos. Guardá estados de autenticación en `.auth/` y resultados en sus directorios ignorados.

## Agregar o actualizar cobertura

1. Inspeccioná el Request Object, el spec y el contrato vigentes. De un curl extraé método, ruta y parámetros de interés. Descartá secretos y confirmá el destino antes de reproducir una llamada.
2. Confirmá recurso, status, escenario, datos, necesidad de DB y permisos. Compará código, contrato y regla. Para actualizar cobertura, clasificá cada caso como **ELIMINAR**, **ACTUALIZAR**, **AÑADIR** o **SIN CAMBIOS** y confirmá cambios de alcance. El inventario de operaciones sirve para priorizar.
3. Escribí un caso independiente por acción y regla principal. Separá métodos y escenarios positivos/negativos. Usá títulos y steps en inglés sencillo, JSDoc de dos líneas inmediatamente antes del test y step visible `[SERVICE][METHOD] Action`. Los helpers preparan, consultan o limpian; mantené la acción y sus assertions a la vista. Extraé builders, DTO y Page Objects cuando haya complejidad concreta.
4. Comprobá status exacto, contrato aplicable y campos funcionales por propiedad. Para el BFF priorizá transformación, contexto y headers expuestos a la pantalla. En frontend esperá estado visible y usá controles accesibles.
5. Antes de entregar revisá independencia en paralelo y retry, compensaciones y datos privados. Ejecutá formato, tipos, lint, caso focalizado y capas afectadas. Consultá referencias Git autorizadas con lectura o fetch. Conservá el árbol y las ediciones locales. En el PR/MR explicá objetivo, cambios, comandos ejecutados y limitaciones observadas. La publicación requiere autorización.

## Si algo impide ejecutar

- **Navegador ausente.** Instalá Chromium para la versión del lockfile. Si el equipo usa un canal instalado compatible, configurá `QA_BROWSER_CHANNEL`. Las otras capas quedan disponibles por separado.
- **Falta una variable o un token.** Revisá el servicio, el rol y `QA_ENV` de la fixture adaptada. Los ejemplos de loopback funcionan con el archivo de configuración vacío.
- **Contrato ausente o incompatible.** Confirmá archivo, URL permitida, versión, método, ruta, status y media type. Revisá el certificado de confianza y la conectividad. Conservá el error de contrato hasta confirmar el cambio con el equipo.
- **DB sin acceso o rollback.** Confirmá TLS, esquema y ownership. Un conteo inesperado requiere investigar el dato. Registrá la persistencia como pendiente si sólo comprobaste la respuesta HTTP.
- **AWS sin permisos o plazo agotado.** Verificá perfil, región, recurso de ensayo y estado terminal. Usá los dobles mientras se resuelve el acceso. Registrá por separado lo probado localmente y la integración pendiente.
