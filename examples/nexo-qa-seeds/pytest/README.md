# Backend QA — Python y Pytest

Una base para automatizar APIs, BFFs, microservicios y validar su persistencia desde un solo repositorio. No requiere una librería common ni una estructura distinta por capa. Organizá los casos por dominio o funcionalidad cuando el proyecto crezca.

## Comenzar

Necesitás Python 3.10 o superior.

```bash
python -m venv .venv
```

Activá el entorno:

- Windows (PowerShell): `.\.venv\Scripts\Activate.ps1`
- Linux/macOS: `source .venv/bin/activate`

```bash
python -m pip install -r requirements.txt
python -m pytest
```

Sin configurar nada, los ejemplos usan un servidor de prueba en loopback y sustitutos del SDK de AWS. No se conecta a servicios externos ni necesita credenciales. El pipeline de ejemplo también ejecuta los casos locales.

## Estructura

| Ruta | Responsabilidad |
|---|---|
| `src/config.py` | Configuración local y por ambiente. |
| `src/http_client.py` | Sesión HTTP, autenticación bearer opcional, TLS y timeout. |
| `src/api/` | Objetos por API o recurso: paths, métodos, payloads y parámetros. |
| `src/data.py` | IDs, emails sintéticos y generación de payloads. |
| `src/cleanup.py` | Registro y ejecución de compensaciones por prueba. |
| `src/polling.py` | Espera acotada de procesos asíncronos. |
| `src/aws/` | Sesión autenticada, DynamoDB, S3 y recursos de API Gateway. |
| `tests/conftest.py` | Fixtures de clientes, configuración, datos y teardown. |
| `tests/api/` | Casos funcionales por recurso o dominio. |
| `tests/support/` | Servicio sintético para los ejemplos locales. |
| `tests/utilities/` | Pruebas de las propias utilidades. |

## Configuración

Copiá `.env.example` a `.env` solo si necesitás configurar un ambiente. El archivo local queda fuera de Git. Las variables existentes de CI o de la terminal tienen prioridad sobre el archivo. Las variables vacías del archivo no modifican la configuración del SDK.

| Variable | Para qué se utiliza |
|---|---|
| `QA_API_URL` | URL base del catálogo. Vacía, se utiliza el ejemplo local. |
| `QA_API_TOKEN` | Token bearer opcional para esa API, únicamente con HTTPS. |
| `AWS_PROFILE` | Perfil AWS local, por ejemplo uno configurado por tu equipo para SSO. |
| `AWS_REGION` / `AWS_DEFAULT_REGION` | Región explícita donde están los recursos. |
| `QA_AWS_ACCOUNT_ID` | Cuenta que esperás utilizar; se verifica antes de operar. |
| `QA_ENV` | Ambiente autorizado: dev, qa, test, sandbox o staging para escrituras. |
| `QA_AWS_ALLOW_WRITE` | Habilitación explícita de escritura y limpieza. Por defecto: false. |
| `QA_AWS_DYNAMO_TABLE`, `QA_AWS_S3_BUCKET`, `QA_AWS_REST_API_ID` | Recursos concretos que tu fixture utilizará, si corresponden. |

No guardes access keys, passwords ni tokens en el código, los ejemplos, los docstrings o los reportes. El cliente no registra automáticamente requests o responses, no sigue redirecciones y mantiene la verificación TLS de Requests. Si necesitás otra autenticación, incorporala en el objeto de API usando el mecanismo autorizado por tu aplicación.

## Cómo crear un test

1. Identificá el contrato del endpoint y la fuente del dato esperado.
2. Agregá o reutilizá un objeto en `src/api/`. Ese objeto se encarga de cómo llamar a la API, no de decidir si la prueba pasó.
3. Prepará los datos con fixtures y generadores. Para datos nuevos, utilizá un ID de `test_data` que no coincida con otras ejecuciones.
4. Registrá la limpieza en cuanto conozcas el recurso propio creado. Si el ID se conoce antes del POST, podés registrar una compensación idempotente antes de la llamada.
5. Escribí el caso con un docstring breve en español que indique qué comportamiento valida y, cuando sea necesario, su condición o resultado esperado.
6. Validá el código HTTP antes del body, los campos relevantes por separado y la persistencia o consecuencia funcional cuando corresponda. No inventes datos esperados ni uses sleeps fijos.

Ejemplo de `tests/api/test_notes.py`:

```python
def test_create_note(notes_api, test_data, notes_cleanup):
    """Valida que una nota nueva quede disponible con el estado y los datos esperados."""
    payload = note_payload(test_data)
    notes_cleanup.add("nota", lambda: notes_api.delete(payload["id"]))

    response = notes_api.create(payload)
    assert response.status_code == 201
    body = response.json()
    assert body["id"] == payload["id"]
    assert body["title"] == payload["title"]
    assert body["status"] == "CREATED"

    persisted = notes_api.get(payload["id"])
    assert persisted.status_code == 200
    assert persisted.json()["id"] == payload["id"]
```

El ejemplo completo incluye pruebas negativas parametrizadas y validación de lectura posterior. El servicio local es sintético: no demuestra persistencia en una base real. Para una API real, contrastá con su fuente de verdad autorizada (por ejemplo, DynamoDB si esa es la persistencia de la aplicación). Las pruebas mutables de ejemplo siempre se ejecutan localmente, incluso si configuraste `QA_API_URL`.

Evitá docstrings que repitan el nombre técnico del método, comenten cada assert o describan una regla de negocio no confirmada. Usá marks para seleccionar conjuntos de casos y `pytest.mark.parametrize` para variantes del mismo comportamiento.

## Datos de prueba y limpieza

- **Datos estáticos:** solo catálogos o valores de contrato conocidos y estables.
- **Datos existentes:** identificados por clave y seleccionados explícitamente, sin modificar datos de otras pruebas.
- **Datos nuevos:** `TestData.key()` genera identificadores `QA-AUTO-...` únicos por prueba y recurso; `email()` usa un dominio reservado. Agregá builders específicos cuando un payload se repita, sin crear una fábrica genérica.
- **Teardown:** `CleanupRegistry` ejecuta acciones en orden inverso y sigue intentando las restantes ante una falla. En una fixture con `yield`, Pytest informa los errores de la prueba y del teardown por separado. Las conexiones se cierran después de la limpieza.
- **Procesos asíncronos:** `wait_until(read, ready, timeout=30, interval=1)` permite esperar un estado usando lecturas, propagando errores de acceso. Cada lectura necesita también su propio timeout.

Priorizá limpiar mediante la API de la aplicación cuando sea viable. Si necesitás escritura directa en una tabla o bucket, trabajá únicamente con recursos de prueba identificados y con permisos acotados. No borres registros preexistentes, no escanees para borrar en masa y no hagas limpieza global antes de una ejecución.

## AWS (opcional)

```bash
python -m pip install -r requirements-aws.txt
```

### Autenticación

El SDK Boto3 utiliza su cadena estándar de credenciales. No hace falta generar ni guardar access keys para la semilla.

- **Local:** usá un perfil autorizado que ya tengas configurado en AWS CLI. Si utiliza IAM Identity Center, iniciá sesión con `aws sso login --profile <perfil>` y configurá `AWS_PROFILE` con ese perfil. Los perfiles con roles delegados también se resuelven mediante la configuración oficial del SDK.
- **CI/CD:** utilizá las credenciales temporales del rol acordado con tu equipo, por ejemplo mediante OIDC en GitHub Actions. No fijes un perfil local ni subas secretos al repo.
- Configurá la región y `QA_AWS_ACCOUNT_ID`. La fixture `aws_session` crea la sesión recién cuando una prueba la solicita y verifica la cuenta con STS. No imprime la identidad ni las credenciales.

Los clientes se abren con `with aws_session.client("s3") as client:` (o `resource("dynamodb")`) para cerrarlos al terminar. No se efectúa ningún login ni llamada AWS al importar módulos.

### DynamoDB

`DynamoTable` permite leer por clave exacta, consultar por partition key o índice con paginación y crear datos propios en tablas de prueba. Habilitá escrituras solo en un ambiente autorizado. El item debe tener las claves completas de la tabla; la partition key debe ser un ID generado por el caso. El campo `qa_owner` permite comprobar propiedad durante el borrado condicionado. Si la tabla real no admite esa convención, no uses la escritura genérica: adaptá un helper de dominio con una garantía equivalente de propiedad y acordá la limpieza con el equipo.

Ejemplo de lectura en un caso de persistencia:

```python
with aws_session.resource("dynamodb") as dynamodb:
    table = DynamoTable(dynamodb.Table(os.environ["QA_AWS_DYNAMO_TABLE"]), aws_session.settings)
    saved = table.get({"id": expected_id})
    assert saved is not None
    assert saved["status"] == expected_status
```

Para un índice conocido, utilizá `table.query_by_key("field", expected, index="index-name")`. Si el flujo escribe de manera asíncrona, combiná la lectura con `wait_until`. No se realizan scans de tablas ni consultas globales. Para números decimales usá `Decimal`, según los tipos que admite DynamoDB.

Para crear un dato mediante la tabla, usá `table.create_owned(item, key, "id", test_data, cleanup)`, donde `key` contiene la partition key y, si existe, la sort key. La creación no sobrescribe registros. La limpieza condicionada se registra antes de escribir, para intentar recuperar una respuesta perdida sin borrar datos ajenos.

### S3

`S3Objects` recibe un cliente y un bucket de prueba explícito perteneciente a la cuenta configurada. Permite leer un objeto conocido, subir bytes o el contenido de un archivo y limpiar exclusivamente el objeto de prueba. La clave es única; la utilidad verifica metadata de propiedad y elimina la versión exacta (si hay versionado) o usa un borrado condicionado por ETag. No enumera ni elimina objetos por prefijo. Usá un bucket dedicado y permisos acotados; si hay un timeout y no se puede confirmar la propiedad, la limpieza informa el fallo en vez de borrar a ciegas.

Ejemplo de una fixture para pruebas de archivos (agregala cuando tengas un bucket autorizado):

```python
import os
import pytest
from src.aws.s3 import S3Objects
from src.cleanup import CleanupRegistry


@pytest.fixture
def s3_objects(aws_session):
    with aws_session.client("s3") as client:
        yield S3Objects(client, os.environ["QA_AWS_S3_BUCKET"], aws_session.settings)


@pytest.fixture
def s3_test_data(s3_objects, test_data, request):
    registry = CleanupRegistry()
    request.addfinalizer(registry.close)
    key = s3_objects.put_owned(b"hello", test_data, registry, filename="sample.txt")
    return s3_objects, key


@pytest.mark.integration
def test_uploaded_file(s3_test_data):
    """Valida que el archivo de prueba se pueda recuperar sin cambios."""
    objects, key = s3_test_data
    assert objects.read(key) == b"hello"
```

Para archivos, podés utilizar `Path("sample.csv").read_bytes()` y `Path("download.csv").write_bytes(objects.read(key))`. No uses archivos reales de clientes como datos de ejemplo.

### API Gateway REST

Si el equipo conoce el ID de la REST API (desde la configuración del despliegue, IaC o consola autorizada), podés resolver el resource ID de un path y método concretos. Se consulta solo esa API, paginando su metadata:

```python
from src.aws.gateway import find_resource

with aws_session.client("apigateway") as gateway:
    resource = find_resource(
        gateway,
        api_id=os.environ["QA_AWS_REST_API_ID"],
        path="/notes/{id}",
        method="GET",
    )
    assert resource.method == "GET"
```

Usá el path definido en el contrato, incluyendo parámetros entre llaves. La utilidad no invoca métodos ni authorizers del plano de administración y no prueba el despliegue. Para validar el comportamiento real, utilizá el cliente HTTP apuntado a la URL y stage autorizados con la autenticación de la aplicación.

### Permisos y límites

Solicitá al equipo únicamente los permisos necesarios sobre el recurso previsto:

| Utilidad | Permisos según operaciones utilizadas |
|---|---|
| Identidad | Consulta STS GetCallerIdentity. |
| DynamoDB | GetItem, Query para la tabla/índice esperado; PutItem y DeleteItem solo si requiere datos de prueba. |
| S3 | GetObject (incluye HeadObject); PutObject y DeleteObject si se escribe. En buckets versionados: GetObjectVersion y DeleteObjectVersion cuando correspondan. |
| API Gateway | GET de metadata del recurso en la REST API configurada. |

Las pruebas de estas utilidades utilizan dobles del SDK. No validan permisos IAM, conectividad, políticas de bucket o costos de una cuenta real. Para probar contra AWS, obtené primero autorización del ambiente y recursos y seleccioná los casos marcados como integración. Si necesitás Lambda, Step Functions, SQS o Batch, agregá un módulo puntual usando la misma sesión y los contratos del recurso; no instales ni copies una librería common completa para ese fin.

## Ejecutar y reportar

```bash
python -m pytest
python -m pytest tests/api/test_notes.py
python -m pytest -m smoke
python -m pytest -m "not integration"
python -m pytest -m integration
python -m pytest --junitxml=reports/junit.xml
```

La selección de integraciones solo tiene sentido si agregaste casos propios con ese mark y configuraste sus accesos. Para ejecución en paralelo y reporte HTML, instalá los plugins solo si el proyecto los necesita:

```bash
python -m pip install pytest-xdist pytest-html
python -m pytest -n 4 -m "not integration" --html=reports/report.html --self-contained-html
```

Antes de paralelizar, verificá que los casos tengan datos independientes y que no compartan usuarios o recursos mutables fijos; ejecutá por separado los escenarios que realmente requieran exclusividad. No adjuntes respuestas sin revisar si contienen datos sensibles.

Para utilizar esta base en una primera auditoría, seguí la [guía de pruebas de backend](testing.md).

Referencias: [Pytest](https://docs.pytest.org/), [Requests](https://requests.readthedocs.io/), [credenciales Boto3](https://docs.aws.amazon.com/boto3/latest/guide/credentials.html), [Boto3](https://docs.aws.amazon.com/boto3/latest/reference/services/).
