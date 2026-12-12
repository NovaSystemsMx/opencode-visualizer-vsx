# Opencode Visualizer

> Panel de VS Code para ver, entender y crear todo lo que define el comportamiento de OpenCode: skills, instrucciones, agentes, comandos, specs, hooks, servidores MCP, modelos y permisos. Sin abrir archivos a ciegas y sin salir del editor.

La extensión convierte la configuración dispersa de OpenCode en un panel navegable. Abre una sola vez la Activity Bar y sabes qué skills tiene tu agente, qué instrucciones se están aplicando, con qué agentes y modelos cuenta, qué comandos puede ejecutar y qué herramientas y permisos tiene disponibles. También permite crear recursos desde plantillas para no empezar con un archivo vacío.

Funciona en VS Code y en cualquier fork que acepte VSIX (VSCodium, Cursor, Windsurf, Kiro).

## Qué problema resuelve

En un proyecto con agentes, la configuración efectiva no está en un único sitio: hay archivos globales, archivos del proyecto, directorios de compatibilidad y bloques dentro de la configuración de OpenCode. Cuando algo no se comporta como esperas, la pregunta siempre es la misma: qué está activo, de dónde sale y qué gana cuando hay duplicados.

La extensión responde a esa pregunta con un inventario en vivo y muestra la precedencia real de OpenCode en lugar de una versión simplificada. Todo es de solo lectura: no ejecuta skills, agentes ni scripts. La única ejecución posible son los hooks de comando, y es opt-in.

## Instalación

Descarga el VSIX desde la página de releases del repositorio y instálalo con:

```bash
code --install-extension opencode-visualizer-vsx-x.y.z.vsix
```

En forks de VS Code, usa su propio comando de instalación de VSIX o el menú de extensiones.

## Un panel, dos contenedores

La Activity Bar añade dos iconos:

| Contenedor | Vistas | Para qué |
| --- | --- | --- |
| `Opencode Visualizer` | `OPENCODE`, `SKILLS`, `AGENTS`, `AGENT STEERING`, `MCP SERVERS` | Lo que usa el agente mientras trabaja |
| `Opencode Integrations` | `COMMANDS`, `HOOKS`, `SPECS`, `PROVIDERS`, `PERMISSIONS` | Lo que extiende o limita al agente |

Las vistas de integraciones arrancan cerradas, igual que `OPENCODE`, para que el panel no se alargue. Los subgrupos aparecen solo si tienen contenido.

## Vistas principales

### `OPENCODE`

Abre OpenCode en el editor o reanuda la última sesión, sin escribir comandos. Abrir reutiliza la terminal existente de OpenCode o crea una al lado del editor; Reanudar arranca una sesión nueva con el contexto de la anterior.

Los dos botones están dentro de la vista, en su barra de título y en la barra del editor, así que siempre tienes el acceso a un clic.

### `SKILLS`

Lista las skills que OpenCode puede cargar, separadas por ámbito:

- `Workspace`: las del proyecto y sus carpetas superiores.
- `Global`: las de tu perfil.
- `Core`: las que OpenCode trae de serie (`opencode` y `report`).

Cada fila muestra el nombre y la descripción de la skill; el tooltip añade el ID y el archivo. Se admiten las dos formas habituales, un archivo suelto o una carpeta con su `SKILL.md`, y también los directorios de compatibilidad de otras herramientas. Cuando dos skills comparten ID se respeta la precedencia de OpenCode: la fuente que se registra después gana, y la descripción visible corresponde a la que realmente se va a cargar.

Una skill del proyecto con el mismo ID que una integrada la sustituye, así que la integrada deja de mostrarse en `Core`: es exactamente lo que hará OpenCode.

### `AGENTS`

Muestra los agentes personalizados con su descripción, y en el tooltip el modo (`primary`, `subagent` o `all`), el modelo, la visibilidad, el estado y el archivo. Los agentes deshabilitados se distinguen a simple vista.

El grupo `Core` lista los agentes integrados de OpenCode (`build`, `plan`, `general` y `explore`). Aquí hay una diferencia importante frente a skills y comandos: una definición con el mismo ID no sustituye al agente integrado, se fusiona con él. Por eso el agente personalizado sigue apareciendo en su ámbito y el tooltip de `Core` indica en qué archivo o configuración se está personalizando.

### `AGENT STEERING`

Reúne los archivos que dan contexto permanente al agente: `AGENTS.md` y sus equivalentes de otras herramientas, más el steering de Kiro. Solo se listan los que existen y tienen contenido, y la vista te dice si están en el proyecto, por encima de él o en tu perfil.

Admite el frontmatter de Kiro para controlar cuándo se aplica cada archivo:

- `always`: se incluye siempre.
- `fileMatch`: solo cuando la ruta coincide con el patrón.
- `manual`: solo de forma explícita.
- `auto`: OpenCode decide según la tarea.

El modo se muestra en la fila cuando no es `always`, así que se ve de un vistazo qué instrucciones están condicionadas y a qué archivos afectan.

### `MCP SERVERS`

Lista los servidores MCP declarados en la configuración, con su tipo (`local` o `remote`), su comando o URL y su estado, incluidos los deshabilitados. Desde el propio árbol puedes habilitar o deshabilitar un servidor, hacerlo con todos a la vez o eliminarlo con confirmación; los cambios se escriben respetando el formato del archivo, comentarios incluidos.

El botón `Open MCP Config` abre la configuración existente de mayor precedencia o crea una con la estructura mínima si todavía no hay ninguna. Si el archivo tiene JSON inválido o una entrada mal formada, lo verás como un aviso dentro de la vista con acceso directo al archivo.

## Vistas de integraciones

### `COMMANDS`

Comandos disponibles como `/nombre`, con su descripción y, en el tooltip, el agente, el modelo y si se ejecutan como subagente. Se leen tanto de archivos de comando como de la configuración, y las rutas anidadas se convierten en nombres con `/`.

El grupo `Core` muestra los comandos integrados (`/init` y `/review`). Si creas uno con el mismo nombre, el integrado desaparece de la lista porque ya no es el que se ejecuta.

### `HOOKS`

Hooks compatibles con Kiro, con su trigger, matcher, comando o prompt y estado. La extensión puede ejecutar los hooks de comando cuando guardas, creas o eliminas archivos y cuando cambia el commit de `HEAD`.

La ejecución está desactivada por defecto. Se activa con `opencodeVisualizer.enableHooks`, se lanza en la raíz del workspace con las variables de contexto del hook y respeta su timeout. Los hooks con triggers que VS Code no expone, o con acciones de agente, se listan y explican pero no se ejecutan: necesitan la sesión de OpenCode.

### `SPECS`

Especificaciones como carpetas con `requirements.md`, `design.md` y `tasks.md`. Al abrir un spec se despliega su contenido y cada archivo se abre con un clic; el spec completo se puede revelar en el explorador.

El botón `+` pide ID y título y genera la estructura desde plantilla sin sobrescribir nada. Es la forma rápida de pasar de una idea a un spec que el agente pueda seguir.

### `PROVIDERS`

Proveedores de modelos con sus modelos desplegables, el paquete y el endpoint en el tooltip. Los bloques repartidos en varios archivos se fusionan como lo hace OpenCode: el proveedor hereda los campos que no redefine y cada modelo se completa campo a campo.

### `PERMISSIONS`

Reglas de permisos en el orden real en que se aplican, con el efecto visible en cada fila: permitir, denegar o preguntar. El orden importa y la vista no lo altera, porque la última regla que coincide es la que manda.

## Crear recursos sin empezar de cero

- `+` en `SKILLS`: crea una skill con su `SKILL.md`, pidiendo ID, nombre y descripción.
- `+` en `AGENT STEERING`: crea `AGENTS.md` con plantillas de `Base`, `Producto`, `Tecnología`, `Estructura` o `Completa`, y pregunta el modo de inclusión.
- `+` en `SPECS`: crea un spec con sus tres documentos.

Las plantillas se generan en el proyecto o en tu perfil. Si el recurso ya existe, no se sobrescribe: se avisa y se abre el existente.

## Trabajo diario

- Barra de estado con el número de skills, archivos de instrucciones, agentes y servidores MCP. Su tooltip añade el resto de recursos y el modelo y agente por defecto; al pulsarla se abre un menú rápido con las acciones principales.
- Filtro compartido en todas las vistas de árbol, con limpieza en un clic.
- Orden de skills por nombre, ruta o fecha, y favoritos persistentes que siempre quedan arriba.
- Acciones por nodo: revelar en el explorador, copiar ID y copiar ruta.
- Diagnósticos en el panel Problemas para IDs duplicados, frontmatter inválido, configuración con JSON inválido y archivos de instrucciones vacíos.
- Refresco automático al crear, modificar o eliminar archivos relevantes.

## Terminal y atajos

- `Ctrl+Alt+K` inserta en la terminal activa de OpenCode una referencia al archivo o a la selección, con número de línea o rango, sin enviar el mensaje.
- `Ctrl+Escape` abre OpenCode reutilizando la terminal; `Ctrl+Shift+Escape` crea una terminal nueva.
- `Reanudar última sesión` abre una terminal nueva con el contexto de la sesión anterior.

## De dónde lee

| Qué | Ubicaciones |
| --- | --- |
| Skills | `~/.config/opencode/skills`, `.opencode/skills` del proyecto y sus carpetas superiores, más los directorios de compatibilidad `.claude/skills` y `.agents/skills` |
| Instrucciones | `AGENTS.md` y equivalentes de otras herramientas en el proyecto y sus carpetas superiores, `AGENTS.md` global y el steering de Kiro |
| Agentes | `.opencode/agents` y su directorio legado, en global y en el proyecto, más la sección de agentes de la configuración |
| Comandos | `.opencode/commands` y su directorio legado, en global y en el proyecto, más la sección de comandos de la configuración |
| Hooks | `.kiro/hooks` en el proyecto y sus carpetas superiores, y en el perfil |
| Specs | `.opencode/specs` y, opcionalmente, `.kiro/specs` |
| MCP, modelos y permisos | La configuración de OpenCode, en global y en el proyecto |

La configuración se busca en `opencode.json` y `opencode.jsonc`, y se admite JSONC. El ámbito de compatibilidad se puede ajustar: las rutas de compatibilidad de skills, el steering de Kiro y los specs de Kiro tienen su propio ajuste.

## Ajustes

| Ajuste | Por defecto | Efecto |
| --- | --- | --- |
| `opencodeVisualizer.includeCompatibilitySkills` | `true` | Incluye las skills de los directorios de compatibilidad. |
| `opencodeVisualizer.includeKiroSteering` | `true` | Incluye el steering de Kiro. |
| `opencodeVisualizer.includeKiroSpecs` | `true` | Incluye los specs de Kiro. |
| `opencodeVisualizer.enableHooks` | `false` | Ejecuta los hooks de comando desde VS Code. |

## Límites conocidos

- Es de solo lectura: no edita skills, agentes, instrucciones ni specs más allá de las plantillas de creación, y nunca ejecuta skills ni agentes.
- Los hooks solo se ejecutan si los activas, y únicamente para eventos que VS Code puede observar.
- Los recursos integrados de OpenCode se listan a partir de una lista mantenida con la extensión, porque el CLI no los expone.
- No hay telemetría ni llamadas de red.

## Desarrollo

```bash
npm install
npm run compile
```

Abre el proyecto en VS Code y ejecuta `Run Extension` (F5) para probar los cambios. El empaquetado y el versionado se gestionan con los scripts del proyecto y el flujo de releases del repositorio.
