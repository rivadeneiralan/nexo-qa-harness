import os
from dataclasses import dataclass, field
from pathlib import Path


def load_local_env() -> None:
    """Carga la configuración local sin reemplazar variables de CI o del sistema."""
    if Path(".env").is_file():
        from dotenv import load_dotenv

        existing = set(os.environ)
        load_dotenv(".env", override=False)
        # Una variable vacía de la plantilla no debe alterar la cadena de credenciales.
        for name in set(os.environ) - existing:
            if not os.environ[name]:
                del os.environ[name]


@dataclass(frozen=True)
class Settings:
    api_url: str = ""
    api_token: str = field(default="", repr=False)

    @classmethod
    def from_env(cls) -> "Settings":
        load_local_env()
        return cls(
            api_url=os.getenv("QA_API_URL", "").strip(),
            api_token=os.getenv("QA_API_TOKEN", "").strip(),
        )


@dataclass(frozen=True)
class AwsSettings:
    region: str
    account_id: str = field(repr=False)
    environment: str = ""
    profile: str = ""
    allow_write: bool = False

    def __post_init__(self) -> None:
        if not self.region or len(self.account_id) != 12 or not self.account_id.isdigit():
            raise ValueError("Configurá AWS_REGION y QA_AWS_ACCOUNT_ID antes de usar AWS.")

    @classmethod
    def from_env(cls) -> "AwsSettings":
        load_local_env()
        return cls(
            region=os.getenv("AWS_REGION", "").strip() or os.getenv("AWS_DEFAULT_REGION", "").strip(),
            account_id=os.getenv("QA_AWS_ACCOUNT_ID", "").strip(),
            environment=os.getenv("QA_ENV", "").strip().lower(),
            profile=os.getenv("AWS_PROFILE", "").strip(),
            allow_write=os.getenv("QA_AWS_ALLOW_WRITE", "").strip().lower() == "true",
        )

    def require_write(self) -> None:
        """Habilita escrituras solo en un ambiente de prueba autorizado."""
        if not self.allow_write or self.environment not in {"dev", "qa", "test", "sandbox", "staging"}:
            raise PermissionError("AWS: habilitá escrituras solo en un ambiente de prueba autorizado.")
