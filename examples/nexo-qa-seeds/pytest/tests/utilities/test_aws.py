import sys
from io import BytesIO
from types import ModuleType
from unittest.mock import Mock

import pytest

from src.aws.dynamo import DynamoTable
from src.aws.gateway import find_resource
from src.aws.s3 import S3Objects
from src.aws.session import AwsSession
from src.cleanup import CleanupError, CleanupRegistry
from src.config import AwsSettings
from src.data import TestData


@pytest.fixture
def aws_config():
    return AwsSettings("us-east-1", "000000000000", "qa", allow_write=True)


def test_aws_session_checks_account(aws_config):
    """Valida identidad de la sesión y cierre del cliente de STS."""
    session = Mock()
    sts = session.client.return_value
    sts.get_caller_identity.return_value = {"Account": aws_config.account_id}

    aws = AwsSession(aws_config, session, None)

    sts.close.assert_called_once()
    assert aws.settings is aws_config


def test_aws_session_rejects_other_account(aws_config):
    """Valida que una cuenta diferente bloquee el uso de la sesión."""
    session = Mock()
    sts = session.client.return_value
    sts.get_caller_identity.return_value = {"Account": "111111111111"}

    with pytest.raises(PermissionError):
        AwsSession(aws_config, session, None)
    sts.close.assert_called_once()


@pytest.mark.parametrize("environment,allowed", [("prod", True), ("qa", False), ("", True)])
def test_aws_write_guard(environment, allowed):
    """Valida que la escritura requiera tanto ambiente de prueba como habilitación."""
    config = AwsSettings("us-east-1", "000000000000", environment, allow_write=allowed)
    client = Mock()
    registry = CleanupRegistry()
    with pytest.raises(PermissionError):
        S3Objects(client, "qa-example", config).put_owned(b"data", TestData(), registry)
    with pytest.raises(PermissionError):
        DynamoTable(client, config).create_owned({}, {}, "id", TestData(), registry)
    assert not client.mock_calls


def test_gateway_resolves_exact_path_in_next_page():
    """Valida la resolución del recurso esperado sin invocar endpoints."""
    client = Mock()
    paginator = client.get_paginator.return_value
    paginator.paginate.return_value = [
        {"items": [{"path": "/notes", "id": "other"}], "position": "next"},
        {"items": [{"path": "/notes/{id}", "id": "resource", "resourceMethods": {"GET": {}}}]},
    ]

    result = find_resource(client, api_id="synthetic-api", path="/notes/{id}", method="get")

    assert result.resource_id == "resource"
    assert result.method == "GET"
    client.get_paginator.assert_called_once_with("get_resources")
    paginator.paginate.assert_called_once_with(restApiId="synthetic-api", embed=["methods"])


def test_gateway_missing_method():
    """Valida que encontrar el path no alcance si no existe el método solicitado."""
    client = Mock()
    client.get_paginator.return_value.paginate.return_value = [
        {"items": [{"path": "/notes", "id": "r", "resourceMethods": {"POST": {}}}]}
    ]
    with pytest.raises(LookupError, match="método"):
        find_resource(client, api_id="api", path="/notes", method="GET")


def test_gateway_lookup_page_limit():
    """Valida que la búsqueda no recorra más páginas de las configuradas."""
    client = Mock()
    client.get_paginator.return_value.paginate.return_value = [
        {"items": [], "position": "next"},
        {"items": [{"path": "/notes", "id": "r", "resourceMethods": {"GET": {}}}]},
    ]
    with pytest.raises(LookupError, match="límite"):
        find_resource(client, api_id="api", path="/notes", method="GET", max_pages=1)


def test_dynamo_query_pagination(aws_config):
    """Valida que la consulta use la clave del índice y la paginación sin recurrir a scan."""
    table = Mock()
    table.query.side_effect = [
        {"Items": [{"id": "first"}], "LastEvaluatedKey": {"id": "first"}},
        {"Items": [{"id": "second"}]},
    ]

    items = DynamoTable(table, aws_config).query_by_key("owner", "qa", index="owner-index")

    assert items == [{"id": "first"}, {"id": "second"}]
    assert table.query.call_args_list[0].kwargs["IndexName"] == "owner-index"
    assert table.query.call_args_list[1].kwargs["ExclusiveStartKey"] == {"id": "first"}
    table.scan.assert_not_called()


def test_dynamo_create_and_conditional_cleanup(aws_config):
    """Valida creación sin sobrescribir y borrado condicionado al dueño del registro."""
    table, data, registry = Mock(), TestData(), CleanupRegistry()
    key = {"id": data.key(), "sort_key": "note"}
    dynamo = DynamoTable(table, aws_config)

    dynamo.create_owned({**key, "title": "test"}, key, "id", data, registry)
    registry.close()

    put = table.put_item.call_args.kwargs
    assert put["Item"]["qa_owner"] == data.owner
    assert put["ConditionExpression"] == "attribute_not_exists(#pk)"
    delete = table.delete_item.call_args.kwargs
    assert delete["Key"] == key
    assert delete["ConditionExpression"] == "attribute_not_exists(#pk) OR #owner = :owner"
    assert delete["ExpressionAttributeValues"] == {":owner": data.owner}


def test_dynamo_rejects_foreign_key(aws_config):
    """Valida que no se pueda preparar una escritura con una clave ajena."""
    table = Mock()
    dynamo = DynamoTable(table, aws_config)
    with pytest.raises(ValueError):
        dynamo.create_owned({"id": "foreign"}, {"id": "foreign"},
                            "id", TestData(), CleanupRegistry())
    assert not table.mock_calls


def test_dynamo_registers_cleanup_before_write(aws_config):
    """Valida la compensación cuando se pierde la respuesta de una escritura."""
    table, data, registry = Mock(), TestData(), CleanupRegistry()
    table.put_item.side_effect = TimeoutError
    key = {"id": data.key()}
    with pytest.raises(TimeoutError):
        DynamoTable(table, aws_config).create_owned(key, key, "id", data, registry)
    registry.close()
    table.delete_item.assert_called_once()


def test_s3_creates_and_deletes_exact_version(aws_config):
    """Valida que se borre solamente la versión creada por la prueba."""
    client, data, registry = Mock(), TestData(), CleanupRegistry()
    client.put_object.return_value = {"VersionId": "v1"}
    client.head_object.return_value = {
        "Metadata": {"qa-owner": data.owner}, "VersionId": "v1", "ETag": '"etag"'
    }
    objects = S3Objects(client, "qa-example", aws_config)

    key = objects.put_owned(b"data", data, registry)
    registry.close()

    assert data.owns(key)
    client.put_object.assert_called_once_with(
        Bucket="qa-example", Key=key, ExpectedBucketOwner=aws_config.account_id,
        Body=b"data", Metadata={"qa-owner": data.owner}, IfNoneMatch="*",
    )
    client.delete_object.assert_called_once_with(
        Bucket="qa-example", Key=key, ExpectedBucketOwner=aws_config.account_id, VersionId="v1",
    )


def test_s3_cleanup_checks_ownership(aws_config):
    """Valida que el teardown rechace un objeto que no tenga la metadata propia."""
    client, data, registry = Mock(), TestData(), CleanupRegistry()
    client.put_object.return_value = {}
    client.head_object.return_value = {"Metadata": {"qa-owner": "another-test"}}
    S3Objects(client, "qa-example", aws_config).put_owned(b"data", data, registry)

    with pytest.raises(CleanupError, match="PermissionError"):
        registry.close()
    client.delete_object.assert_not_called()


def test_s3_cleanup_uses_conditional_delete(aws_config):
    """Valida el borrado condicionado por ETag en un bucket sin versionado."""
    client, data, registry = Mock(), TestData(), CleanupRegistry()
    client.put_object.side_effect = TimeoutError
    client.head_object.return_value = {"Metadata": {"qa-owner": data.owner}, "ETag": '"etag"'}
    with pytest.raises(TimeoutError):
        S3Objects(client, "qa-example", aws_config).put_owned(b"data", data, registry)
    registry.close()
    assert client.delete_object.call_args.kwargs["IfMatch"] == '"etag"'


def test_s3_read_closes_body(aws_config):
    """Valida lectura y cierre del stream incluso en un cliente reutilizado."""
    client = Mock()
    body = BytesIO(b"data")
    client.get_object.return_value = {"Body": body}

    assert S3Objects(client, "qa-example", aws_config).read("known-key") == b"data"
    assert body.closed


def test_s3_preserves_filename(aws_config):
    """Valida que un archivo pueda conservar su extensión sin usar una clave ajena."""
    client, data, registry = Mock(), TestData(), CleanupRegistry()
    client.put_object.return_value = {}
    key = S3Objects(client, "qa-example", aws_config).put_owned(
        b"test", data, registry, filename="sample.csv"
    )
    assert data.owns(key)
    assert key.endswith("-sample.csv")


def test_dynamo_query_limit(aws_config):
    """Valida que no se devuelvan resultados incompletos como si fueran toda la consulta."""
    table = Mock()
    table.query.return_value = {"Items": [], "LastEvaluatedKey": {"id": "next"}}
    with pytest.raises(TimeoutError):
        DynamoTable(table, aws_config).query_by_key("id", "test", max_pages=1)
    table.query.assert_called_once()

@pytest.mark.parametrize("profile", ["", "qa-profile"])
def test_aws_uses_sdk_credential_chain(profile, monkeypatch):
    """Valida que se delegue la autenticación al SDK sin manejar claves manualmente."""
    config = AwsSettings("us-east-1", "000000000000", "qa", profile=profile)
    session = Mock()
    session.client.return_value.get_caller_identity.return_value = {"Account": config.account_id}
    boto3 = ModuleType("boto3")
    boto3.Session = Mock(return_value=session)
    botocore = ModuleType("botocore")
    botocore_config = ModuleType("botocore.config")
    botocore_config.Config = Mock()
    monkeypatch.setitem(sys.modules, "boto3", boto3)
    monkeypatch.setitem(sys.modules, "botocore", botocore)
    monkeypatch.setitem(sys.modules, "botocore.config", botocore_config)

    AwsSession.connect(config)

    expected = {"region_name": config.region}
    if profile:
        expected["profile_name"] = profile
    boto3.Session.assert_called_once_with(**expected)
    botocore_config.Config.assert_called_once_with(
        connect_timeout=5, read_timeout=15,
        retries={"mode": "standard", "total_max_attempts": 3},
    )


def test_s3_missing_object_is_already_clean(aws_config):
    """Valida que no se intente borrar cuando una escritura fallida no creó objeto."""
    client, data, registry = Mock(), TestData(), CleanupRegistry()
    client.put_object.side_effect = TimeoutError
    missing = RuntimeError()
    missing.response = {"Error": {"Code": "404"}}
    client.head_object.side_effect = missing
    with pytest.raises(TimeoutError):
        S3Objects(client, "qa-example", aws_config).put_owned(b"data", data, registry)
    registry.close()
    client.delete_object.assert_not_called()
