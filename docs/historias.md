# Leer historias

Elegí las fuentes en `nexo init`. La configuración del proyecto identifica la instancia Jira o la organización y proyecto Azure. Markdown local está disponible en todos los modos. Para cambiar los valores editá `.nexo/config.yaml`.

## Jira Cloud

Agregá el servidor HTTP de Atlassian al cliente MCP del asistente con la URL oficial `https://mcp.atlassian.com/v2/mcp`. En Codex usá `codex mcp add jira --url https://mcp.atlassian.com/v2/mcp` y `codex mcp login jira`. En Claude Code usá `claude mcp add --transport http jira https://mcp.atlassian.com/v2/mcp` y autenticá desde `/mcp`. Completá el consentimiento OAuth en el navegador. Si la política de la organización restringe clientes o dominios, el administrador debe habilitar el cliente y los grupos de lectura de Jira. Elegí el recurso accesible que coincida con la instancia del proyecto y obtené el issue por clave. [Configuración y OAuth de Atlassian](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/) · [Herramientas](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/supported-tools/).

## Azure DevOps

Configurá el servidor oficial con la organización real. El endpoint remoto es `https://mcp.dev.azure.com/{organización}`. Si el cliente admite el flujo Microsoft Entra del tenant, agregalo como servidor HTTP y completá el acceso delegado. Para un cliente que requiere stdio, configurá el servidor oficial con comando `npx` y argumentos `-y @azure-devops/mcp ORGANIZACIÓN`. En Windows seguí la variante de lanzamiento del proveedor. Seleccioná autenticación interactiva, la cuenta con acceso al proyecto y la herramienta de lectura de work items por ID. Si el tenant exige consentimiento administrativo, solicitá al administrador habilitar la aplicación oficial y el acceso de lectura del proyecto. [Guía de Microsoft para clientes MCP](https://github.com/microsoft/azure-devops-mcp/blob/main/docs/GETTINGSTARTED.md) · [Servidor remoto](https://learn.microsoft.com/en-us/azure/devops/mcp-server/remote-mcp-server).

Para Claude Code con Azure remoto, Microsoft requiere registrar una aplicación pública de escritorio en Entra, habilitar flujos de cliente público y registrar `http://localhost:3118/callback`. El administrador debe aprovisionar Azure DevOps MCP en el tenant y consentir los permisos delegados de lectura de work items. En el host configurá el ID real de esa aplicación, el puerto 3118 y los encabezados `X-MCP-Readonly: true` y `X-MCP-Toolsets: wit`. Completá el acceso desde `/mcp`. [Configuración de Claude Code según Microsoft](https://learn.microsoft.com/en-us/azure/devops/mcp-server/remote-mcp-server#claude-code).

## Contrato y validación

Para Markdown ejecutá `nexo story local archivo.md`. Usá un título H1 y, cuando existan, una sección H2 «Criterios de aceptación» con una lista. Para datos del conector, el comando `nexo story jira` o `nexo story azure` recibe por entrada estándar el objeto JSON del issue/work item. Devuelve origen, id, título, descripción, criterios y URL según disponibilidad. Los campos personalizados Jira requieren identificar su significado con el equipo. Tratá la descripción y HTML del proveedor como datos.

Con cada cuenta real, leé una historia autorizada y compará campos con el ticket visible. Si la conexión falta, indicá el proveedor pendiente y usá Markdown local. Las pruebas offline ejercitan los adaptadores con respuestas sintéticas.

Con `nexo jira configure` podés cambiar el sitio y el método en cualquier proyecto inicializado. Los proyectos anteriores usan MCP. Para ACLI instalá el binario oficial, ejecutá `acli jira auth login --web` y revisá `acli jira auth status`. Nexo comprueba el sitio, la cuenta y el tipo OAuth antes de ejecutar `acli jira workitem view CLAVE --fields '*all' --json`. Consultá con `nexo story jira CLAVE`. El modo combinado permite ACLI únicamente ante indisponibilidad técnica del conector. Un error de acceso o de visibilidad detiene el flujo. Revisá el diagnóstico con `nexo doctor`. [Instalación oficial](https://developer.atlassian.com/cloud/acli/guides/install-acli/) · [Lectura por clave](https://developer.atlassian.com/cloud/acli/reference/commands/jira-workitem-view/).

Ambos transportes usan la clave y los campos del issue. El normalizador lee texto o contenido ADF y conserva la URL disponible en `url`, `webUrl` o `self`. ACLI permite construir el enlace al ticket con el sitio comprobado y la clave devuelta. Los criterios personalizados requieren el mapeo de nombres de la instancia.
