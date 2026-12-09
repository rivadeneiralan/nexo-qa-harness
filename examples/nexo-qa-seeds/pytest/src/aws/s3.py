from src.cleanup import CleanupRegistry
from src.config import AwsSettings
from src.data import TestData


class S3Objects:
    """Opera sobre un bucket explícito y elimina solo los objetos de la prueba."""

    def __init__(self, client, bucket: str, settings: AwsSettings):
        if not bucket:
            raise ValueError("Indicá un bucket de prueba autorizado.")
        self.client = client
        self.bucket = bucket
        self.settings = settings

    def _location(self, key: str) -> dict:
        return {"Bucket": self.bucket, "Key": key, "ExpectedBucketOwner": self.settings.account_id}

    def read(self, key: str) -> bytes:
        response = self.client.get_object(**self._location(key))
        body = response["Body"]
        try:
            return body.read()
        finally:
            body.close()

    def put_owned(self, body: bytes, data: TestData, cleanup: CleanupRegistry, *,
                  filename: str = "") -> str:
        self.settings.require_write()
        if filename in {".", ".."} or "/" in filename or "\\" in filename:
            raise ValueError("Indicá solo el nombre del archivo, sin directorios.")
        key = data.key() + (f"-{filename}" if filename else "")
        version_id = None
        # Con una clave única y metadata propia podemos compensar un PUT de resultado incierto.
        cleanup.add("objeto S3", lambda: self._delete_owned(key, data, version_id))
        result = self.client.put_object(
            **self._location(key), Body=body, Metadata={"qa-owner": data.owner}, IfNoneMatch="*"
        )
        version_id = result.get("VersionId")
        return key

    def _delete_owned(self, key: str, data: TestData, version_id: str | None) -> None:
        self.settings.require_write()
        if not data.owns(key):
            raise ValueError("La clave S3 no pertenece a esta prueba.")
        location = self._location(key)
        if version_id:
            location["VersionId"] = version_id
        try:
            metadata = self.client.head_object(**location)
        except Exception as error:
            code = getattr(error, "response", {}).get("Error", {}).get("Code")
            if code in {"404", "NoSuchKey", "NotFound", "NoSuchVersion"}:
                return
            raise
        if metadata.get("Metadata", {}).get("qa-owner") != data.owner:
            raise PermissionError("El objeto S3 no pertenece a esta prueba.")
        if metadata.get("VersionId"):
            location["VersionId"] = metadata["VersionId"]
        if not location.get("VersionId") or location["VersionId"] == "null":
            location["IfMatch"] = metadata["ETag"]
        self.client.delete_object(**location)
