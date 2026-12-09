from urllib.parse import urlsplit

import requests


class HttpClient:
    """Reutiliza una sesión HTTP sin registrar cabeceras ni cuerpos sensibles."""

    def __init__(self, base_url: str, token: str = "", timeout: float = 10):
        parsed = urlsplit(base_url)
        if (parsed.scheme not in {"http", "https"} or not parsed.hostname
                or parsed.username or parsed.password or parsed.query or parsed.fragment):
            raise ValueError("Configurá una URL base HTTP(S) válida, sin credenciales.")
        if timeout <= 0:
            raise ValueError("El timeout tiene que ser mayor a cero.")
        if token and parsed.scheme != "https":
            raise ValueError("Usá HTTPS cuando la API requiera un token.")
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.session = requests.Session()
        if token:
            self.session.headers["Authorization"] = f"Bearer {token}"

    def request(self, method: str, path: str, **kwargs) -> requests.Response:
        """Devuelve la respuesta original para poder validar también los errores esperados."""
        parsed = urlsplit(path)
        if not path.startswith("/") or path.startswith("//") or parsed.scheme or parsed.netloc:
            raise ValueError("El path tiene que ser relativo a la URL base.")
        return self.session.request(
            method, self.base_url + path, timeout=self.timeout, allow_redirects=False, **kwargs
        )

    def close(self) -> None:
        self.session.close()
