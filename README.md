# OpenCode Visualizer

Extensión para VS Code y forks compatibles con VSIX que lista las skills globales y locales de OpenCode, además de los archivos `AGENTS.md` con contenido.

Nombre oficial del proyecto y del repositorio: `opencode-visualizer-vsx`.

## Características

- Panel propio en la Activity Bar con dos vistas:
  - `Skills`: dividida en `Workspace` y `Global`.
  - `AGENTS.md`: dividida en `Workspace` y `Global`.
- Skills globales de `~/.config/opencode/skills` y rutas de compatibilidad.
- Skills locales de `.opencode/skills` del workspace y sus directorios superiores.
- Archivos `AGENTS.md` globales y de proyecto que existan y no estén vacíos.
- Soporta skills planas (`skills/<id>.md`) y en directorio (`skills/<id>/SKILL.md`).
- Muestra el `name` y `description` del frontmatter; el ID se deriva de la ruta.
- Aplica la precedencia de OpenCode cuando hay IDs duplicados.
- Refresco automático al crear, modificar o eliminar archivos relevantes.
- Solo lectura: no ejecuta skills ni scripts.

## Rutas incluidas

| Ámbito | Rutas |
| --- | --- |
| Global | `~/.config/opencode/skills`, `~/.claude/skills`, `~/.agents/skills` |
| Local | `.opencode/skills`, `.claude/skills`, `.agents/skills` desde el workspace hacia la raíz |
| Instrucciones | `~/.config/opencode/AGENTS.md` y `AGENTS.md` desde el workspace hacia la raíz |

Las rutas de compatibilidad se pueden desactivar con `opencodeSkillVisualizer.includeCompatibilitySkills`.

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
