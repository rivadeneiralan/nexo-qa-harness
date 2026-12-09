import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def create_server() -> ThreadingHTTPServer:
    """Simula un catálogo y notas mutables sin depender de un ambiente externo."""
    notes = {}

    class Handler(BaseHTTPRequestHandler):
        def send_json(self, status: int, body) -> None:
            content = json.dumps(body).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        def do_GET(self):
            if self.path == "/productos.json":
                self.send_json(200, [{"id": 1, "nombre": "Mate"}])
                return
            note = notes.get(self.path.removeprefix("/notes/"))
            if self.path.startswith("/notes/") and note:
                self.send_json(200, note)
            else:
                self.send_json(404, {"code": "NOT_FOUND"})

        def do_POST(self):
            if self.path != "/notes":
                self.send_json(404, {"code": "NOT_FOUND"})
                return
            payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if not payload.get("id") or not payload.get("title"):
                self.send_json(400, {"code": "REQUIRED_FIELDS"})
                return
            if payload["id"] in notes:
                self.send_json(409, {"code": "ALREADY_EXISTS"})
                return
            note = {"id": payload["id"], "title": payload["title"], "status": "CREATED"}
            notes[note["id"]] = note
            self.send_json(201, note)

        def do_DELETE(self):
            note = notes.pop(self.path.removeprefix("/notes/"), None) if self.path.startswith("/notes/") else None
            self.send_response(204 if note else 404)
            self.end_headers()

        def log_message(self, *args):
            # Los ejemplos no necesitan volcar tráfico HTTP en consola.
            pass

    return ThreadingHTTPServer(("127.0.0.1", 0), Handler)
