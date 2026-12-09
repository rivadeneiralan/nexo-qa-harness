from src.cleanup import CleanupRegistry
from src.config import AwsSettings
from src.data import TestData


class DynamoTable:
    """Lee una tabla explícita y escribe únicamente datos identificados como propios."""

    def __init__(self, table, settings: AwsSettings):
        self.table = table
        self.settings = settings

    def get(self, key: dict) -> dict | None:
        return self.table.get_item(Key=key, ConsistentRead=True).get("Item")

    def query_by_key(self, name: str, value, *, index: str = "",
                     max_pages: int = 10) -> list[dict]:
        """Consulta una clave o índice conocido, sin scans ni resultados parciales."""
        if not name or max_pages < 1:
            raise ValueError("Indicá la clave y un límite de páginas válido.")
        params = {
            "KeyConditionExpression": "#key = :value",
            "ExpressionAttributeNames": {"#key": name},
            "ExpressionAttributeValues": {":value": value},
        }
        if index:
            params["IndexName"] = index
        items = []
        for _ in range(max_pages):
            page = self.table.query(**params)
            items.extend(page.get("Items", []))
            if not page.get("LastEvaluatedKey"):
                return items
            params["ExclusiveStartKey"] = page["LastEvaluatedKey"]
        raise TimeoutError("La consulta DynamoDB superó el límite de páginas.")

    def create_owned(self, item: dict, key: dict, partition_key: str,
                     data: TestData, cleanup: CleanupRegistry) -> None:
        self.settings.require_write()
        if not data.owns(key.get(partition_key)) or any(
            item.get(name) != value for name, value in key.items()
        ):
            raise ValueError("La clave DynamoDB tiene que pertenecer a esta prueba y coincidir con el item.")
        if "qa_owner" in item:
            raise ValueError("qa_owner está reservado para identificar datos de prueba.")

        key = dict(key)
        # Registramos antes del PUT: una respuesta perdida no debe dejar un dato sin limpieza.
        cleanup.add("item DynamoDB", lambda: self._delete_owned(key, partition_key, data))
        self.table.put_item(
            Item={**item, "qa_owner": data.owner},
            ConditionExpression="attribute_not_exists(#pk)",
            ExpressionAttributeNames={"#pk": partition_key},
        )

    def _delete_owned(self, key: dict, partition_key: str, data: TestData) -> None:
        self.settings.require_write()
        self.table.delete_item(
            Key=key,
            ConditionExpression="attribute_not_exists(#pk) OR #owner = :owner",
            ExpressionAttributeNames={"#pk": partition_key, "#owner": "qa_owner"},
            ExpressionAttributeValues={":owner": data.owner},
        )
