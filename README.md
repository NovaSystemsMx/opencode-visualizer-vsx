# Opencode Visualizer

Extensión para VS Code y forks compatibles con VSIX que lista las skills globales y locales de Opencode, los archivos `AGENTS.md` con contenido y los servidores MCP configurados.

Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.

## Características

- Panel propio en la Activity Bar con cuatro vistas:
  - `OPENCODE`: botones Abrir Opencode y Reanudar última sesión dentro de la vista (y en su cabecera).
  - `SKILLS`: dividida en `Workspace` y `Global`.
  - `AGENT STEERING`: dividida en `Workspace` y `Global`.
  - `MCP SERVERS`: dividida en `Workspace` y `Global`.
  Los subgrupos sin elementos no se muestran.
- Skills globales de `~/.config/opencode/skills` y rutas de compatibilidad.
- Skills locales de `.opencode/skills` del workspace y sus directorios superiores.
- Archivos `AGENTS.md` globales y de proyecto que existan y no estén vacíos.
- Servidores MCP declarados en `mcp.servers` de `opencode.json` o `opencode.jsonc`.
- Botón `Open MCP Config` para abrir el archivo de configuración y dar de alta servidores MCP.
- Asistente `Añadir servidor MCP` para registrar servidores `local` o `remote` con comando o URL.
- Acciones para habilitar, deshabilitar y eliminar servidores MCP desde el árbol.
- Vista `OPENCODE` (primera) con botones anchos estilo Kiro para abrir Opencode o reanudar la última sesión, y sus iconos equivalentes van en la barra del editor: Abrir reutiliza la terminal `opencode` o crea una en el área del editor y ejecuta `opencode`; Reanudar abre una terminal nueva con `opencode --continue`.
- `Ctrl+Alt+K` inserta `@ruta` del archivo o de la selección en la terminal activa de Opencode.
- `Ctrl+Escape` abre Opencode y `Ctrl+Shift+Escape` abre una terminal nueva.
- Botón de creación en `SKILLS` y `AGENT STEERING`: genera una skill o un `AGENTS.md` desde plantilla, en el workspace o global, con plantillas de steering para producto, tecnología y estructura.
- Barra de estado con los conteos de skills, `AGENTS.md` y servidores MCP; al pulsarla se abre un menú rápido de acciones.
- Tooltip de la barra de estado con el modelo (`model`) y el agente (`default_agent`) por defecto de Opencode.
- Filtro y orden (nombre, ruta o fecha) compartidos por las tres vistas, y favoritos persistentes.
- Acciones de contexto en los nodos: revelar en el explorador, copiar ID y copiar ruta.
- Diagnósticos en el panel de problemas para IDs duplicados, frontmatter inválido, JSON inválido y archivos vacíos.
- Soporta skills planas (`skills/<id>.md`) y en directorio (`skills/<id>/SKILL.md`).
- Muestra el `name` y `description` del frontmatter; el ID se deriva de la ruta.
- Aplica la precedencia de Opencode cuando hay IDs duplicados.
- Refresco automático al crear, modificar o eliminar archivos relevantes.
- Solo lectura: no ejecuta skills ni scripts.

## Rutas incluidas

| Ámbito | Rutas |
| --- | --- |
| Global | `~/.config/opencode/skills`, `~/.claude/skills`, `~/.agents/skills` |
| Local | `.opencode/skills`, `.claude/skills`, `.agents/skills` desde el workspace hacia la raíz |
| Instrucciones | `~/.config/opencode/AGENTS.md` y `AGENTS.md` desde el workspace hacia la raíz |
| MCP | `~/.config/opencode/opencode.json(c)`, `opencode.json(c)` y `.opencode/opencode.json(c)` del workspace |

Las rutas de compatibilidad se pueden desactivar con `opencodeVisualizer.includeCompatibilitySkills`.

## Plantillas

El botón `+` de `SKILLS` crea `<id>/SKILL.md` dentro de `.opencode/skills` o `~/.config/opencode/skills`, pidiendo ID, nombre y descripción.

El botón `+` de `AGENT STEERING` pregunta el scope y después la plantilla:

- `Base`: contexto, convenciones y flujo de trabajo.
- `Producto`: visión, usuarios, problemas, alcance y métricas.
- `Tecnología`: stack, arquitectura, convenciones y comandos.
- `Estructura`: directorios, puntos de entrada, flujo de datos y dónde tocar.
- `Completa`: producto, tecnología y estructura en un solo archivo.

Las plantillas de steering se escriben como secciones de `AGENTS.md`, que es el archivo que lee Opencode. No se crean archivos `.kiro/steering`. Si el archivo ya existe, no se sobrescribe: se avisa y se abre.

## MCP

La vista `MCP SERVERS` lee `mcp.servers` de los archivos `opencode.json` u `opencode.jsonc`, admite JSONC y muestra los servidores `local` y `remote`, incluido su estado `disabled`. Al pulsar un servidor se abre el archivo que lo declara.

El botón `Open MCP Config` de la barra de la vista abre el archivo de configuración existente de mayor precedencia, o lo crea con la estructura mínima si todavía no existe:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {}
  }
}
```

El botón `+` abre el asistente `Añadir servidor MCP`. Pregunta el scope (`Workspace` o `Global`), el tipo (`local` o `remote`), el nombre y el comando o la URL. Opcionalmente acepta variables de entorno para `local` (`CLAVE=valor`) o headers para `remote` (`Clave: valor`), separados por comas.

El asistente escribe en el archivo de configuración existente de mayor precedencia y, si no hay ninguno, crea el `opencode.json` del scope elegido. Si el archivo ya tiene `mcp.servers`, inserta el servidor conservando comentarios y comas finales; si esa estructura no existe, reescribe el JSON y avisa de que se pierden los comentarios. No sobrescribe un servidor con el mismo nombre.

El menú de contexto de cada servidor permite habilitarlo o deshabilitarlo (escribe o cambia `disabled`) y eliminarlo con confirmación. Ambos cambios se aplican directamente sobre `mcp.servers` conservando comentarios y comas finales, porque el CLI de Opencode solo expone `list`, `add`, `auth` y `logout`. Si el servidor no se puede localizar en el archivo, se muestra un error en lugar de reescribir la configuración. La barra de título de `MCP SERVERS` incluye *Deshabilitar todos* y *Habilitar todos* (aplican el cambio a cada servidor conservando el JSONC), y cada fila muestra un icono en línea para deshabilitar si está activo o habilitar si está deshabilitado.

Si un archivo de configuración tiene JSON inválido, `mcp.servers` no es un objeto o una entrada de servidor no es válida, la vista muestra un nodo de error o aviso dentro del scope correspondiente. La etiqueta es el nombre del archivo, la descripción el mensaje y el tooltip la ruta completa; al pulsarlo se abre el archivo. Los mismos problemas aparecen en el panel Problemas.

## Productividad

- Barra de estado con los conteos de skills, `AGENTS.md` y MCP. Al pulsarla se abre un menú rápido con filtrar, ordenar, refrescar, abrir Opencode, configurar MCP y crear skill o `AGENTS.md`.
- Filtro compartido por las tres vistas (`Opencode: Filtrar`); se quita con `Opencode: Limpiar filtro`.
- Orden de skills por nombre, ruta o fecha de modificación (`Opencode: Ordenar skills`). Los favoritos siempre aparecen primero.
- Favoritos por skill con el icono de estrella; se guardan en el estado global del editor.
- Acciones de contexto en cada nodo: revelar en el explorador, copiar ID y copiar ruta.
- Diagnósticos en el panel Problemas para IDs de skill duplicados, frontmatter sin cerrar, JSON inválido, `mcp.servers` inválido y `AGENTS.md` vacío.

## Desarrollo

```bash
npm install
npm run compile
```

`npm run compile` compila sin tocar la versión; está pensado para F5.

Para depurar, abre el proyecto en VS Code y ejecuta `Run Extension` (F5).

## Empaquetado

```bash
npm run package
npx vsce package
```

`npm run package` ejecuta `scripts/release.js`: si `[Unreleased]` tiene contenido, sube la versión patch, actualiza `package.json`/`package-lock.json` y mueve los cambios a la nueva versión con fecha.

- Salto de versión menor: `npm run package:minor`
- Salto de versión mayor: `npm run package:major`
- Versión exacta: `RELEASE_VERSION=1.2.3 npm run package` (en PowerShell: `$env:RELEASE_VERSION="1.2.3"; npm run package`)

`vsce package` ejecuta el mismo flujo mediante `vscode:prepublish`, pero no vuelve a subir la versión si `[Unreleased]` ya quedó vacío.

El VSIX resultante se puede instalar en VS Code, VSCodium, Cursor, Windsurf y otros forks que acepten extensiones en ese formato.
