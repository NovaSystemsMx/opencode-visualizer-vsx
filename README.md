# OpenCode Skill Visualizer

Extensión para VS Code y forks compatibles con VSIX que lista las skills globales y locales de OpenCode, además de los archivos `AGENTS.md` con contenido.

## Características

- Vista propia en la Activity Bar con tres grupos:
  - `Global`: skills de `~/.config/opencode/skills` y rutas de compatibilidad.
  - `Local`: skills de `.opencode/skills` del workspace y sus directorios superiores.
  - `AGENTS.md`: archivo global y archivos de proyecto que existan y no estén vacíos.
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

Para depurar, abre el proyecto en VS Code y ejecuta `Run Extension` (F5).

## Empaquetado

```bash
npm run package
npx vsce package
```

El VSIX resultante se puede instalar en VS Code, VSCodium, Cursor, Windsurf y otros forks que acepten extensiones en ese formato.
