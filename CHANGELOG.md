# Changelog

Todos los cambios significativos de esta extensión se documentan en este archivo.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Cambiado

- Pestañas de la extensión renombradas a `SKILLS` y `AGENT STEERING`.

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
