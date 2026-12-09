from collections.abc import Callable


class CleanupError(RuntimeError):
    pass


class CleanupRegistry:
    """Registra compensaciones por prueba y las ejecuta en orden inverso."""

    def __init__(self):
        self._actions: list[tuple[str, Callable[[], None]]] = []

    def add(self, label: str, action: Callable[[], None]) -> None:
        self._actions.append((label, action))

    def close(self) -> None:
        failures = []
        while self._actions:
            label, action = self._actions.pop()
            try:
                action()
            except Exception as error:
                # No adjuntamos el error bruto: podría contener datos de una conexión.
                failures.append(f"{label}: {type(error).__name__}")
        if failures:
            raise CleanupError("Falló el teardown: " + "; ".join(failures))
