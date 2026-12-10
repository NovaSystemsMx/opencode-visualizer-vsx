# AGENTS.md

> Reglas y contexto del proyecto. Se completan conforme avanza el desarrollo.

## Proyecto

Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.

Extensión para VS Code y sus forks (cualquier editor que acepte el formato VSIX) que lista **únicamente**:

- Skills globales y locales de Opencode.
- Archivos de steering de un solo fichero en el proyecto (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `CURSOR.md`, `KIRO.md`, `.cursorrules` y `.github/copilot-instructions.md`) cuando existan y tengan contenido; en global solo `AGENTS.md`.
- Comandos de `.opencode/commands` (y del directorio legado `command`), de la configuración de Opencode y los integrados de OpenCode (`/init`, `/review`).
- Servidores MCP declarados en la configuración de Opencode.
- Providers y reglas de permisos de la configuración de Opencode.

No lista agentes/subagentes, plugins ni otros recursos de Opencode.

## Alcance funcional

- Skills globales: `~/.config/opencode/skills` y rutas de compatibilidad `~/.claude/skills` y `~/.agents/skills`.
- Skills locales: `.opencode/skills` desde cada carpeta del workspace hacia la raíz, más compatibilidad `.claude/skills` y `.agents/skills`.
- Soportar las dos formas de skill: `<source>/<id>.md` y `<source>/.../<id>/SKILL.md`.
- El ID se deriva de la ruta (case-sensitive). `name` y `description` del frontmatter son solo presentación.
- Ante IDs duplicados, respetar la precedencia de Opencode: la fuente registrada después gana.
- Mostrar `AGENTS.md` global (`~/.config/opencode/AGENTS.md`) y de proyecto (desde el workspace hacia arriba) **solo si existe y tiene contenido**.
- Servidores MCP: leer `mcp.servers` de `~/.config/opencode/opencode.json(c)`, del `opencode.json(c)` del workspace y de `.opencode/opencode.json(c)`.
- Providers: leer `providers` de los mismos archivos, fusionando por id y modelo como Opencode (campos no definidos se heredan del archivo de menor precedencia).
- Permisos: leer `permissions` de los mismos archivos y listarlas en orden de precedencia; no se reordenan porque gana la última regla que coincide.
- Comandos: leer `.opencode/commands` y el directorio legado `.opencode/command` (globales y de proyecto) y las secciones `commands` y `command` de la configuración. Solo archivos `.md`; las rutas anidadas forman el nombre con `/`. La configuración más próxima gana y los archivos de comando prevalecen sobre la configuración del mismo directorio. También se listan los comandos integrados de OpenCode (`/init`, `/review`), que no proceden de disco; un personalizado con el mismo nombre los sustituye y el integrado se omite.
- Soportar JSONC (comentarios y comas finales) y mostrar servidores `local` y `remote`, incluido `disabled`.
- Solo lectura: nunca ejecutar skills ni sus scripts.

## Fuera de alcance (MVP)

- Agentes/subagentes, plugins y los directorios de reglas múltiples (`.cursor/rules/`, `.kiro/steering/`, `.windsurf/rules/`).
- Editar skills o `AGENTS.md` desde la extensión.
- Telemetría y llamadas de red.

## UI

- Siete vistas propias en la Activity Bar: `OPENCODE`, `SKILLS`, `AGENT STEERING`, `MCP SERVERS`, `COMMANDS`, `PROVIDERS` y `PERMISSIONS`. Las vistas que arrancan cerradas (`COMMANDS`, `PROVIDERS` y `PERMISSIONS`, con `visibility: "collapsed"`) van siempre después de `MCP SERVERS` para no alargar el panel.
- Dentro de cada vista, subgrupos `Workspace` y `Global`, en ese orden. En `COMMANDS` hay además un tercer subgrupo `Core` para los comandos integrados de OpenCode. Las filas de scope no llevan icono: solo la flecha del desplegable. Un subgrupo sin elementos no se muestra. En `AGENT STEERING`, la etiqueta de origen solo se muestra cuando el `AGENTS.md` está en un directorio superior al workspace (ruta relativa); en la raíz y en el global se omite por redundante.
- Los nodos de skill abren su archivo (`SKILL.md` o `<id>.md`); los de `AGENTS.md`, los comandos personalizados de `COMMANDS` y MCP abren el archivo correspondiente. Los comandos del grupo `Core` no tienen archivo y no abren nada.
- En los nodos de skill, la descripción del frontmatter se muestra a la derecha; se trunca con `…` a 80 caracteres y se omite si falta o repite el nombre. El texto completo queda en el tooltip.
- La vista `COMMANDS` muestra cada comando como `/nombre` (con `/` en las rutas anidadas) y la descripción a la derecha; el tooltip incluye agente, modelo, ejecución como subagente y archivo. Los comandos se ordenan por nombre. Los del grupo `Core` muestran su descripción integrada y un tooltip de origen sin archivo; si existe un personalizado con el mismo nombre, el integrado se omite.
- La vista `MCP SERVERS` muestra el tipo (`local`/`remote`) a la derecha y el comando o URL en el tooltip.
- La vista `PROVIDERS` muestra cada provider por su id, con el nombre y el número de modelos a la derecha; el provider se despliega en sus modelos (nombre o id, `modelID` y estado) y el tooltip incluye paquete, `baseURL`, modelos y archivo. Los providers se ordenan por nombre.
- La vista `PERMISSIONS` muestra cada regla como `action` con `resource · effect` a la derecha, sin reordenar, e icono `pass`/`error`/`question` según `allow`/`deny`/`ask`. El tooltip indica la posición y que gana la última regla que coincide.
- Los nodos de `PROVIDERS` y `PERMISSIONS` abren el archivo de configuración; sus errores o avisos de forma se muestran como nodos en la propia vista, sin duplicar diagnósticos.
- Botón `Open MCP Config` en la barra de `MCP SERVERS`: abre el archivo de configuración existente de mayor precedencia y lo crea con `mcp.servers` vacío si no existe.
- Acciones de contexto en los servidores MCP: habilitar o deshabilitar (`disabled`) y eliminar con confirmación. La barra de título añade *Deshabilitar todos* y *Habilitar todos*, y cada fila lleva un icono en línea para habilitar o deshabilitar ese servidor.
- Los archivos de configuración MCP inválidos se muestran como nodos de error o aviso dentro de su scope, con el mensaje y acceso directo al archivo.
- La vista `OPENCODE` es una webview con dos botones anchos al estilo Kiro para Abrir/Reanudar, y los mismos iconos van en la barra del editor. Abrir reutiliza la terminal llamada `opencode` o crea una en el área del editor (`ViewColumn.Beside`) y ejecuta `opencode`; Reanudar abre una terminal nueva con `opencode --continue`.
- `Ctrl+Alt+K` inserta `@ruta` del archivo o de la selección en la terminal activa `opencode`: `@ruta#linea` para una línea y `@ruta#inicio-fin` para un rango. No añade salto de línea.
- `Ctrl+Escape` abre Opencode (reutiliza la terminal) y `Ctrl+Shift+Escape` crea una terminal nueva.
- `Reanudar última sesión` abre una terminal nueva `opencode` con `opencode --continue`.
- Botón `+` en `SKILLS`: crea `.opencode/skills/<id>/SKILL.md` o `~/.config/opencode/skills/<id>/SKILL.md` desde plantilla, pidiendo id, nombre y descripción.
- Botón `+` en `AGENT STEERING`: crea `AGENTS.md` en la raíz del workspace o en `~/.config/opencode/` con la plantilla elegida: `Base`, `Producto`, `Tecnología`, `Estructura` o `Completa`.
- Barra de estado con los conteos de skills, `AGENTS.md` y MCP en el texto, y comandos, providers y reglas de permisos en el tooltip; al pulsarla se abre un menú rápido con las acciones principales.
- El tooltip de la barra de estado muestra el modelo (`model`) y el agente (`default_agent`) por defecto, y el menú rápido permite consultarlos.
- Filtro compartido por las vistas de árbol (skills, steering, comandos, MCP, providers y permisos); el orden por nombre, ruta o fecha solo aplica a skills.
- Favoritos por skill, persistentes y ordenados antes que el resto.
- Acciones de contexto en los nodos: revelar en el explorador, copiar ID, copiar ruta, y habilitar, deshabilitar o eliminar servidores MCP.
- Diagnósticos en el panel de problemas: IDs duplicados, frontmatter sin cerrar, JSON inválido, `mcp.servers` inválido y `AGENTS.md` vacío.
- Comando de refresco (`Refrescar skills`) solo en la barra de título de `SKILLS`.
- Las vistas se actualizan al crear/eliminar/modificar archivos y al cambiar de workspace.
- UI en español en frases y mensajes; nombres de vistas, del contenedor y términos oficiales de VS Code/Opencode (`Open MCP Config`, `Workspace`/`Global` y valores de configuración) en inglés; código y nombres de archivos en inglés.
- Los nombres de las pestañas y vistas van en mayúsculas, salvo indicación explícita de lo contrario.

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
- `src/commands.ts`: descubrimiento de comandos personalizados desde `.opencode/commands` (y `command`) y desde `commands`/`command` en la configuración, más la lista fija `CORE_COMMANDS` de comandos integrados.
- `src/frontmatter.ts`: parser mínimo del frontmatter, con soporte para valores inline, mapas anidados y block scalars (`>`/`|`).
- `src/types.ts`: tipos compartidos.
- `media/icon.svg`: icono monocromo de la Activity Bar.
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
- Las vistas `SKILLS`, `AGENT STEERING`, `COMMANDS`, `MCP SERVERS`, `PROVIDERS` y `PERMISSIONS` comparten un único `SkillsModelStore`; si no hay datos muestran un mensaje en la vista.
- VS Code no permite botones en la cabecera del contenedor, botones sueltos sobre el panel ni fijar una vista expandida; los botones anchos estilo Kiro solo se pueden dibujar en una webview. Por eso la vista `OPENCODE` es una webview con Abrir/Reanudar dentro y esos iconos van en la barra del editor. Su registro va con `try/catch` para tolerar reinicios del Extension Host posteriores a una actualización. Los botones usan variables de tema neutras (`input.background`/`input.border`, hover con `list.hoverBackground`) en vez de las de botón, porque el tema de Antigravity tiñe el botón secundario de amarillo. Los botones miden el 90% del ancho de la vista, centrados y con altura fija uniforme de 34px.
- El título del contenedor en la Activity Bar es `Opencode Visualizer`, igual que el `displayName`, para que la marca coincida en toda la interfaz. No se usa `Opencode` a secas (podría confundirse con la extensión oficial `sst-dev.opencode`) ni `Opencode Skills` (la extensión ya cubre más que skills).
- Los nodos `AGENTS.md` usan el codicon `file` (documento con la esquina doblada), igual que su conteo en la barra de estado.
- `AGENT STEERING` lista ficheros de steering de un solo fichero de varias herramientas (AGENTS/CLAUDE/GEMINI/CURSOR/KIRO/.cursorrules/copilot-instructions); los sistemas de reglas múltiples por carpetas quedan fuera para no inundar la vista. En global solo se lista `AGENTS.md`, como hasta ahora. Los nombres visibles omiten la extensión `.md` en ambos scopes.
- Los nodos de servidor MCP usan el codicon `mcp`, igual que su conteo en la barra de estado.
- El filtro y el criterio de orden viven en `SkillsModelStore`; el filtro aplica a todas las vistas de árbol y el orden por nombre/ruta/fecha solo a skills. Los favoritos se guardan en `globalState` con la clave `opencodeVisualizer.favorites` usando la ruta del archivo de la skill.
- Los diagnósticos se publican con `vscode.languages.createDiagnosticCollection`: error para JSON inválido, warning para IDs duplicados o frontmatter inválido e info para `AGENTS.md` vacío.
- No se declaran `activationEvents`: VS Code los genera automáticamente desde `contributes` (vistas y comandos).
- El manifiesto declara `icon: media/icon.png` (PNG 128x128).
- Cada entrada de `contributes.views` declara `icon` (el esquema de VS Code lo exige junto a `id` y `name`).
- `COMMANDS`, `PROVIDERS` y `PERMISSIONS` arrancan con `visibility: "collapsed"` para que el panel no se alargue; VS Code recuerda el estado si el usuario las abre.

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
