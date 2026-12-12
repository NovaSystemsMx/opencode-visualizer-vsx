# TODO

Backlog de ideas para que `opencode-visualizer-vsx` sea la extensión no oficial de Opencode con la ergonomía de Kiro. La lista se vacía a medida que se implementa cada punto.

## Convenciones

- `[ ]` pendiente, `[x]` hecho.
- Tamaño: `S` (una tarde), `M` (un día), `L` (varios días).
- Al completar un punto: marcarlo aquí, registrar el cambio en `CHANGELOG.md` bajo `[Unreleased]` y empaquetar solo cuando se pida.
- No se commitea ni se publica sin pedido explícito.

## Estado actual

- [x] Vista `SKILLS` con subgrupos `Workspace`, `Global` y `Core`.
- [x] Vista `AGENT STEERING` con los archivos de steering con contenido.
- [x] Vista `MCP SERVERS` con lectura de `mcp.servers` en `opencode.json(c)`.
- [x] Botón `Open MCP Config` con creación del archivo si no existe.
- [x] Botón `Abrir Opencode` en las vistas y en la barra del editor, con terminal en `ViewColumn.Beside`.
- [x] Barra de estado, filtro, orden, favoritos, acciones de contexto y diagnósticos.
- [x] Vistas `PROVIDERS` y `PERMISSIONS` sobre la configuración de Opencode.
- [x] Vista `COMMANDS` con los comandos de `.opencode/commands`, de la configuración y los integrados del core.
- [x] Vista `AGENTS` con los agentes personalizados de `.opencode/agents` y la configuración.
- [x] Vista `HOOKS` con los hooks de Kiro y ejecución opt-in desde eventos de VS Code.
- [x] Vista `SPECS` con creación desde plantilla y lectura de `.opencode/specs` y `.kiro/specs`.
- [x] Modos de inclusión de steering con el frontmatter de Kiro.
- [x] Dos contenedores en la Activity Bar: `Opencode Visualizer` para recursos y `Opencode Integrations` para comandos, hooks, specs, providers y permisos.

## Prioridad alta

### Paridad con la extensión oficial

- [x] Insertar `@ruta` del archivo activo o de la selección en la terminal de Opencode (`S`). Equivale a `addFilepathToTerminal` de `sst-dev.opencode`.
  - Formato `@ruta#linea` para una línea y `@ruta#inicio-fin` para un rango.
  - Atajo `Ctrl+Alt+K`.
  - Solo cuando la terminal activa se llama `opencode`.
- [x] Atajo `Ctrl+Escape` para abrir Opencode (`S`).
- [x] Atajo `Ctrl+Shift+Escape` para terminal nueva (`S`).
- [x] Comando separado para abrir siempre una terminal nueva, sin reutilizar la existente (`S`).

### Plantillas de creación

- [x] Crear skill desde plantilla (`S`).
  - Elegir `Global` o `Workspace`.
  - Pedir id, `name` y `description`.
  - Crear `SKILL.md` en la ruta correcta y abrirlo.
- [x] Crear `AGENTS.md` global o de proyecto con plantilla mínima (`S`).
  - No sobrescribir si ya existe.
- [x] Plantillas tipo Kiro para steering: producto, tecnología y estructura (`M`).
  - Selector al crear `AGENTS.md`: `Base`, `Producto`, `Tecnología`, `Estructura` y `Completa`.
  - Se escriben como secciones de un único `AGENTS.md`; no se crean archivos `.kiro/steering`.

## MCP

- [x] Activar y desactivar con `disabled: true` desde el árbol (`M`).
- [x] Eliminar un servidor desde el árbol (`M`).
- [x] Mostrar errores de configuración por archivo en el árbol (`S`).
  - Un nodo con icono de error o warning por cada problema, dentro del scope correspondiente.
  - La etiqueta es el nombre del archivo, la descripción el mensaje y el tooltip la ruta completa.
  - Al pulsarlo se abre el archivo; también aparecen en el panel Problemas.

## Vistas nuevas

- [x] `COMMANDS`: comandos de `.opencode/commands/*.md` (y del directorio legado `command/`), los de `commands`/`command` en `opencode.json(c)` y los integrados del core en el grupo `Core` (`M`).
  - Nombres derivados de la ruta relativa sin `.md`, con `/` para rutas anidadas.
  - Muestra descripción, agente, modelo y ejecución como subagente en el tooltip; cada nodo personalizado abre el archivo.
  - Precedencia de Opencode: core, global, configuración directa del proyecto y por último `.opencode`; los archivos de comando ganan a la configuración del mismo directorio. Un personalizado `/init` o `/review` omite el integrado correspondiente.
- [x] `AGENTS`: agentes de `.opencode/agents` (y del directorio legado `agent`) y de la configuración (`M`).
  - El grupo `Core` lista los agentes integrados (`build`, `plan`, `general` y `explore`); una definición con el mismo ID se fusiona con ellos.
- [x] `PROVIDERS` y `PERMISSIONS`: lectura de `providers` y `permissions` de `opencode.json(c)` (`L`).
  - `PROVIDERS` muestra los providers por id con sus modelos desplegables, paquete y `baseURL` en el tooltip.
  - `PERMISSIONS` lista las reglas en orden de precedencia, sin reordenar, con `allow`/`deny`/`ask` visible.
  - Solo lectura; cada nodo abre el archivo de configuración. Los providers se fusionan como Opencode.

## Productividad

- [x] Barra de estado con conteos y acceso rápido (`S`).
  - Skills, `AGENTS.md` y MCP; clic para abrir un menú rápido.
- [x] Diagnósticos: IDs de skill duplicados, frontmatter inválido, JSON inválido y `AGENTS.md` vacío (`M`).
  - Se publican en el panel Problemas mediante `DiagnosticCollection`.
- [x] Acciones de contexto: revelar en el explorador, copiar ID y copiar ruta (`S`).
- [x] Filtro, orden por nombre/ruta/fecha y favoritos (`M`).
  - Filtro compartido por las vistas de árbol; favoritos persistidos en el estado global.

## Kiro-like

- [x] Modos de inclusión de steering (`always`, `fileMatch`, `manual`) con indicador en la fila (`M`).
  - Se adopta el frontmatter de Kiro (`inclusion`, `fileMatchPattern`) en los archivos de steering; `always` es el valor por defecto y se omite en la fila.
- [x] Hooks por evento (guardar, commit) (`L`).
  - Se leen de `.kiro/hooks` con el esquema de Kiro y se ejecutan solo acciones de comando en eventos de VS Code, con `opencodeVisualizer.enableHooks` activo.
- [x] Specs (`requirements`/`design`/`tasks`) (`L`).
  - Vista `SPECS` sobre `.opencode/specs` y `.kiro/specs`, con creación desde plantilla en `.opencode/specs`.

## Sesiones

- [x] Reanudar la última sesión de Opencode desde un botón (`M`).
  - Verificado que el CLI ofrece `--continue` / `-c`.
  - Abre una terminal nueva `opencode` con `opencode --continue` y `OPENCODE_CALLER=vscode`.
  - Los botones Abrir y Reanudar también están en la barra de título de la vista `OPENCODE` y en la barra del editor; la vista arranca cerrada.
- [x] Mostrar el modelo o agente por defecto leyendo el `opencode.json` (`S`).
  - Lee `model` y `default_agent` con la misma precedencia de configuración que MCP.
  - Aparece en el tooltip de la barra de estado y en el menú rápido.

## Fuera de alcance por ahora

- Chat propio dentro de la extensión.
- Indexado del código o embeddings.
- Telemetría y llamadas de red.
