from dataclasses import dataclass, field
from uuid import uuid4


@dataclass(frozen=True)
class TestData:
    """Identificador distinto por caso e intento, inclusive en paralelo."""

    __test__ = False
    owner: str = field(default_factory=lambda: f"QA-AUTO-{uuid4().hex}", init=False)

    def key(self) -> str:
        return f"{self.owner}-{uuid4().hex}"

    def owns(self, key: str) -> bool:
        return isinstance(key, str) and key.startswith(f"{self.owner}-")

    def email(self) -> str:
        """Usa un dominio reservado para no generar direcciones de personas reales."""
        return f"qa-{uuid4().hex}@example.invalid"


def note_payload(data: TestData, title: str | None = "Nota de prueba") -> dict:
    return {"id": data.key(), "title": title}
