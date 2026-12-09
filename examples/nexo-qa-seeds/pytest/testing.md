# Auditar pruebas de backend

1. Revisá primero el README, la configuración en `src/config.py` y las fixtures en `tests/conftest.py`. Si `QA_API_URL` está vacía, el catálogo se valida contra un servicio sintético en loopback. Las notas de ejemplo siempre son locales.
2. Identificá el objeto de API en `src/api/` y el caso que lo utiliza. Los tests verifican status HTTP, campos concretos del body y el comportamiento esperado. No tomes los datos del ejemplo como requisitos de una aplicación real.
3. Para una nueva automatización, prepará una fixture de datos y registrá el teardown de registros creados por la prueba. Documentá brevemente en el docstring qué comportamiento estás validando. Cuando haya persistencia o procesamiento asíncrono, contrastá con una fuente autorizada y usá polling con un plazo acotado.
4. Para AWS, revisá las utilidades en `src/aws/` antes de crear otras. Confirmá cuenta, región, recurso y permisos; no asumas que el acceso existente autoriza escrituras. No consultes credenciales ni vuelques tokens en la auditoría.
5. Ejecutá `python -m pytest tests/test_catalogo.py::test_catalogo_publicado` para reproducir el primer caso. Usá `python -m pytest -m "not integration"` para la suite local.
6. Registrá el caso, el resultado observado y el ambiente. Distinguí pruebas contra el ejemplo local, verificaciones con dobles y pruebas reales; no informes como validada una integración que no se ejecutó.
