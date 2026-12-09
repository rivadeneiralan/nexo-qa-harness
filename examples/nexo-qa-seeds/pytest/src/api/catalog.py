from src.http_client import HttpClient


class CatalogApi:
    def __init__(self, http: HttpClient):
        self.http = http

    def list_products(self):
        """Consulta el catálogo de productos."""
        return self.http.request("GET", "/productos.json")
