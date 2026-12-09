import pytest

from src.data import note_payload


def test_create_note(notes_api, test_data, notes_cleanup):
    """Valida que una nota nueva quede disponible con el estado y los datos esperados."""
    payload = note_payload(test_data)
    # El ID ya es conocido y pertenece a esta prueba.
    notes_cleanup.add("nota", lambda: notes_api.delete(payload["id"]))

    response = notes_api.create(payload)

    assert response.status_code == 201
    body = response.json()
    assert body["id"] == payload["id"]
    assert body["title"] == payload["title"]
    assert body["status"] == "CREATED"

    persisted = notes_api.get(payload["id"])
    assert persisted.status_code == 200
    saved = persisted.json()
    assert saved["id"] == payload["id"]
    assert saved["title"] == payload["title"]
    assert saved["status"] == "CREATED"


@pytest.mark.parametrize("title", ["", None], ids=["vacio", "nulo"])
def test_create_note_invalid_title(notes_api, test_data, notes_cleanup, title):
    """Valida que no se cree una nota si falta su título."""
    payload = note_payload(test_data, title)
    notes_cleanup.add("nota", lambda: notes_api.delete(payload["id"]))

    response = notes_api.create(payload)

    assert response.status_code == 400
    assert response.json()["code"] == "REQUIRED_FIELDS"
    assert notes_api.get(payload["id"]).status_code == 404
