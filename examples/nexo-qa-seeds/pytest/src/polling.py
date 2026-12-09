from collections.abc import Callable
from time import monotonic, sleep
from typing import TypeVar

T = TypeVar("T")


def wait_until(read: Callable[[], T], ready: Callable[[T], bool], *,
               timeout: float = 30, interval: float = 1) -> T:
    """Espera una condición funcional sin repetir operaciones de escritura."""
    if timeout <= 0 or interval <= 0:
        raise ValueError("El timeout y el intervalo tienen que ser mayores a cero.")
    deadline = monotonic() + timeout
    while True:
        value = read()
        if ready(value):
            return value
        remaining = deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError(f"No se cumplió la condición en {timeout} segundos.")
        sleep(min(interval, remaining))
        if monotonic() >= deadline:
            raise TimeoutError(f"No se cumplió la condición en {timeout} segundos.")
