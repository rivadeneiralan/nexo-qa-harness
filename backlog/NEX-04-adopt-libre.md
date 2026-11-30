# NEX-04 — Modos Adopt y Libre

**Como** QA de un cliente, **quiero** usar Nexo con o sin automatización existente **para** aprovechar IA sin migraciones forzadas.

## Adopt

- Detectar indicios de tecnologías y estructura mediante archivos conocidos: manifests, archivos de configuración, carpetas de pruebas y CI. Empezar con Pytest, Playwright y detección genérica; otros frameworks pueden ser declarados por el usuario si no son reconocidos.
- Registrar hechos comprobables y estado desconocido cuando corresponda. No asumir autenticación, reglas de negocio, convención de fixtures o comandos a partir del nombre de un archivo.
- El asistente elegido puede completar el contexto con una skill de discovery: arquitectura, fixtures, utilidades, datos de prueba, organización, comandos y reportes. No reescribir el framework.
- Compartir discovery con Seed después de materializarlo.

## Libre

- Instalar contexto e instrucciones de QA funcional; no requerir runner ni repositorio de semillas, y no crear tests/fixtures artificiales.
- Permitir revisión de historias, diseño de pruebas, documentación y reporte; automatización no disponible hasta incorporar un framework.
- Preservar el contexto del proyecto si luego el usuario pasa a Adopt. No crear un mecanismo de migración complejo; reutilizar la inicialización y preservar archivos existentes.

## Criterios de aceptación

- [x] Adopt reconoce ejemplos de Pytest y Playwright y conserva sus archivos originales.
- [x] Un framework no reconocido puede quedar declarado/descrito sin impedir el uso del modo Adopt.
- [x] Libre funciona en un directorio sin código ni automatización; no consulta semillas.
- [x] Repetir una instalación detecta el estado existente y no borra contexto personalizado.
- [x] Tests locales comparan archivos relevantes antes/después e impiden cambios no previstos.

## Verificación

Pasaron npm run typecheck, npm run build y npm test (14 pruebas). Comparación byte a byte de ambas semillas en Adopt, Libre en directorio vacío, reinstalación y transición con contexto personalizado y framework declarado.
