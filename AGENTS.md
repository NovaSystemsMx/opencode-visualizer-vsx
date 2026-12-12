# AGENTS.md

> Reglas y contexto del proyecto. Se completan conforme avanza el desarrollo.

## Proyecto

Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.

Extensión para VS Code y sus forks (cualquier editor que acepte el formato VSIX) que lista **únicamente**:

- Skills globales y locales de Opencode.
- Archivos de steering de un solo fichero en el proyecto (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `CURSOR.md`, `KIRO.md`, `.cursorrules` y `.github/copilot-instructions.md`) cuando existan y tengan contenido; en global `AGENTS.md` y `.kiro/steering`.
- Agentes personalizados de `.opencode/agents` (y del directorio legado `agent`) y de la sección `agents`/`agent` de la configuración.
- Comandos de `.opencode/commands` (y del directorio legado `command`), de la configuración de Opencode y los integrados de OpenCode (`/init`, `/review`).
- Hooks compatibles con Kiro de `.kiro/hooks`.
- Specs de `.opencode/specs` y, opcionalmente, de `.kiro/specs`.
- Servidores MCP declarados en la configuración de Opencode.
- Providers y reglas de permisos de la configuración de Opencode.

No lista plugins ni otros recursos de Opencode.

## Alcance funcional

- Skills globales: `~/.config/opencode/skills` y rutas de compatibilidad `~/.claude/skills` y `~/.agents/skills`.
- Skills locales: `.opencode/skills` desde cada carpeta del workspace hacia la raíz, más compatibilidad `.claude/skills` y `.agents/skills`.
- Skills integradas: listar en el grupo `Core` de `SKILLS` las skills que OpenCode incluye en su binario (`opencode` y `report`). No proceden de disco ni de la configuración; una skill del usuario con el mismo ID las sustituye.
- Soportar las dos formas de skill: `<source>/<id>.md` y `<source>/.../<id>/SKILL.md`.
- El ID se deriva de la ruta (case-sensitive). `name` y `description` del frontmatter son solo presentación.
- Ante IDs duplicados, respetar la precedencia de Opencode: la fuente registrada después gana.
- Mostrar `AGENTS.md` global (`~/.config/opencode/AGENTS.md`), de proyecto (desde el workspace hacia arriba) y los archivos de `.kiro/steering` (global y de proyecto) **solo si existen y tienen contenido**.
- Steering: admitir el frontmatter de Kiro (`inclusion: always|fileMatch|manual|auto`, `fileMatchPattern`, `name`, `description`) en cualquier archivo de steering y mostrar el modo de inclusión en la fila.
- Agentes: leer `.opencode/agents` y el directorio legado `.opencode/agent` (globales y de proyecto), además de las secciones `agents` y `agent` de la configuración. Solo archivos `.md`; las rutas anidadas forman el ID con `/` y el `name` del frontmatter puede fijarlo. Los archivos de agente ganan a la configuración del mismo directorio. En el grupo `Core` de `AGENTS` se listan los agentes integrados (`build`, `plan`, `general` y `explore`); una definición con el mismo ID se fusiona con ellos y no los sustituye.
- Hooks: leer `.kiro/hooks/*.json` con el formato de Kiro (`version`, `hooks[]`, `trigger`, `matcher`, `action`, `timeout`, `enabled`). Ejecutar solo acciones de comando en los eventos observables por VS Code (`FileSave`/`PostFileSave`, `FileCreate`, `FileDelete` y `PreCommit`/`Commit`), con `opencodeVisualizer.enableHooks` activo. Las acciones de agente y los triggers no observables se listan, pero no se ejecutan.
- Specs: leer `.opencode/specs` y, si `opencodeVisualizer.includeKiroSpecs` está activo, `.kiro/specs`. Cada spec es una carpeta con `requirements.md`, `design.md`, `tasks.md` y otros `.md`; la carpeta más cercana al workspace gana si el ID se repite.
- Servidores MCP: leer `mcp.servers` de `~/.config/opencode/opencode.json(c)`, del `opencode.json(c)` del workspace y de `.opencode/opencode.json(c)`.
- Providers: leer `providers` de los mismos archivos, fusionando por id y modelo como Opencode (campos no definidos se heredan del archivo de menor precedencia).
- Permisos: leer `permissions` de los mismos archivos y listarlas en orden de precedencia; no se reordenan porque gana la última regla que coincide.
- Comandos: leer `.opencode/commands` y el directorio legado `.opencode/command` (globales y de proyecto) y las secciones `commands` y `command` de la configuración. Solo archivos `.md`; las rutas anidadas forman el nombre con `/`. La configuración más próxima gana y los archivos de comando prevalecen sobre la configuración del mismo directorio. También se listan los comandos integrados de OpenCode (`/init`, `/review`), que no proceden de disco; un personalizado con el mismo nombre los sustituye y el integrado se omite.
- Soportar JSONC (comentarios y comas finales) y mostrar servidores `local` y `remote`, incluido `disabled`.
- Solo lectura: nunca ejecutar skills, agentes ni sus scripts. La única ejecución son los hooks de comando, opt-in y limitados a eventos de VS Code.

## Fuera de alcance (MVP)

- Plugins y los directorios de reglas múltiples (`.cursor/rules/`, `.windsurf/rules/`) más allá de `.kiro/steering`.
- Hooks con triggers no observables por VS Code (herramientas, sesión, prompt) y acciones de agente.
- Editar skills, agentes, hooks, specs o `AGENTS.md` desde la extensión más allá de las plantillas de creación.
- Telemetría y llamadas de red.

## UI

- Diez vistas propias repartidas en dos contenedores de la Activity Bar: `Opencode Visualizer` con `OPENCODE`, `SKILLS`, `AGENTS`, `AGENT STEERING` y `MCP SERVERS`, y `Opencode Integrations` con `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS`. Arrancan cerradas `OPENCODE` en el primer contenedor y `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS` (con `visibility: "collapsed"`) en el segundo, para no alargar el panel; las de integraciones van al final de su contenedor.
- Dentro de cada vista, subgrupos `Workspace` y `Global`, en ese orden; `SPECS` solo tiene `Workspace` porque `.opencode/specs` y `.kiro/specs` se resuelven desde el workspace. En `COMMANDS`, `SKILLS` y `AGENTS` hay además un tercer subgrupo `Core`, al final, para los recursos integrados de OpenCode. Las filas de scope no llevan icono: solo la flecha del desplegable. Un subgrupo sin elementos no se muestra. En `AGENT STEERING`, la etiqueta de origen solo se muestra cuando el archivo de steering está en un directorio superior al workspace (ruta relativa) o en `.kiro/steering`; en la raíz y en el global se omite por redundante.
- Los nodos de skill abren su archivo (`SKILL.md` o `<id>.md`); los de `AGENTS.md`, los agentes, los comandos personalizados de `COMMANDS`, los hooks, los specs y MCP abren el archivo correspondiente. Los nodos integrados de los grupos `Core` (`COMMANDS`, `SKILLS` y `AGENTS`) no tienen archivo y no abren nada.
- La vista `AGENTS` lista los agentes personalizados por su ID, con la descripción a la derecha; el tooltip añade modo (`primary`/`subagent`/`all`), modelo, visibilidad, estado y archivo. Los agentes deshabilitados usan el icono `circle-slash`. El grupo `Core` lista los agentes integrados (`build`, `plan`, `general` y `explore`) con su modo y propósito; si una definición comparte ID, el tooltip de `Core` indica dónde se personaliza y que los campos se fusionan.
- La vista `HOOKS` muestra cada hook por su nombre, con el trigger a la derecha; el tooltip añade descripción, matcher, comando o prompt, estado y archivo. Indica si el trigger se puede ejecutar desde VS Code y recuerda que los hooks de comando requieren `opencodeVisualizer.enableHooks`.
- La vista `SPECS` muestra cada spec por su ID con el título a la derecha, y se despliega en sus archivos Markdown (`requirements`, `bugfix`, `design`, `tasks` u `other`). Al pulsar un archivo se abre; el spec se despliega y la acción de contexto revela la carpeta.
- En los nodos de steering, el modo de inclusión aparece a la derecha (`fileMatch: patrón` o `manual`) y se omite cuando es `always`; el nombre y la descripción del frontmatter van en el tooltip.
- En los nodos de skill, la descripción del frontmatter se muestra a la derecha; se trunca con `…` a 80 caracteres y se omite si falta o repite el nombre. El texto completo queda en el tooltip. En el grupo `Core` de `SKILLS`, las skills integradas se muestran por su `name` con la misma truncación; el tooltip indica el ID, el origen integrado y que una skill con el mismo ID las sustituye.
- La vista `COMMANDS` muestra cada comando como `/nombre` (con `/` en las rutas anidadas) y la descripción a la derecha; el tooltip incluye agente, modelo, ejecución como subagente y archivo. Los comandos se ordenan por nombre. Los del grupo `Core` muestran su descripción integrada y un tooltip de origen sin archivo; si existe un personalizado con el mismo nombre, el integrado se omite.
- La vista `MCP SERVERS` muestra el tipo (`local`/`remote`) a la derecha y el comando o URL en el tooltip.
- La vista `PROVIDERS` muestra cada provider por su id, con el nombre y el número de modelos a la derecha; el provider se despliega en sus modelos (nombre o id, `modelID` y estado) y el tooltip incluye paquete, `baseURL`, modelos y archivo. Los providers se ordenan por nombre.
- La vista `PERMISSIONS` muestra cada regla como `action` con `resource · effect` a la derecha, sin reordenar, e icono `pass`/`error`/`question` según `allow`/`deny`/`ask`. El tooltip indica la posición y que gana la última regla que coincide.
- Los nodos de `PROVIDERS` y `PERMISSIONS` abren el archivo de configuración; sus errores o avisos de forma se muestran como nodos en la propia vista, sin duplicar diagnósticos.
- Botón `Open MCP Config` en la barra de `MCP SERVERS`: abre el archivo de configuración existente de mayor precedencia y lo crea con `mcp.servers` vacío si no existe.
- Acciones de contexto en los servidores MCP: habilitar o deshabilitar (`disabled`) y eliminar con confirmación. La barra de título añade *Deshabilitar todos* y *Habilitar todos*, y cada fila lleva un icono en línea para habilitar o deshabilitar ese servidor.
- Los archivos de configuración MCP inválidos se muestran como nodos de error o aviso dentro de su scope, con el mensaje y acceso directo al archivo.
- La vista `OPENCODE` es una webview con dos botones anchos al estilo Kiro para Abrir/Reanudar, y esos mismos iconos van en la barra del editor y en la barra de título de la propia vista (`Abrir` y `Reanudar`, en ese orden). Arranca cerrada (`visibility: "collapsed"`) para no ocupar el panel. Abrir reutiliza la terminal llamada `opencode` o crea una en el área del editor (`ViewColumn.Beside`) y ejecuta `opencode`; Reanudar abre una terminal nueva con `opencode --continue`.
- `Ctrl+Alt+K` inserta `@ruta` del archivo o de la selección en la terminal activa `opencode`: `@ruta#linea` para una línea y `@ruta#inicio-fin` para un rango. No añade salto de línea.
- `Ctrl+Escape` abre Opencode (reutiliza la terminal) y `Ctrl+Shift+Escape` crea una terminal nueva.
- `Reanudar última sesión` abre una terminal nueva `opencode` con `opencode --continue`.
- Botón `+` en `SKILLS`: crea `.opencode/skills/<id>/SKILL.md` o `~/.config/opencode/skills/<id>/SKILL.md` desde plantilla, pidiendo id, nombre y descripción.
- Botón `+` en `AGENT STEERING`: crea `AGENTS.md` en la raíz del workspace o en `~/.config/opencode/` con la plantilla elegida (`Base`, `Producto`, `Tecnología`, `Estructura` o `Completa`) y el modo de inclusión (`always`, `fileMatch` con patrón o `manual`).
- Botón `+` en `SPECS`: crea `.opencode/specs/<id>/` con las plantillas de `requirements.md`, `design.md` y `tasks.md`, pidiendo id y título y sin sobrescribir archivos existentes.
- Barra de estado con los conteos de skills, `AGENTS.md`, agentes y MCP en el texto, y comandos, hooks, specs, providers y reglas de permisos en el tooltip; al pulsarla se abre un menú rápido con las acciones principales. Los conteos de skills y agentes incluyen los recursos integrados de los grupos `Core` cuando existen.
- El tooltip de la barra de estado muestra el modelo (`model`) y el agente (`default_agent`) por defecto, y el menú rápido permite consultarlos.
- Filtro compartido por las vistas de árbol (skills, steering, agentes, comandos, hooks, specs, MCP, providers y permisos); el orden por nombre, ruta o fecha solo aplica a skills.
- Favoritos por skill, persistentes y ordenados antes que el resto.
- Acciones de contexto en los nodos: revelar en el explorador, copiar ID, copiar ruta, y habilitar, deshabilitar o eliminar servidores MCP.
- Diagnósticos en el panel de problemas: IDs duplicados, frontmatter sin cerrar, JSON inválido, `mcp.servers` inválido y `AGENTS.md` vacío. Los avisos de forma de agentes, comandos, hooks, specs, providers y permisos se muestran como nodos en su propia vista.
- Los hooks de comando se ejecutan solo si `opencodeVisualizer.enableHooks` está activo, con `cwd` en la raíz del workspace, timeout de 60 segundos por defecto y salida en el Output Channel. `PreCommit`/`Commit` se dispara al cambiar el commit de `HEAD` mediante la extensión Git de VS Code.
- Comando de refresco (`Refrescar skills`) solo en la barra de título de `SKILLS`.
- Las vistas se actualizan al crear/eliminar/modificar archivos y al cambiar de workspace.
- UI en español en frases y mensajes; nombres de vistas, del contenedor y términos oficiales de VS Code/Opencode (`Open MCP Config`, `Workspace`/`Global` y valores de configuración) en inglés; código y nombres de archivos en inglés.
- Los nombres de las pestañas y vistas van en mayúsculas, salvo indicación explícita de lo contrario.

## Icono

- Hay dos iconos de marca distintos: `media/icon.svg` es el icono monocromo de la Activity Bar (solo trazo, se adapta al tema) y `media/icon.png` es el icono de la ficha de la extensión declarado en `package.json`. La fuente vectorial de este último es `media/extension-icon.svg`. Además, `media/integrations-icon.svg` es el icono monocromo del contenedor `Opencode Integrations`.
- Icono de la extensión: lienzo de 128x128 con fondo negro (`#000000`) en un cuadrado redondeado de 120x120, con inset 4 y radio 28.
- Las estrellas son solo contorno blanco (`#FFFFFF`), sin relleno, con unión de trazo redondeada: una estrella principal de 8 puntas centrada en (64,64) con `stroke-width` 3.5, y dos estrellas de 4 puntas con centros aproximados en (96,40) y (32,89.7) y `stroke-width` 2 y 1.75 respectivamente.
- El PNG se genera desde el vector a 256x256 y se reduce a 128x128 con interpolación de alta calidad; el resultado debe medir exactamente 128x128.
- Al cambiar el icono, mantener sincronizados `media/extension-icon.svg` y `media/icon.png`, y no modificar `media/icon.svg` salvo que se quiera cambiar el icono de la Activity Bar.

## Compatibilidad VSIX

- Usar solo la API estable de extensiones de VS Code (`engines.vscode` conservador); nada de proposed APIs.
- No depender de servicios exclusivos del Marketplace de Microsoft.
- Probar en VS Code, VSCodium, Cursor y Windsurf.
- Iconos de Activity Bar monocromos (SVG).

## Stack

- TypeScript estricto + esbuild (bundle CJS, `vscode` como external).
- Evitar dependencias de runtime.
- `npm run check-types`, `npm run compile` y `npm run package` deben pasar antes de cerrar un cambio.

## Convenciones

- Sin emojis en código, UI ni documentación.
- Manejar con tolerancia directorios y archivos inexistentes (nunca lanzar por una ruta ausente).
- Errores de lectura se registran en un Output Channel, no en diálogos.

## Estructura

- `src/extension.ts`: activación, comandos, watchers, refresco y la webview de la vista `OPENCODE`.
- `src/discovery.ts`: rutas, escaneo, precedencia y descubrimiento de los archivos de steering.
- `src/tree.ts`: almacén del modelo, TreeDataProvider por vista y nodos.
- `src/mcp.ts`: rutas de configuración, parser JSONC y descubrimiento de servidores MCP.
- `src/providers.ts`: descubrimiento de `providers` y `permissions` sobre los mismos archivos de configuración, con fusión por precedencia.
- `src/agents.ts`: descubrimiento de agentes personalizados desde `.opencode/agents` y la configuración.
- `src/hooks.ts`: descubrimiento y ejecución de hooks de Kiro desde `.kiro/hooks`.
- `src/specs.ts`: descubrimiento y creación de specs desde `.opencode/specs` y `.kiro/specs`.
- `src/commands.ts`: descubrimiento de comandos personalizados desde `.opencode/commands` (y `command`) y desde `commands`/`command` en la configuración, más la lista fija `CORE_COMMANDS` de comandos integrados.
- `src/frontmatter.ts`: parser mínimo del frontmatter, con soporte para valores inline, mapas anidados y block scalars (`>`/`|`).
- `src/types.ts`: tipos compartidos.
- `media/icon.svg`: icono monocromo de la Activity Bar.
- `media/integrations-icon.svg`: icono monocromo del contenedor `Opencode Integrations` (tres nodos unidos en triángulo, solo trazo, 24x24).
- `media/extension-icon.svg`: fuente vectorial del icono de la extensión.
- `media/icon.png`: icono 128x128 declarado en el manifiesto.
- `dist/extension.js`: bundle generado; no editar a mano.
- `CHANGELOG.md`: historial de cambios del proyecto.
- `docs/TODO.md`: backlog de mejoras pendientes.
- `scripts/release.js`: versiona `[Unreleased]` y actualiza los archivos de versión al empaquetar.

## Decisiones

- Identificador de la extensión: `NovaSystemsMx.opencode-visualizer-vsx`.
- Los servidores MCP se leen solo de `mcp.servers` (formato V2); no se soporta la forma antigua con nombres directos bajo `mcp`.
- Si hay varios archivos de configuración, el de `.opencode` prevalece sobre el directo y `opencode.jsonc` sobre `opencode.json`; los servidores globales y de workspace se muestran por separado. El orden real de lectura es: global, `opencode.json(c)` directo y por último `.opencode/opencode.json(c)`.
- `PROVIDERS` y `PERMISSIONS` son vistas de solo lectura sobre los mismos archivos que MCP. Los providers se fusionan por id y los modelos por id de modelo (los campos no definidos se heredan); las reglas de permisos se concatenan y se muestran en orden de precedencia, sin ordenar, porque gana la última regla que coincide.
- `COMMANDS` es de solo lectura. Lee `.opencode/commands` y el directorio legado `.opencode/command` (global en `~/.config/opencode`), además de `commands` y la forma antigua `command` de los archivos de configuración; si ambas claves existen en el mismo archivo, gana `commands`. Los comandos se identifican por su ruta relativa sin `.md`, con `/` para rutas anidadas, y se resuelven con la precedencia de Opencode: global, configuración directa del proyecto y por último `.opencode`, de lejos a cerca; los archivos de comando ganan a la configuración del mismo directorio. Cada nodo personalizado abre el `.md` o el archivo de configuración. Los comandos integrados (`/init`, `/review`) forman el grupo `Core`, con descripción y sin archivo; si hay un personalizado con el mismo nombre, el integrado se omite para no mostrar un comando que OpenCode ya no ejecutaría.
- Los errores de forma de `commands`/`command` y del frontmatter de los comandos se muestran como nodos en `COMMANDS` y no se añaden al panel Problemas para no duplicar el diagnóstico de JSON inválido de MCP.
- `CORE_SKILLS` (`opencode`, `report`) y `CORE_AGENTS` (`build`, `plan`, `general`, `explore`) son listas estáticas porque el CLI de OpenCode embebe sus recursos integrados y no los expone; se actualizan a mano si una versión nueva los cambia. Las skills integradas son la fuente de menor precedencia y cualquier skill con el mismo ID las sustituye, así que su nodo de `Core` se omite. Los agentes integrados no se sustituyen: la configuración con el mismo ID se fusiona con ellos, por lo que el nodo de `Core` se mantiene y su tooltip enumera las definiciones que lo personalizan.
- Los errores y avisos de forma de `providers`/`permissions` se muestran como nodos en su propia vista y no se añaden al panel Problemas para no duplicar el diagnóstico de JSON inválido que ya emite MCP.
- `Open MCP Config` ofrece elegir workspace o global cuando hay workspace abierto y abre el archivo existente de mayor precedencia (`.opencode/opencode.jsonc`, `.opencode/opencode.json`, `opencode.jsonc` u `opencode.json`); si no existe ninguno, lo crea con `$schema` y `mcp.servers` vacío en la raíz del workspace o en `~/.config/opencode`.
- El CLI de Opencode solo expone `list`, `add`, `auth` y `logout`; habilitar, deshabilitar y eliminar servidores se hace editando `mcp.servers` con el mismo parser que conserva JSONC, y no se reescribe el archivo si la entrada no se localiza.
- *Deshabilitar todos* y *Habilitar todos* agrupan los servidores por archivo, aplican el cambio servidor a servidor con ese mismo parser, escriben una vez por archivo, refrescan una sola vez y resumen los fallos.
- Los problemas de configuración MCP se guardan en `mcpIssues` y se muestran tanto en el árbol (antes que los servidores y contando para el scope) como en el panel Problemas.
- `model` y `default_agent` se leen en el mismo recorrido de configuración que los servidores MCP, así que la última configuración aplicable gana; se muestran tal cual, sin resolver variables `{env:...}`.
- La terminal de Opencode replica a `sst-dev.opencode`: `ViewColumn.Beside`, reutiliza la terminal llamada `opencode` y define `OPENCODE_CALLER=vscode`.
- `Reanudar última sesión` usa `opencode --continue`, verificado en el CLI, y crea una terminal nueva para no escribir dentro de la TUI existente; mantiene el nombre `opencode` para que funcionen los atajos de inserción.
- La creación de skills escribe siempre en la forma de directorio `<id>/SKILL.md`, dentro de `.opencode/skills` del workspace o `~/.config/opencode/skills`.
- Las plantillas de steering (`Producto`, `Tecnología`, `Estructura` y `Completa`) se escriben como secciones de `AGENTS.md`; no se crean archivos `.kiro/steering` para mantener el alcance en lo que lee Opencode.
- Si la skill o el `AGENTS.md` ya existen, no se sobrescriben: se muestra un aviso y se abre el archivo existente.
- Ajuste `opencodeVisualizer.includeCompatibilitySkills` (por defecto `true`).
- Los `AGENTS.md` de proyecto se buscan del workspace hacia arriba y se corta en el home; fuera del home solo se revisa el workspace.
- El comando interno `opencodeVisualizer.openFile` abre los nodos; `opencodeVisualizer.refresh` refresca las vistas.
- `engines.vscode` fijado en `^1.85.0` y `@types/vscode` en `1.85.0` para no depender de APIs nuevas.
- Bundle con target `node18` y `vscode` como external.
- Las vistas `SKILLS`, `AGENTS`, `AGENT STEERING`, `MCP SERVERS`, `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS` comparten un único `SkillsModelStore`; si no hay datos muestran un mensaje en la vista.
- VS Code no permite botones en la cabecera del contenedor, botones sueltos sobre el panel ni fijar una vista expandida; los botones anchos estilo Kiro solo se pueden dibujar en una webview. Por eso la vista `OPENCODE` es una webview con Abrir/Reanudar dentro, y esos mismos comandos (con sus iconos) se declaran en `editor/title` y en `view/title` para la propia vista. Su registro va con `try/catch` para tolerar reinicios del Extension Host posteriores a una actualización. Los botones usan variables de tema neutras (`input.background`/`input.border`, hover con `list.hoverBackground`) en vez de las de botón, porque el tema de Antigravity tiñe el botón secundario de amarillo. Los botones miden el 90% del ancho de la vista, centrados y con altura fija uniforme de 34px.
- El título del contenedor en la Activity Bar es `Opencode Visualizer`, igual que el `displayName`, para que la marca coincida en toda la interfaz. No se usa `Opencode` a secas (podría confundirse con la extensión oficial `sst-dev.opencode`) ni `Opencode Skills` (la extensión ya cubre más que skills).
- Los nodos `AGENTS.md` usan el codicon `file` (documento con la esquina doblada), igual que su conteo en la barra de estado.
- `AGENT STEERING` lista ficheros de steering de un solo fichero de varias herramientas (AGENTS/CLAUDE/GEMINI/CURSOR/KIRO/.cursorrules/copilot-instructions) y `.kiro/steering` (global y de proyecto); los sistemas de reglas múltiples por carpetas quedan fuera para no inundar la vista. En global se lista `AGENTS.md` y `~/.kiro/steering`. Los nombres visibles omiten la extensión `.md` en ambos scopes.
- El frontmatter de steering usa el formato de Kiro (`inclusion`, `fileMatchPattern`, `name`, `description`); no se inventa metadata propia. La fila muestra `fileMatch: patrón` o `manual` y omite `always`.
- Los agentes se leen de `.opencode/agents` (y `agent`) y de `agents`/`agent` en la configuración, con las mismas reglas de precedencia que los comandos: de lejos a cerca, configuración directa y después `.opencode`, y los archivos ganan a la configuración del mismo directorio. Las rutas anidadas forman el ID con `/`; el `name` del frontmatter lo puede fijar.
- Los hooks se leen de `.kiro/hooks` con el esquema de Kiro (`version`, `hooks[]`, `trigger`, `matcher`, `action`, `timeout`, `enabled`). Solo se ejecutan acciones `command` en eventos observables por VS Code; las acciones `agent` y los triggers no observables se muestran con una nota en el tooltip y no se ejecutan.
- La ejecución de hooks es opt-in con `opencodeVisualizer.enableHooks` (por defecto `false`), usa `cwd` en la raíz del workspace, exporta `KIRO_HOOK_NAME`, `KIRO_HOOK_TRIGGER` y `KIRO_FILE_PATH`, respeta `timeout` (60 s por defecto) y escribe la salida en el Output Channel. `PreCommit`/`Commit` se detecta con la API de la extensión Git de VS Code al cambiar el commit de `HEAD`; puede dispararse también en `checkout` o `pull`.
- Los specs se leen de `.opencode/specs` y, si `opencodeVisualizer.includeKiroSpecs` está activo, de `.kiro/specs`; se crean solo en `.opencode/specs` con `requirements.md`, `design.md` y `tasks.md`, sin sobrescribir. La carpeta más cercana al workspace gana si el ID se repite.
- El steering de Kiro se controla con `opencodeVisualizer.includeKiroSteering` (por defecto `true`); los specs de Kiro con `opencodeVisualizer.includeKiroSpecs` (por defecto `true`).
- Los nodos de servidor MCP usan el codicon `mcp`, igual que su conteo en la barra de estado.
- El filtro y el criterio de orden viven en `SkillsModelStore`; el filtro aplica a todas las vistas de árbol y el orden por nombre/ruta/fecha solo a skills. Los favoritos se guardan en `globalState` con la clave `opencodeVisualizer.favorites` usando la ruta del archivo de la skill.
- Los diagnósticos se publican con `vscode.languages.createDiagnosticCollection`: error para JSON inválido, warning para IDs duplicados o frontmatter inválido e info para `AGENTS.md` vacío.
- No se declaran `activationEvents`: VS Code los genera automáticamente desde `contributes` (vistas y comandos).
- El manifiesto declara `icon: media/icon.png` (PNG 128x128).
- Cada entrada de `contributes.views` declara `icon` (el esquema de VS Code lo exige junto a `id` y `name`).
- `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS` arrancan con `visibility: "collapsed"` en el contenedor `Opencode Integrations` para que el panel no se alargue; VS Code recuerda el estado si el usuario las abre.
- Las diez vistas se reparten en dos contenedores de la Activity Bar: `Opencode Visualizer` (`OPENCODE`, `SKILLS`, `AGENTS`, `AGENT STEERING` y `MCP SERVERS`) y `Opencode Integrations` (`COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS` y `PERMISSIONS`). Los IDs de las vistas no cambian, así que los providers, los comandos y los menús `view == ...` siguen igual. El segundo contenedor usa `media/integrations-icon.svg`.

## Versionado

- La versión vive en `package.json` y se replica en `package-lock.json`.
- Todo cambio significativo se documenta en `[Unreleased]` con formato Keep a Changelog.
- `npm run package` ejecuta `scripts/release.js`: si `[Unreleased]` tiene contenido, sube la versión patch, actualiza los archivos de versión y mueve los cambios a `## [x.y.z] - fecha`.
- `npm run package:minor` y `npm run package:major` permiten saltos de versión; `RELEASE_VERSION=x.y.z npm run package` fija una versión exacta.
- `npm run compile` es solo para desarrollo y no versiona, para no generar una versión en cada F5.
- `vsce package` ejecuta el mismo flujo mediante `vscode:prepublish`; si `[Unreleased]` ya está vacío, no vuelve a subir la versión.

## Flujo de trabajo

- No crear repositorios ni hacer `commit`, `push`, `tag`, release o empaquetado de versión sin que el usuario lo pida explícitamente. Un cambio solicitado se implementa, se verifica y se deja en el working tree.
- No asumir que un cambio implica confirmarlo: si solo se pide modificar algo, no se commitea.
- Cuando se pida empaquetar o versionar, ejecutar el flujo completo (bump, CHANGELOG, build, VSIX, tag y release) salvo indicación contraria.
- No eliminar releases anteriores en GitHub salvo petición explícita del usuario.
- Actualizar `AGENTS.md` cuando se tomen decisiones nuevas (rutas, alcance, UI, dependencias).
- Mantener `CHANGELOG.md` con formato Keep a Changelog: todo cambio significativo se registra bajo `[Unreleased]`; al empaquetar una versión, se mueve a la versión correspondiente con su fecha.
- Antes de cerrar un cambio: typecheck, build y prueba manual de la vista.
- El backlog vive en `docs/TODO.md`: marcarlo al completar y registrar el cambio en `[Unreleased]`.
