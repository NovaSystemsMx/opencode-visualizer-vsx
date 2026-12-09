# TODO

Backlog de ideas para que `opencode-visualizer-vsx` sea la extensión no oficial de OpenCode con la ergonomía de Kiro. La lista se vacía a medida que se implementa cada punto.

## Convenciones

- `[ ]` pendiente, `[x]` hecho.
- Tamaño: `S` (una tarde), `M` (un día), `L` (varios días).
- Al completar un punto: marcarlo aquí, registrar el cambio en `CHANGELOG.md` bajo `[Unreleased]` y empaquetar solo cuando se pida.
- No se commitea ni se publica sin pedido explícito.

## Estado actual

- [x] Vista `SKILLS` con subgrupos `Workspace` y `Global`.
- [x] Vista `AGENT STEERING` con los `AGENTS.md` con contenido.
- [x] Vista `MCP SERVERS` con lectura de `mcp.servers` en `opencode.json(c)`.
- [x] Botón `Open MCP Config` con creación del archivo si no existe.
- [x] Asistente `Añadir servidor MCP` para servidores `local` o `remote`.
- [x] Botón `Abrir OpenCode` en las vistas y en la barra del editor, con terminal en `ViewColumn.Beside`.
- [x] Barra de estado, filtro, orden, favoritos, acciones de contexto y diagnósticos.

## Prioridad alta

### Paridad con la extensión oficial

- [x] Insertar `@ruta` del archivo activo o de la selección en la terminal de OpenCode (`S`). Equivale a `addFilepathToTerminal` de `sst-dev.opencode`.
  - Formato `@ruta#linea` para una línea y `@ruta#inicio-fin` para un rango.
  - Atajo `Ctrl+Alt+K`.
  - Solo cuando la terminal activa se llama `opencode`.
- [x] Atajo `Ctrl+Escape` para abrir OpenCode (`S`).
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

- [x] Asistente `Add MCP Server` (`M`).
  - Tipo `local` o `remote`, nombre, comando o URL, variables de entorno o headers opcionales.
  - Escribe en el archivo de configuración existente de mayor precedencia y usa el `opencode.json` del scope si no hay ninguno.
  - Conserva comentarios y comas finales cuando existe `mcp.servers`; si no, reescribe el JSON y avisa.
  - No sobrescribe un servidor con el mismo nombre.
- [x] Activar y desactivar con `disabled: true` desde el árbol (`M`).
- [x] Eliminar un servidor desde el árbol (`M`).
- [x] Mostrar errores de configuración por archivo en el árbol (`S`).
  - Un nodo con icono de error o warning por cada problema, dentro del scope correspondiente.
  - La etiqueta es el nombre del archivo, la descripción el mensaje y el tooltip la ruta completa.
  - Al pulsarlo se abre el archivo; también aparecen en el panel Problemas.

## Vistas nuevas

- [ ] `COMMANDS`: comandos de `.opencode/command/*.md` y los del `opencode.json` (`M`).
- [ ] `AGENTS`: subagentes de `.opencode/agent/*.md` (`M`).
- [ ] `PROVIDERS` o `PERMISSIONS`: lectura de `opencode.json` (`L`).

## Productividad

- [x] Barra de estado con conteos y acceso rápido (`S`).
  - Skills, `AGENTS.md` y MCP; clic para abrir un menú rápido.
- [x] Diagnósticos: IDs de skill duplicados, frontmatter inválido, JSON inválido y `AGENTS.md` vacío (`M`).
  - Se publican en el panel Problemas mediante `DiagnosticCollection`.
- [x] Acciones de contexto: revelar en el explorador, copiar ID y copiar ruta (`S`).
- [x] Filtro, orden por nombre/ruta/fecha y favoritos (`M`).
  - Filtro compartido por las tres vistas; favoritos persistidos en el estado global.

## Kiro-like

- [ ] Modos de inclusión de steering (`always`, `fileMatch`, `manual`) con indicador en la fila (`M`).
  - Requiere definir si se adopta metadata propia en `AGENTS.md` o el formato de Kiro.
- [ ] Hooks por evento (guardar, commit) (`L`).
  - OpenCode no trae hooks nativos; habría que mapearlos a eventos de VS Code.
- [ ] Specs (`requirements`/`design`/`tasks`) (`L`).
  - Se aleja del propósito actual; validar antes de empezar.

## Sesiones

- [x] Reanudar la última sesión de OpenCode desde un botón (`M`).
  - Verificado que el CLI ofrece `--continue` / `-c`.
  - Abre una terminal nueva `opencode` con `opencode --continue` y `OPENCODE_CALLER=vscode`.
- [x] Mostrar el modelo o agente por defecto leyendo el `opencode.json` (`S`).
  - Lee `model` y `default_agent` con la misma precedencia de configuración que MCP.
  - Aparece en el tooltip de la barra de estado y en el menú rápido.

## Fuera de alcance por ahora

- Chat propio dentro de la extensión.
- Indexado del código o embeddings.
- Telemetría y llamadas de red.
