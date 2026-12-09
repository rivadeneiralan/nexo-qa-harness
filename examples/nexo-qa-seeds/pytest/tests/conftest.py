from threading import Thread

import pytest

from src.api.catalog import CatalogApi
from src.api.notes import NotesApi
from src.aws.session import AwsSession
from src.cleanup import CleanupRegistry
from src.config import AwsSettings, Settings
from src.data import TestData
from src.http_client import HttpClient
from tests.support.local_api import create_server


@pytest.fixture(scope="session")
def settings():
    return Settings.from_env()


@pytest.fixture(scope="session")
def local_url():
    with create_server() as server:
        worker = Thread(target=server.serve_forever)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            worker.join()


@pytest.fixture
def catalog_api(settings, local_url):
    client = HttpClient(
        settings.api_url or local_url,
        token=settings.api_token if settings.api_url else "",
    )
    try:
        yield CatalogApi(client)
    finally:
        client.close()


@pytest.fixture
def notes_api(local_url):
    """Este ejemplo de escritura siempre trabaja contra el servicio local."""
    client = HttpClient(local_url)
    try:
        yield NotesApi(client)
    finally:
        client.close()


@pytest.fixture
def test_data():
    return TestData()


@pytest.fixture
def notes_cleanup(notes_api):
    """La dependencia garantiza que el cliente siga abierto durante la limpieza."""
    registry = CleanupRegistry()
    yield registry
    registry.close()


@pytest.fixture(scope="session")
def aws_session():
    """Se conecta a AWS solo cuando una prueba solicita explícitamente la fixture."""
    return AwsSession.connect(AwsSettings.from_env())
