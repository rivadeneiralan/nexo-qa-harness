# Auditar pruebas de backend

1. Revisá la fixture `api_url`. Con `QA_API_URL` vacía, cada caso usa un directorio temporal y un servidor HTTP en loopback. La fixture cierra el servidor al terminar. Si la variable tiene un valor, confirmá a qué ambiente apunta antes de ejecutar. [Fixture de Pytest](tests/conftest.py)
2. Seguí la petición del caso hasta su aserción. El ejemplo hace un GET a `/productos.json` con timeout de cinco segundos, exige HTTP 200 y busca el producto de ID 1 con el nombre esperado. Para una historia nueva, contrastá los datos esperados con el contrato de esa API. [Caso de catálogo](tests/test_catalogo.py)
3. Ejecutá `python -m pytest tests/test_catalogo.py::test_catalogo_publicado` para reproducir el caso, o `python -m pytest` para correr la suite. Registrá el caso, el resultado y si usaste el catálogo sintético o un ambiente autorizado.
