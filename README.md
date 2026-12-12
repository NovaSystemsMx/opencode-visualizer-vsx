# Opencode Visualizer

Extensión para VS Code y forks compatibles con VSIX que lista las skills globales y locales de Opencode, los archivos de steering con contenido, los agentes, los comandos, los hooks, los specs, los servidores MCP, los providers y las reglas de permisos configurados.

Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.

## Características

- Panel propio en la Activity Bar con diez vistas:
  - `OPENCODE`: botones Abrir Opencode y Reanudar última sesión dentro de la vista (y en su cabecera).
  - `SKILLS`: dividida en `Workspace` y `Global`.
  - `AGENTS`: agentes personalizados, dividida en `Workspace` y `Global`.
  - `AGENT STEERING`: dividida en `Workspace` y `Global`, con el modo de inclusión en la fila.
  - `MCP SERVERS`: dividida en `Workspace` y `Global`.
  - `COMMANDS`: dividida en `Workspace`, `Global` y `Core`, con los comandos y su descripción.
  - `HOOKS`: hooks compatibles con Kiro, dividida en `Workspace` y `Global`.
  - `SPECS`: specs de `.opencode/specs` y `.kiro/specs`, con sus archivos desplegables.
  - `PROVIDERS`: dividida en `Workspace` y `Global`, con los modelos de cada provider desplegables.
  - `PERMISSIONS`: dividida en `Workspace` y `Global`, con las reglas en el orden en que se aplican.
  `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS` arrancan cerradas; los subgrupos sin elementos no se muestran.
- Skills globales de `~/.config/opencode/skills` y rutas de compatibilidad.
- Skills locales de `.opencode/skills` del workspace y sus directorios superiores.
- Archivos de steering (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `CURSOR.md`, `KIRO.md`, `.cursorrules`, copilot-instructions) de proyecto que existan y no estén vacíos, más el `AGENTS.md` global y los archivos de `.kiro/steering`.
- Agentes personalizados de `.opencode/agents` (y del directorio legado `agent`), con descripción, modo, modelo y estado en el tooltip.
- Comandos de `.opencode/commands` (y del directorio legado `command`), de las secciones `commands`/`command` de la configuración y los integrados de OpenCode (`/init`, `/review`); las rutas anidadas se convierten en nombres con `/`.
- Hooks de `.kiro/hooks` con el formato de Kiro; los de comando se pueden ejecutar desde VS Code al guardar, crear o eliminar archivos y al cambiar el commit de HEAD.
- Specs de `.opencode/specs` y `.kiro/specs`, con creación desde plantilla de `requirements.md`, `design.md` y `tasks.md`.
- Servidores MCP declarados en `mcp.servers` de `opencode.json` o `opencode.jsonc`.
- Providers declarados en `providers`, con sus modelos, endpoint y paquete; cada provider se despliega para ver sus modelos.
- Reglas de `permissions` en orden, con el efecto `allow`, `deny` o `ask` visible en cada fila.
- Botón `Open MCP Config` para abrir el archivo de configuración y dar de alta servidores MCP.
- Acciones para habilitar, deshabilitar y eliminar servidores MCP desde el árbol.
- Vista `OPENCODE` (primera) con botones anchos estilo Kiro para abrir Opencode o reanudar la última sesión, y sus iconos equivalentes van en la barra del editor: Abrir reutiliza la terminal `opencode` o crea una en el área del editor y ejecuta `opencode`; Reanudar abre una terminal nueva con `opencode --continue`.
- `Ctrl+Alt+K` inserta `@ruta` del archivo o de la selección en la terminal activa de Opencode.
- `Ctrl+Escape` abre Opencode y `Ctrl+Shift+Escape` abre una terminal nueva.
- Botón de creación en `SKILLS`, `AGENT STEERING` y `SPECS`: genera una skill, un `AGENTS.md` o un spec desde plantilla, en el workspace o global, con plantillas de steering para producto, tecnología y estructura.
- Barra de estado con los conteos de skills, `AGENTS.md`, agentes y servidores MCP, y el detalle de comandos, hooks, specs, providers y reglas de permisos en el tooltip; al pulsarla se abre un menú rápido de acciones.
- Tooltip de la barra de estado con el modelo (`model`) y el agente (`default_agent`) por defecto de Opencode.
- Filtro compartido por las vistas de árbol y orden de skills por nombre, ruta o fecha, con favoritos persistentes.
- Acciones de contexto en los nodos: revelar en el explorador, copiar ID y copiar ruta.
- Diagnósticos en el panel de problemas para IDs duplicados, frontmatter inválido, JSON inválido y archivos vacíos.
- Soporta skills planas (`skills/<id>.md`) y en directorio (`skills/<id>/SKILL.md`).
- Muestra el `name` y `description` del frontmatter; el ID se deriva de la ruta.
- Aplica la precedencia de Opencode cuando hay IDs duplicados.
- Refresco automático al crear, modificar o eliminar archivos relevantes.
- Solo lectura: no ejecuta skills ni scripts. Los hooks de comando solo se ejecutan si se activa `opencodeVisualizer.enableHooks`.

## Rutas incluidas

| Ámbito | Rutas |
| --- | --- |
| Global | `~/.config/opencode/skills`, `~/.claude/skills`, `~/.agents/skills` |
| Local | `.opencode/skills`, `.claude/skills`, `.agents/skills` desde el workspace hacia la raíz |
| Instrucciones | `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`/`CURSOR.md`/`KIRO.md`/`.cursorrules` desde el workspace hacia la raíz, `copilot-instructions.md` en `.github/`, `~/.config/opencode/AGENTS.md` global y `.kiro/steering`/`~/.kiro/steering` |
| Agentes | `.opencode/agents` y `.opencode/agent` desde el workspace hacia arriba, `~/.config/opencode/agents` y `~/.config/opencode/agent` |
| Comandos | `.opencode/commands` y `.opencode/command` desde el workspace hacia arriba, `~/.config/opencode/commands` y `~/.config/opencode/command` |
| Hooks | `.kiro/hooks` desde el workspace hacia arriba y `~/.kiro/hooks` |
| Specs | `.opencode/specs` y `.kiro/specs` desde el workspace hacia arriba |
| Configuración | `~/.config/opencode/opencode.json(c)`, `opencode.json(c)` y `.opencode/opencode.json(c)` del workspace (MCP, comandos, agentes, providers y permisos) |

Las rutas de compatibilidad se pueden desactivar con `opencodeVisualizer.includeCompatibilitySkills`. El steering de Kiro se controla con `opencodeVisualizer.includeKiroSteering` y los specs de Kiro con `opencodeVisualizer.includeKiroSpecs`.

## Plantillas

El botón `+` de `SKILLS` crea `<id>/SKILL.md` dentro de `.opencode/skills` o `~/.config/opencode/skills`, pidiendo ID, nombre y descripción.

El botón `+` de `AGENT STEERING` pregunta el scope y después la plantilla:

- `Base`: contexto, convenciones y flujo de trabajo.
- `Producto`: visión, usuarios, problemas, alcance y métricas.
- `Tecnología`: stack, arquitectura, convenciones y comandos.
- `Estructura`: directorios, puntos de entrada, flujo de datos y dónde tocar.
- `Completa`: producto, tecnología y estructura en un solo archivo.

Las plantillas de steering se escriben en `AGENTS.md`. La vista también lista `.kiro/steering` para los proyectos que ya usan Kiro. El botón `+` crea `AGENTS.md`; si el archivo ya existe, no se sobrescribe: se avisa y se abre.

Al crear el `AGENTS.md` se pregunta además el modo de inclusión. En los archivos de steering se admite el frontmatter de Kiro:

```md
---
inclusion: fileMatch
fileMatchPattern: "\\.(ts|tsx)$"
description: Reglas para TypeScript
---
```

- `always`: se incluye siempre y es el valor por defecto cuando no hay frontmatter.
- `fileMatch`: solo se incluye cuando la ruta del archivo coincide con `fileMatchPattern`.
- `manual`: solo se incluye de forma manual.
- `auto`: Opencode decide si el archivo es relevante para la tarea.

La vista `AGENT STEERING` muestra el modo (`fileMatch` y su patrón, o `manual`) a la derecha de la fila y mantiene el nombre y la descripción en el tooltip.

## Comandos

La vista `COMMANDS` lista los comandos de Opencode de solo lectura en tres grupos: `Workspace`, `Global` y `Core`. Cada fila muestra `/nombre` y la descripción; en los comandos personalizados el tooltip incluye agente, modelo, si se ejecuta como subagente y el archivo, y al pulsarlos se abre su `.md` o el archivo de configuración que los declara. Los comandos del grupo `Core` son los integrados de OpenCode (`/init` y `/review`): muestran su descripción, no tienen archivo y no abren nada.

Los comandos se leen de `.opencode/commands` y del directorio legado `.opencode/command`, desde el workspace hacia arriba, y de `~/.config/opencode/commands` y `~/.config/opencode/command`. Solo se incluyen archivos `.md`; las rutas anidadas forman el nombre con `/`:

```md
---
description: Revisar los cambios del equipo
agent: plan
model: anthropic/claude-sonnet-5-5#high
---
Revisa $ARGUMENTS.
```

También se admiten comandos en la configuración, bajo `commands` (o la clave antigua `command`), con `template` obligatorio:

```jsonc
{
  "commands": {
    "audit": {
      "template": "Audita $ARGUMENTS.",
      "description": "Auditoría de un paquete",
      "agent": "general",
      "subagent": true,
    },
  },
}
```

La precedencia es la de Opencode: primero los integrados del core y después, de menor a mayor, los globales y los del proyecto con la configuración directa antes que `.opencode`, de lejos a cerca; los archivos de comando ganan a la configuración del mismo directorio. Si un comando personalizado se llama `/init` o `/review`, sustituye al integrado y este deja de mostrarse en `Core`. Si una sección tiene una forma incorrecta o una entrada no tiene plantilla, la vista muestra un nodo de aviso con acceso al archivo.

## Agentes

La vista `AGENTS` lista los agentes personalizados de solo lectura. Un agente es un archivo Markdown en `.opencode/agents` (o en el directorio legado `agent`), global en `~/.config/opencode/agents` o de proyecto desde el workspace hacia arriba:

```md
---
description: Revisa cambios en busca de regresiones
mode: subagent
model: anthropic/claude-sonnet-5-5
---

Revisa los cambios actuales y ordena los hallazgos por severidad.
```

Las rutas anidadas forman el ID con `/` (`team/reviewer.md` se muestra como `team/reviewer`). El `name` del frontmatter puede fijar el ID de forma explícita. También se admiten agentes declarados en la configuración, bajo `agents` (o la clave antigua `agent`); los archivos de agente ganan a la configuración del mismo directorio. La fila muestra la descripción y el tooltip añade modo, modelo, visibilidad, estado y archivo. Al pulsar un agente se abre su archivo o el archivo de configuración que lo declara.

## Hooks

La vista `HOOKS` lee los archivos `.kiro/hooks/*.json` con el formato de Kiro, desde el workspace hacia arriba y en `~/.kiro/hooks`:

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "Lint al guardar",
      "trigger": "PostFileSave",
      "matcher": "\\.(ts|tsx)$",
      "action": { "type": "command", "command": "npx eslint --fix" }
    }
  ]
}
```

Los hooks de comando se pueden ejecutar desde VS Code, previa activación de `opencodeVisualizer.enableHooks` (desactivado por defecto por seguridad). Los eventos observables son `FileSave`/`PostFileSave`, `FileCreate`, `FileDelete` y `PreCommit`/`Commit`; el `matcher` se evalúa como expresión regular sobre la ruta del archivo. Los hooks con otros triggers, o con acción de tipo `agent`, se listan y se explican en el tooltip, pero no se ejecutan porque necesitan la sesión de Opencode o eventos que VS Code no expone.

`PreCommit` se ejecuta cuando cambia el commit de `HEAD` en el repositorio Git detectado por la extensión Git de VS Code; ten en cuenta que también puede dispararse en un `checkout` o un `pull`. El comando se lanza en la raíz del workspace con el entorno `KIRO_HOOK_NAME`, `KIRO_HOOK_TRIGGER` y `KIRO_FILE_PATH`, y respeta `enabled` y `timeout` (60 segundos por defecto, `0` sin límite). La extensión no llama a la red.

## Specs

La vista `SPECS` lista los specs de `.opencode/specs` y, si `opencodeVisualizer.includeKiroSpecs` está activo, los de `.kiro/specs`; cada spec es una carpeta con sus archivos Markdown desplegables. Al pulsar un archivo se abre el documento y el nodo del spec se despliega para mostrar sus archivos; la acción de contexto permite revelar la carpeta en el explorador.

El botón `+` pide el ID y el título, y crea un spec con las plantillas de `requirements.md`, `design.md` y `tasks.md`. Nunca sobrescribe archivos existentes: si ya hay un spec con ese ID, avisa y abre su `requirements.md`. La carpeta más cercana al workspace gana cuando el ID se repite.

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

El menú de contexto de cada servidor permite habilitarlo o deshabilitarlo (escribe o cambia `disabled`) y eliminarlo con confirmación. Ambos cambios se aplican directamente sobre `mcp.servers` conservando comentarios y comas finales, porque el CLI de Opencode solo expone `list`, `add`, `auth` y `logout`. Si el servidor no se puede localizar en el archivo, se muestra un error en lugar de reescribir la configuración. La barra de título de `MCP SERVERS` incluye *Deshabilitar todos* y *Habilitar todos* (aplican el cambio a cada servidor conservando el JSONC), y cada fila muestra un icono en línea para deshabilitar si está activo o habilitar si está deshabilitado.

Si un archivo de configuración tiene JSON inválido, `mcp.servers` no es un objeto o una entrada de servidor no es válida, la vista muestra un nodo de error o aviso dentro del scope correspondiente. La etiqueta es el nombre del archivo, la descripción el mensaje y el tooltip la ruta completa; al pulsarlo se abre el archivo. Los mismos problemas aparecen en el panel Problemas.

## Providers y permisos

Las vistas `PROVIDERS` y `PERMISSIONS` leen los bloques `providers` y `permissions` de los mismos archivos `opencode.json(c)` que MCP, de solo lectura. Al pulsar cualquier nodo se abre el archivo de configuración.

`PROVIDERS` muestra cada provider con sus modelos desplegables, el paquete y el `baseURL` en el tooltip. Los bloques definidos en varios archivos se fusionan como hace Opencode: el provider conserva los campos del archivo de menor precedencia y el modelo se sobrescribe campo a campo.

```jsonc
{
  "providers": {
    "acme": {
      "name": "Acme",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "https://llm.acme.example/v1" },
      "models": {
        "qwen3-coder": { "name": "Qwen 3 Coder" },
      },
    },
  },
}
```

`PERMISSIONS` muestra las reglas en el orden en que se aplican, sin reordenarlas, porque gana la última regla que coincide. Cada fila indica el efecto con su icono (`allow`, `deny` o `ask`) y el recurso a la derecha.

```jsonc
{
  "permissions": [
    { "action": "shell", "resource": "*", "effect": "ask" },
    { "action": "shell", "resource": "git push *", "effect": "deny" },
  ],
}
```

La precedencia de archivos es la de Opencode: primero los globales, después el `opencode.json(c)` directo del workspace y por último `.opencode/opencode.json(c)`; dentro de cada ubicación, `opencode.jsonc` prevalece sobre `opencode.json`. Si el JSON es inválido o los bloques tienen una forma incorrecta, la vista muestra un nodo de error o aviso con acceso al archivo.

## Productividad

- Barra de estado con los conteos de skills, `AGENTS.md`, agentes y MCP, y el detalle de comandos, hooks, specs, providers y reglas de permisos en el tooltip. Al pulsarla se abre un menú rápido con filtrar, ordenar, refrescar, abrir Opencode, configurar MCP y crear skill, `AGENTS.md` o spec.
- Filtro compartido por las vistas de árbol (`Opencode: Filtrar`); se quita con `Opencode: Limpiar filtro`.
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
