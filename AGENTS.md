# AGENTS.md

> Reglas y contexto del proyecto. Se completan conforme avanza el desarrollo.

## Proyecto

Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.

Extensión para VS Code y sus forks (cualquier editor que acepte el formato VSIX) que lista **únicamente**:

- Skills globales y locales de OpenCode.
- Archivos `AGENTS.md` (global y de proyecto) cuando existan y tengan contenido.

No lista agentes/subagentes, comandos, plugins, MCP ni otros recursos de OpenCode.

## Alcance funcional

- Skills globales: `~/.config/opencode/skills` y rutas de compatibilidad `~/.claude/skills` y `~/.agents/skills`.
- Skills locales: `.opencode/skills` desde cada carpeta del workspace hacia la raíz, más compatibilidad `.claude/skills` y `.agents/skills`.
- Soportar las dos formas de skill: `<source>/<id>.md` y `<source>/.../<id>/SKILL.md`.
- El ID se deriva de la ruta (case-sensitive). `name` y `description` del frontmatter son solo presentación.
- Ante IDs duplicados, respetar la precedencia de OpenCode: la fuente registrada después gana.
- Mostrar `AGENTS.md` global (`~/.config/opencode/AGENTS.md`) y de proyecto (desde el workspace hacia arriba) **solo si existe y tiene contenido**.
- Solo lectura: nunca ejecutar skills ni sus scripts.

## Fuera de alcance (MVP)

- Agentes/subagentes, comandos, plugins, MCP y el fallback a `CLAUDE.md`.
- Editar skills o `AGENTS.md` desde la extensión.
- Telemetría y llamadas de red.

## UI

- Dos vistas propias en la Activity Bar: `SKILLS` y `AGENT STEERING`.
- Dentro de cada vista, subgrupos `Workspace` y `Global`, en ese orden.
- Los nodos de skill abren su archivo (`SKILL.md` o `<id>.md`); los de `AGENTS.md` abren el archivo.
- En los nodos de skill, la descripción del frontmatter se muestra a la derecha; se trunca con `…` a 80 caracteres y se omite si falta o repite el nombre. El texto completo queda en el tooltip.
- Comando de refresco en la barra de título de ambas vistas.
- Las vistas se actualizan al crear/eliminar/modificar archivos y al cambiar de workspace.
- UI en español; código y nombres de archivos en inglés.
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

- `src/extension.ts`: activación, comandos, watchers y refresco.
- `src/discovery.ts`: rutas, escaneo, precedencia y descubrimiento de `AGENTS.md`.
- `src/tree.ts`: almacén del modelo, TreeDataProvider por vista y nodos.
- `src/frontmatter.ts`: parser mínimo del frontmatter, con soporte para valores inline, mapas anidados y block scalars (`>`/`|`).
- `src/types.ts`: tipos compartidos.
- `media/icon.svg`: icono monocromo de la Activity Bar.
- `media/extension-icon.svg`: fuente vectorial del icono de la extensión.
- `media/icon.png`: icono 128x128 declarado en el manifiesto.
- `dist/extension.js`: bundle generado; no editar a mano.
- `CHANGELOG.md`: historial de cambios del proyecto.
- `scripts/release.js`: versiona `[Unreleased]` y actualiza los archivos de versión al empaquetar.

## Decisiones

- Identificador de la extensión: `NovaSystemsMx.opencode-visualizer-vsx`.
- Ajuste `opencodeVisualizer.includeCompatibilitySkills` (por defecto `true`).
- Los `AGENTS.md` de proyecto se buscan del workspace hacia arriba y se corta en el home; fuera del home solo se revisa el workspace.
- El comando interno `opencodeVisualizer.openFile` abre los nodos; `opencodeVisualizer.refresh` refresca ambas vistas.
- `engines.vscode` fijado en `^1.85.0` y `@types/vscode` en `1.85.0` para no depender de APIs nuevas.
- Bundle con target `node18` y `vscode` como external.
- Las vistas `SKILLS` y `AGENT STEERING` comparten un único `SkillsModelStore`; si no hay datos muestran un mensaje en la vista.
- No se declaran `activationEvents`: VS Code los genera automáticamente desde `contributes` (vistas y comandos).
- El manifiesto declara `icon: media/icon.png` (PNG 128x128).
- Cada entrada de `contributes.views` declara `icon` (el esquema de VS Code lo exige junto a `id` y `name`).

## Versionado

- La versión vive en `package.json` y se replica en `package-lock.json`.
- Todo cambio significativo se documenta en `[Unreleased]` con formato Keep a Changelog.
- `npm run package` ejecuta `scripts/release.js`: si `[Unreleased]` tiene contenido, sube la versión patch, actualiza los archivos de versión y mueve los cambios a `## [x.y.z] - fecha`.
- `npm run package:minor` y `npm run package:major` permiten saltos de versión; `RELEASE_VERSION=x.y.z npm run package` fija una versión exacta.
- `npm run compile` es solo para desarrollo y no versiona, para no generar una versión en cada F5.
- `vsce package` ejecuta el mismo flujo mediante `vscode:prepublish`; si `[Unreleased]` ya está vacío, no vuelve a subir la versión.

## Flujo de trabajo

- Actualizar `AGENTS.md` cuando se tomen decisiones nuevas (rutas, alcance, UI, dependencias).
- Mantener `CHANGELOG.md` con formato Keep a Changelog: todo cambio significativo se registra bajo `[Unreleased]`; al empaquetar una versión, se mueve a la versión correspondiente con su fecha.
- Antes de cerrar un cambio: typecheck, build y prueba manual de la vista.
