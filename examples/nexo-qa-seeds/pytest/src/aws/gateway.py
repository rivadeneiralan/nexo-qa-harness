from dataclasses import dataclass


@dataclass(frozen=True)
class GatewayResource:
    resource_id: str
    path: str
    method: str


def find_resource(client, *, api_id: str, path: str, method: str,
                  max_pages: int = 20) -> GatewayResource:
    """Resuelve un recurso exacto de una REST API ya identificada por el equipo."""
    if not api_id or not path.startswith("/") or not method or max_pages < 1:
        raise ValueError("Indicá el ID de la REST API, path y método esperados.")

    method = method.upper()
    pages = client.get_paginator("get_resources").paginate(
        restApiId=api_id, embed=["methods"]
    )
    for number, page in enumerate(pages, 1):
        for resource in page.get("items", []):
            if resource.get("path") == path:
                if method not in resource.get("resourceMethods", {}):
                    raise LookupError("El recurso existe, pero no tiene el método esperado.")
                return GatewayResource(resource["id"], path, method)
        if number >= max_pages and page.get("position"):
            raise LookupError("No se completó la búsqueda dentro del límite de páginas.")
    raise LookupError("No se encontró el recurso esperado en la REST API configurada.")
