import requests


def test_catalogo_publicado(api_url):
    response = requests.get(f"{api_url}/productos.json", timeout=5)
    assert response.status_code == 200
    assert {"id": 1, "nombre": "Mate"} in response.json()
