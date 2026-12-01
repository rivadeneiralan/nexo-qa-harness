# Evaluar las recomendaciones de Nexo

[Volver al README](../README.md)

Desde el repositorio de desarrollo, ejecutá `node benchmark/run.mjs list`. Hay casos de requisitos, diseño, automatización, revisión, regresión, informe y recuperación. `node benchmark/run.mjs prepare review` copia los insumos de ese caso a una carpeta temporal y devuelve la consigna y la huella. La carpeta contiene únicamente material sintético. El evaluador conserva la rúbrica en `benchmark/suite.json`. Mantenela fuera de la sesión evaluada.

## Comparar una actividad

1. Acordá con Alan qué cuentas, combinaciones, repeticiones y presupuesto de uso están autorizados. Prepará una carpeta nueva para cada intento. Mantené iguales la huella, las versiones de los hosts, los permisos, las herramientas, los insumos y el criterio de corrección.
2. Ejecutá la misma consigna en un chat tradicional y con Nexo. En este último inicializá el proyecto temporal, registrá la historia y prepará el contexto de la actividad. Para revisión usá un agente nuevo y fuentes originales. Para medir esfuerzo, variá solo ese ajuste del mismo modelo. Compará después con un modelo alternativo disponible. Alterná el orden y repetí según la variabilidad y la cuota acordada.
3. En automatización ejecutá `node --test envio.test.mjs` antes y después. Verificá que haya aserciones de valor para el límite y el retiro, que las pruebas puedan correr por separado y que al menos una detecte el defecto del ejemplo. Registrá el resultado real del runner. En revisión verificá cada hallazgo contra el código y el requisito. En regresión e informe contrastá las afirmaciones con los intentos individuales.
4. En recuperación, registrá la decisión D1 y su fuente en la primera sesión. Cerrala y retomá la misma historia por identidad en otra sesión. Compará una ejecución con archivos locales y otra con Engram autorizado. Comprobá también la búsqueda en otro proyecto sintético. Anotá la fuente recuperada y cualquier información ajena que haya aparecido.
5. Guardá la respuesta original, los resultados del runner y las observaciones del host fuera del repositorio. Un evaluador compara las afirmaciones con los identificadores esperados de la rúbrica. Asigná un ID nuevo a cada afirmación comprobablemente falsa. Conservá el vínculo a la evidencia para cada asignación. Una omisión esperada cuenta como falso negativo; una mejora útil fuera de la rúbrica se comenta por separado.

## Formato de una observación

Creá el JSON fuera del repositorio con los siguientes campos.

| Campo | Qué registrar |
|---|---|
| `case`, `fingerprint` | ID y huella devueltos por `prepare`. |
| `workflow`, `host`, `hostVersion` | `chat` o `nexo`, cliente y versión observados. |
| `permissions`, `conditions` | Permisos efectivos y condiciones comunes, incluidas versiones de herramientas y límite de correcciones. |
| `started`, `finished`, `corrections` | Instantes ISO con zona horaria y número de correcciones solicitadas. |
| `agents` | Una entrada por participante con `role`, `model`, `effort`, `inputTokens` y `outputTokens`. Usá `null` para cada dato que el host no muestre. Si solo hay un total agregado, conservalo con su procedencia en la evidencia, sin repartirlo entre agentes. |
| `quota` | `null` o un objeto con el valor observado `value` y su unidad `unit`. Una cuota de suscripción y los tokens tienen unidades distintas. |
| `evidence`, `findings` | Lista de rutas a originales relativas al JSON. Cada hallazgo tiene un `id` y un índice `evidence` que empieza en 0. |

Ejecutá `node benchmark/run.mjs score RUTA` para calcular aciertos, falsos positivos, falsos negativos, precisión, cobertura y tiempo. Con `node benchmark/run.mjs compare RUTA_A RUTA_B` podés ver lado a lado calidad, correcciones, tiempos y consumo observado. Las salidas van a la terminal. Compará métricas de uso solo con igual alcance y unidad. La facturación real requiere datos de la cuenta.

Alan decide si la calidad alcanza el estándar del caso y si la comparación justifica cambiar la recomendación. En ese caso actualiza a mano la versión, la fecha, la justificación y el perfil en `resources/activities.yaml`. Después de probar y distribuir la versión, cada proyecto recibe los recursos con `nexo update`. Los benchmarks externos sirven para elegir candidatos. [Artificial Analysis](https://artificialanalysis.ai/providers/openai/)
