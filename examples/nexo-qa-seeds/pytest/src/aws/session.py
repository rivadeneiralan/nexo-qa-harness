from contextlib import contextmanager

from src.config import AwsSettings


class AwsSession:
    """Reutiliza la cadena oficial de credenciales y comprueba la cuenta prevista."""

    def __init__(self, settings: AwsSettings, session, client_config):
        self.settings = settings
        self._session = session
        self._client_config = client_config
        with self.client("sts") as sts:
            if sts.get_caller_identity().get("Account") != settings.account_id:
                raise PermissionError("La sesión de AWS no corresponde a la cuenta configurada.")

    @classmethod
    def connect(cls, settings: AwsSettings) -> "AwsSession":
        # El SDK es opcional: no se importa ni busca credenciales en la suite local.
        import boto3
        from botocore.config import Config

        session = boto3.Session(
            region_name=settings.region,
            **({"profile_name": settings.profile} if settings.profile else {}),
        )
        config = Config(connect_timeout=5, read_timeout=15,
                        retries={"mode": "standard", "total_max_attempts": 3})
        return cls(settings, session, config)

    @contextmanager
    def client(self, service: str):
        client = self._session.client(service, config=self._client_config)
        try:
            yield client
        finally:
            client.close()

    @contextmanager
    def resource(self, service: str):
        resource = self._session.resource(service, config=self._client_config)
        try:
            yield resource
        finally:
            resource.meta.client.close()
