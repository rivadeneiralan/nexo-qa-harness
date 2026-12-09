import pytest

from src.cleanup import CleanupError, CleanupRegistry
from src.data import TestData, note_payload
from src.http_client import HttpClient
from src.polling import wait_until


def test_unique_data():
    """Valida que los casos y los recursos de un mismo caso no compartan IDs."""
    first, second = TestData(), TestData()
    key = first.key()
    assert first.owns(key)
    assert not second.owns(key)
    assert key != first.key()
    assert note_payload(first)["id"] != note_payload(first)["id"]
    email = first.email()
    assert email.endswith("@example.invalid")
    assert len(email.split("@")[0]) <= 64
    assert email != first.email()


def test_cleanup_continues_after_failure():
    """Valida orden inverso, continuidad y ausencia de datos sensibles en el error."""
    registry = CleanupRegistry()
    events = []

    def fail():
        events.append("second")
        raise ValueError("dato privado de prueba")

    registry.add("first", lambda: events.append("first"))
    registry.add("second", fail)
    registry.add("third", lambda: events.append("third"))
    with pytest.raises(CleanupError, match="second: ValueError") as error:
        registry.close()
    assert "dato privado" not in str(error.value)
    assert events == ["third", "second", "first"]
    registry.close()
    assert events == ["third", "second", "first"]


def test_polling_returns_condition():
    """Valida que el polling retorne el primer resultado que cumple la condición."""
    states = iter(["PENDING", "READY"])
    assert wait_until(lambda: next(states), lambda state: state == "READY",
                      timeout=1, interval=0.001) == "READY"


def test_polling_times_out():
    """Valida que una condición pendiente no bloquee indefinidamente la suite."""
    with pytest.raises(TimeoutError):
        wait_until(lambda: "PENDING", lambda state: state == "READY",
                   timeout=0.01, interval=0.005)


def test_polling_preserves_unexpected_error():
    """Valida que un error de lectura no se transforme en un timeout."""
    def fail():
        raise PermissionError("lectura rechazada")

    with pytest.raises(PermissionError):
        wait_until(fail, bool)


@pytest.mark.parametrize("path", ["https://example.invalid", "//example.invalid", "notes"])
def test_http_rejects_unexpected_paths(path):
    """Valida que el cliente no envíe una petición a otra URL por error."""
    client = HttpClient("https://example.invalid", token="synthetic-token")
    try:
        with pytest.raises(ValueError):
            client.request("GET", path)
    finally:
        client.close()


def test_http_requires_tls_for_token():
    """Valida que no se envíe un token bearer por HTTP sin cifrado."""
    with pytest.raises(ValueError, match="HTTPS"):
        HttpClient("http://example.invalid", token="synthetic-token")
