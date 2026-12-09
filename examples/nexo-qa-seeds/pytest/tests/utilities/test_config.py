import os

import pytest

from src.config import AwsSettings, Settings


def test_api_environment(monkeypatch):
    """Valida que la configuración se tome de entorno sin mostrar el token."""
    monkeypatch.setenv("QA_API_URL", "https://example.invalid")
    monkeypatch.setenv("QA_API_TOKEN", "test-secret")

    settings = Settings.from_env()

    assert settings.api_url == "https://example.invalid"
    assert settings.api_token == "test-secret"
    assert "test-secret" not in repr(settings)


def test_aws_environment(monkeypatch):
    """Valida que la cuenta y región sean explícitas, sin credenciales en la configuración."""
    monkeypatch.setenv("AWS_PROFILE", "test-profile")
    monkeypatch.setenv("AWS_REGION", "us-east-1")
    monkeypatch.setenv("QA_AWS_ACCOUNT_ID", "000000000000")
    monkeypatch.setenv("QA_ENV", "QA")
    monkeypatch.setenv("QA_AWS_ALLOW_WRITE", "true")

    settings = AwsSettings.from_env()

    assert settings.profile == "test-profile"
    assert settings.region == "us-east-1"
    assert settings.environment == "qa"
    assert settings.allow_write
    settings.require_write()

def test_dotenv_preserves_existing_environment(tmp_path, monkeypatch):
    """Valida la prioridad del entorno sobre el archivo privado del proyecto."""
    pytest.importorskip("dotenv")
    (tmp_path / ".env").write_text(
        "QA_API_URL=https://example.invalid\nQA_API_TOKEN=local\nAWS_PROFILE=\n",
        encoding="utf-8",
    )
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("AWS_PROFILE", raising=False)
    monkeypatch.setenv("QA_API_TOKEN", "ci")
    monkeypatch.setenv("QA_API_URL", "placeholder")
    monkeypatch.delenv("QA_API_URL")

    settings = Settings.from_env()

    assert settings.api_url == "https://example.invalid"
    assert settings.api_token == "ci"
    assert "AWS_PROFILE" not in os.environ
