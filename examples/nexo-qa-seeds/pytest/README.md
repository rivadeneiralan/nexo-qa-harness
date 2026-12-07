# Backend QA

Usá Python 3.10 o superior. Creá un entorno con `python -m venv .venv`, activalo e instalá las dependencias con `python -m pip install -r requirements.txt`. Ejecutá `python -m pytest`.

La prueba consulta por HTTP un catálogo de ejemplo en un puerto local libre. Para verificar el mismo contrato en otro ambiente, definí `QA_API_URL`. El endpoint `/productos.json` tiene que devolver una lista que incluya el producto de la prueba.

Para la primera auditoría, seguí la [guía de pruebas de backend](testing.md).

[Pytest](https://docs.pytest.org/en/stable/getting-started.html) · [Requests](https://requests.readthedocs.io/en/latest/)
