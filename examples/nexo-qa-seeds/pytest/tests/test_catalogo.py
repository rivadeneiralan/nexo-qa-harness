import pytest


@pytest.mark.smoke
def test_catalogo_publicado(catalog_api):
    """Valida que el catálogo publicado incluya el producto esperado."""
    response = catalog_api.list_products()

    assert response.status_code == 200
    products = response.json()
    assert isinstance(products, list)
    product = next((product for product in products if product["id"] == 1), None)
    assert product is not None, "El producto esperado no está en el catálogo."
    assert product["nombre"] == "Mate"
