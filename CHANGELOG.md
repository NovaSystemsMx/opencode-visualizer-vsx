# Changelog

Todos los cambios significativos de esta extensión se documentan en este archivo.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

## [0.2.18] - 2026-12-12

### Cambiado

- El logotipo pasa a un lockup vertical de dos niveles: una estrella sólida de 8 puntas y la palabra `nova` centrada debajo en mayor tamaño, sin estrellitas secundarias, para que se lea mejor a tamaños pequeños.
- El icono del contenedor `Opencode Integrations` reutiliza esa estrella de 8 puntas solo en contorno y sin texto.

## [0.2.17] - 2026-12-12

### Cambiado

- El icono de la extensión pasa de 128x128 a 256x256 para verse nítido en pantallas Retina y al ampliarlo.

## [0.2.16] - 2026-12-12

### Cambiado

- El icono de la extensión incluye la palabra `nova` en la esquina inferior derecha, trazada con Bauhaus 93 para no depender de fuentes.

## [0.2.15] - 2026-12-12

### Cambiado

- Las vistas `OPENCODE`, `SKILLS`, `AGENTS`, `AGENT STEERING` y `MCP SERVERS` arrancan abiertas; solo las de `Opencode Integrations` arrancan cerradas.
- La vista `SPECS` lee solo `.opencode/specs`; los specs de Kiro `.kiro/specs` ya no se listan.

### Eliminado

- Vista `HOOKS`, la ejecución de hooks de Kiro y el ajuste `opencodeVisualizer.enableHooks`. OpenCode no tiene hooks declarativos y sus plugins quedan fuera de alcance.
- Ajuste `opencodeVisualizer.includeKiroSpecs`.

## [0.2.14] - 2026-12-12

### Añadido

- Grupo `Core` en `SKILLS` con las skills integradas de OpenCode (`opencode` y `report`), sin archivo; una skill con el mismo ID las sustituye.
- Grupo `Core` en `AGENTS` con los agentes integrados (`build`, `plan`, `general` y `explore`); las definiciones con el mismo ID se fusionan con ellos y el tooltip indica dónde se personalizan.
- Botones Abrir y Reanudar en la barra de título de la vista `OPENCODE`, además de los de su contenido y los de la barra del editor.

### Cambiado

- Las vistas `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS` se reparten en un segundo contenedor `Opencode Integrations` para descongestionar el panel principal.
- La barra de estado cuenta las skills y los agentes integrados de los grupos `Core`.
- La vista `OPENCODE` arranca cerrada para dejar sitio a las demás vistas del contenedor.
- El `README` se reescribe como guía funcional de la extensión, centrada en qué aporta cada vista.

## [0.2.13] - 2026-12-11

### Añadido

- Vista `AGENTS` con los agentes personalizados de `.opencode/agents` (y del directorio legado `agent`) y de `agents`/`agent` en `opencode.json(c)`, con descripción, modo, modelo, visibilidad y estado en el tooltip.
- Vista `HOOKS` con los hooks de Kiro de `.kiro/hooks`, su trigger, matcher, comando o prompt y estado.
- Vista `SPECS` con los specs de `.opencode/specs` y `.kiro/specs`, desplegables en sus archivos Markdown, y creación desde plantilla con `requirements.md`, `design.md` y `tasks.md`.
- Modos de inclusión de steering (`always`, `fileMatch`, `manual`, `auto`) mediante el frontmatter de Kiro, con indicador en la fila de `AGENT STEERING`.
- Ejecución opt-in de hooks de comando en eventos de VS Code (`FileSave`, `FileCreate`, `FileDelete` y `PreCommit`/`Commit`), con matcher, timeout y salida en el Output Channel.
- Ajustes `opencodeVisualizer.includeKiroSteering`, `opencodeVisualizer.includeKiroSpecs` y `opencodeVisualizer.enableHooks`.

### Cambiado

- El icono de la extensión usa fondo negro y estrellas blancas solo con contorno, con trazos más finos.
- La vista `AGENT STEERING` incluye los archivos de `.kiro/steering` globales y de proyecto y acepta su frontmatter.
- La barra de estado muestra también el número de agentes y el detalle de hooks y specs.
- Las vistas nuevas que arrancan cerradas (`HOOKS` y `SPECS`) se colocan después de `MCP SERVERS`.

## [0.2.12] - 2026-12-09

### Añadido

- Grupo `Core` en la vista `COMMANDS` con los comandos integrados de OpenCode (`/init` y `/review`) y su descripción; un comando personalizado con el mismo nombre sustituye al integrado.

### Cambiado

- Las vistas que arrancan cerradas (`COMMANDS`, `PROVIDERS` y `PERMISSIONS`) se colocan después de `MCP SERVERS`.

## [0.2.11] - 2026-12-09

### Añadido

- Vista `COMMANDS` con los comandos de `.opencode/commands` y del directorio legado `.opencode/command`, y los definidos en `commands`/`command` de `opencode.json(c)`; muestra descripción, agente, modelo y ejecución como subagente, y respeta la precedencia de Opencode.

### Cambiado

- El título del contenedor en la Activity Bar pasa a `Opencode Visualizer`, igual que el `displayName`, en lugar de `Opencode Settings`.
- Las vistas `COMMANDS`, `PROVIDERS` y `PERMISSIONS` arrancan cerradas por defecto para no alargar el panel.

## [0.2.10] - 2026-12-09

### Añadido

- Vista `PROVIDERS` con los providers de `opencode.json(c)` por scope, sus modelos desplegables y el paquete y `baseURL` en el tooltip; los providers se fusionan por id como hace Opencode.
- Vista `PERMISSIONS` con las reglas de `permissions` en orden de precedencia, el recurso y el efecto (`allow`/`deny`/`ask`) visibles en cada fila.
- Los providers y las reglas de permisos se cuentan en el tooltip de la barra de estado y responden al filtro compartido.

### Corregido

- La precedencia de archivos de configuración ahora es la de Opencode: `opencode.json(c)` directo antes que `.opencode/opencode.json(c)`, y `opencode.jsonc` antes que `opencode.json`; afecta a MCP, providers y permisos.

## [0.2.9] - 2026-12-09

### Cambiado

- `AGENT STEERING` incluye también `CLAUDE.md`, `GEMINI.md`, `CURSOR.md`, `KIRO.md`, `.cursorrules` y `.github/copilot-instructions.md` cuando existen y tienen contenido (solo en proyecto; el global sigue siendo solo `AGENTS.md`).
- Los nodos de steering se muestran sin la extensión `.md` (AGENTS, CLAUDE, GEMINI…), en global y en workspace.

## [0.2.8] - 2026-12-09

### Cambiado

- Se normaliza el idioma de la UI: frases y mensajes en español; nombres de vistas, contenedor y términos oficiales en inglés (p. ej. «(disabled)» pasa a «(deshabilitado)» en el árbol MCP).
- La etiqueta «workspace»/«global» de los nodos `AGENTS.md` se omite por redundante con el grupo; solo se muestra la ruta relativa en directorios superiores.
- Se elimina el asistente «Añadir servidor MCP»; los servidores se dan de alta editando el archivo con *Abrir config*.
- El icono de los servidores MCP pasa del codicon `database` al `mcp`, igual que en la barra de estado.

## [0.2.7] - 2026-12-08

### Cambiado

- El título del contenedor de la Activity Bar pasa a llamarse "Opencode Settings".
- Abrir/Reanudar se mueven de la cabecera de la vista `OPENCODE` a la barra del editor, y los textos visibles pasan de «OpenCode» a «Opencode».

## [0.2.6] - 2026-12-08

### Cambiado

- El icono de los servidores MCP pasa del codicon `server` al `database` (cilindro de discos), igual que en la barra de estado.
- El icono de los nodos `AGENTS.md` pasa al codicon `file` (documento con la esquina doblada), igual que en la barra de estado.
- Los botones de la webview `OPENCODE` ocupan el 90% del ancho, centrados y con altura/padding uniformes y más bajos (34px).

## [0.2.5] - 2026-12-08

### Cambiado

- Los botones de la webview `OPENCODE` usan variables de tema neutras (`input.background`) en vez de las de botón secundario (amarillo en Antigravity).
- El icono de los servidores MCP pasa del SVG de base de datos al codicon `server`, igual que en la barra de estado.

## [0.2.4] - 2026-12-08

### Cambiado

- Los subgrupos `Workspace`/`Global` sin elementos no se muestran en ninguna vista (antes se veía la fila vacía con `0`).
- El icono de los nodos `AGENTS.md` es un SVG propio de documento con la esquina doblada (`media/agents.svg`); el conteo de la barra de estado mantiene el codicon `file`.
- La barra de título de `MCP SERVERS` añade *Deshabilitar todos* y *Habilitar todos*.
- Cada servidor MCP muestra un icono en línea para habilitarlo o deshabilitarlo según su estado.
- La vista `OPENCODE` es ahora una webview con botones anchos estilo Kiro para Abrir/Reanudar (además de los iconos de su cabecera).
- El icono de los servidores MCP es un SVG propio de base de datos (`media/mcp.svg`) en vez del codicon `server-environment`.

## [0.2.3] - 2026-12-08

### Cambiado

- `Abrir OpenCode` y `Reanudar última sesión` pasan de la barra del editor a la cabecera de la vista `OPENCODE` (nueva, sin contenido): VS Code no permite botones en la cabecera del contenedor ni fijar una vista expandida, pero así quedan siempre visibles sin desplegar nada.
- Las filas `Workspace`/`Global` de las tres vistas pierden su icono y dejan solo la flecha del desplegable.
- Los nodos `AGENTS.md` pasan a usar un icono SVG propio (monograma AG, `media/agents.svg`); el conteo de la barra de estado mantiene `book`.

## [0.2.2] - 2026-12-08

### Cambiado

- `Abrir OpenCode` y `Reanudar última sesión` se mueven a la barra del editor y desaparece la vista `OPENCODE`: VS Code no permite botones sueltos sobre las vistas del panel y así quedan siempre visibles arriba sin desplegable.
- `Refrescar skills` solo aparece en la barra de título de `SKILLS`.
- El contenedor de la Activity Bar pasa a llamarse "OPENCODE SETTINGS" (mayúsculas).
- El icono de los nodos `AGENTS.md` y de su conteo en la barra de estado pasa de `file-text` a `book`: en Antigravity el primero se renderiza como hueco vacío.

## [0.2.1] - 2026-12-08

### Cambiado

- El contenedor de la Activity Bar pasa a llamarse "OpenCode Settings".
- `Abrir OpenCode` y `Reanudar última sesión` salen de la barra de título de `SKILLS`, `AGENT STEERING` y `MCP SERVERS` y se concentran en la nueva vista superior `OPENCODE`.

## [0.2.0] - 2026-12-08

### Añadido

- Vista `MCP SERVERS` con los servidores de `mcp.servers` en `opencode.json(c)` del workspace y global, con soporte de JSONC y estado `disabled`.
- Botón `Open MCP Config` que abre o crea el archivo de configuración de MCP.
- Botón `Abrir OpenCode` en la barra de las vistas y del editor, que abre la terminal de OpenCode y ejecuta `opencode`.
- Inserción de `@ruta` del archivo o la selección en la terminal de OpenCode con `Ctrl+Alt+K`.
- Atajos `Ctrl+Escape` para abrir OpenCode y `Ctrl+Shift+Escape` para una terminal nueva.
- Creación de skills y `AGENTS.md` desde plantilla, en el workspace o global, sin sobrescribir archivos existentes.
- Asistente `Añadir servidor MCP` para registrar servidores `local` o `remote`, con variables de entorno o headers opcionales y conservación de JSONC cuando el archivo ya tiene `mcp.servers`.
- Acciones para habilitar, deshabilitar y eliminar servidores MCP desde el árbol, conservando comentarios y comas finales.
- Nodos de error y aviso en `MCP SERVERS` para los archivos de configuración inválidos, con el mensaje y acceso directo al archivo.
- Plantillas de steering para `AGENTS.md`: base, producto, tecnología, estructura y una versión completa que reúne las tres.
- Comando `Reanudar última sesión` para abrir OpenCode con `--continue` en una terminal nueva.
- Lectura de `model` y `default_agent` de `opencode.json(c)`, visibles en el tooltip de la barra de estado y en el menú rápido.
- Barra de estado con los conteos y un menú rápido de acciones.
- Filtro compartido por las tres vistas y orden de skills por nombre, ruta o fecha.
- Favoritos persistentes por skill.
- Acciones de contexto para revelar archivos y copiar el ID o la ruta.
- Diagnósticos en el panel Problemas para IDs duplicados, frontmatter inválido, JSON inválido y `AGENTS.md` vacío.

### Cambiado

- Pestañas de la extensión renombradas a `SKILLS` y `AGENT STEERING`.
- `Open MCP Config` abre el archivo de configuración existente de mayor precedencia y solo crea `opencode.json` cuando no hay ninguno.

## [0.1.0] - 2026-12-05

### Cambiado

- Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.
- Identificador de la extensión renombrado a `NovaSystemsMx.opencode-visualizer-vsx`; el VSIX pasa a llamarse `opencode-visualizer-vsx-<versión>.vsix`.
- Prefijo interno renombrado de `opencodeSkillVisualizer` a `opencodeVisualizer` en vistas, comandos y el ajuste `includeCompatibilitySkills`.

## [0.0.9] - 2026-12-05

### Corregido

- Las vistas declaran `icon`, como exige el esquema de `contributes.views`.

## [0.0.8] - 2026-12-05

### Añadido

- Icono de la extensión en `media/icon.png` (128x128) y propiedad `icon` en el manifiesto.

## [0.0.7] - 2026-12-05

### Cambiado

- Publisher de la extensión cambiado a `NovaSystemsMx`.

## [0.0.6] - 2026-12-05

### Cambiado

- Eliminados los `activationEvents` manuales; VS Code los genera desde `contributes.views`.

## [0.0.5] - 2026-12-05

### Cambiado

- Las descripciones largas se muestran truncadas con elipsis en la fila; el texto completo permanece en el tooltip.

## [0.0.4] - 2026-12-05

### Corregido

- El parser de frontmatter interpreta block scalars de YAML (`>` y `|`), evitando mostrar `>-` como descripción.

## [0.0.3] - 2026-12-05

### Cambiado

- Los nodos de skill muestran la descripción del frontmatter en lugar de repetir el ID; si falta, coincide con el nombre o supera 80 caracteres, solo se muestra el nombre.

## [0.0.2] - 2026-12-05

### Añadido

- Versionado automático al empaquetar: `scripts/release.js` sube `package.json` y `package-lock.json`, y mueve `[Unreleased]` a la nueva versión con fecha.

### Cambiado

- La información se organiza en dos vistas (`Skills` y `AGENTS.md`), cada una subdividida en `Workspace` y `Global`.
- El comando de refresco está disponible en la barra de título de ambas vistas.
- Las vistas muestran un mensaje cuando no encuentran contenido.

## [0.0.1] - 2026-12-05

### Añadido

- Vista "OpenCode Skills" en la Activity Bar con los grupos Global, Local y AGENTS.md.
- Descubrimiento de skills globales en `~/.config/opencode/skills` y en las rutas de compatibilidad `~/.claude/skills` y `~/.agents/skills`.
- Descubrimiento de skills locales en `.opencode/skills` desde el workspace hacia la raíz, incluyendo las rutas de compatibilidad.
- Soporte para skills planas (`<id>.md`) y en directorio (`<id>/SKILL.md`).
- Lectura de `name` y `description` del frontmatter; el ID se deriva de la ruta.
- Respeto de la precedencia de OpenCode cuando hay IDs duplicados.
- Detección de `AGENTS.md` global y de proyecto, solo cuando existen y tienen contenido.
- Refresco automático mediante watchers y comando de refresco manual.
- Ajuste `opencodeSkillVisualizer.includeCompatibilitySkills` para activar o desactivar las rutas de compatibilidad.

### Notas

- Solo lectura: la extensión no ejecuta skills ni scripts.
- Empaquetado como VSIX para VS Code, VSCodium, Cursor, Windsurf y forks compatibles.
