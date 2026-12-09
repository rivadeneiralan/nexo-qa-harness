from src.http_client import HttpClient


class NotesApi:
    def __init__(self, http: HttpClient):
        self.http = http

    def create(self, payload: dict):
        return self.http.request("POST", "/notes", json=payload)

    def get(self, note_id: str):
        return self.http.request("GET", f"/notes/{note_id}")

    def delete(self, note_id: str) -> None:
        """Acepta ausencia para que el teardown sea idempotente."""
        response = self.http.request("DELETE", f"/notes/{note_id}")
        if response.status_code not in {204, 404}:
            raise RuntimeError(f"No se pudo limpiar la nota de prueba: HTTP {response.status_code}.")
