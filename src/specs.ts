import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { Log } from './discovery';
import { getAncestorDirectories } from './discovery';
import type { ConfigIssue, McpScope, SpecEntry, SpecFileEntry, SpecFileKind } from './types';

export interface SpecsDiscoveryResult {
  specs: SpecEntry[];
  specIssues: ConfigIssue[];
}

export interface SpecsOptions {
  includeKiroSpecs: boolean;
}

const KNOWN_FILES: Array<{ kind: SpecFileKind; fileName: string }> = [
  { kind: 'requirements', fileName: 'requirements.md' },
  { kind: 'bugfix', fileName: 'bugfix.md' },
  { kind: 'design', fileName: 'design.md' },
  { kind: 'tasks', fileName: 'tasks.md' },
];

function specRoots(directory: string, includeKiroSpecs: boolean): string[] {
  const roots = [path.join(directory, '.opencode', 'specs')];
  if (includeKiroSpecs) {
    roots.push(path.join(directory, '.kiro', 'specs'));
  }
  return roots;
}

function toIssue(scope: McpScope, filePath: string, message: string): ConfigIssue {
  return {
    filePath,
    fileName: path.basename(filePath),
    scope,
    severity: 'warning',
    message,
  };
}

async function readTitle(filePath: string): Promise<string | undefined> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const match = /^\s*#\s+(.+)$/m.exec(raw);
    return match ? match[1].trim() : undefined;
  } catch {
    return undefined;
  }
}

async function readSpec(
  directory: string,
  id: string,
  origin: 'opencode' | 'kiro',
  scope: McpScope,
  log: Log,
): Promise<SpecEntry | undefined> {
  let children;
  try {
    children = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return undefined;
  }

  const markdownFiles = children
    .filter((child) => child.isFile() && child.name.toLowerCase().endsWith('.md'))
    .map((child) => child.name);

  if (markdownFiles.length === 0) {
    return undefined;
  }

  const files: SpecFileEntry[] = [];
  for (const known of KNOWN_FILES) {
    if (markdownFiles.includes(known.fileName)) {
      files.push({
        kind: known.kind,
        fileName: known.fileName,
        filePath: path.join(directory, known.fileName),
      });
    }
  }

  const knownNames = new Set(KNOWN_FILES.map((known) => known.fileName));
  for (const fileName of [...markdownFiles].sort((left, right) => left.localeCompare(right))) {
    if (knownNames.has(fileName)) {
      continue;
    }
    files.push({ kind: 'other', fileName, filePath: path.join(directory, fileName) });
  }

  const titleFile =
    files.find((file) => file.kind === 'requirements') ??
    files.find((file) => file.kind === 'bugfix') ??
    files.find((file) => file.kind === 'design') ??
    files[0];
  const title = titleFile ? await readTitle(titleFile.filePath) : undefined;

  let mtimeMs: number | undefined;
  try {
    mtimeMs = (await fs.stat(directory)).mtimeMs;
  } catch (error) {
    log(`No se pudo leer ${directory}: ${String(error)}`);
  }

  return {
    id,
    scope,
    title,
    directory,
    origin,
    files,
    mtimeMs,
  };
}

/**
 * Lee los specs de `.opencode/specs` (y, opcionalmente, de `.kiro/specs`) desde
 * el workspace hacia arriba. Un spec es una carpeta con requirements, design y
 * tasks; la carpeta más cercana al workspace gana si el id se repite.
 */
export async function discoverSpecs(
  workspaceFolders: string[],
  options: SpecsOptions,
  log: Log,
): Promise<SpecsDiscoveryResult> {
  const specs = new Map<string, SpecEntry>();
  const specIssues: ConfigIssue[] = [];
  const seenDirectories = new Set<string>();

  for (const folder of workspaceFolders) {
    const farToNear = [...getAncestorDirectories(folder)].reverse();
    for (const directory of farToNear) {
      for (const root of specRoots(directory, options.includeKiroSpecs)) {
        const key = path.resolve(root).toLowerCase();
        if (seenDirectories.has(key)) {
          continue;
        }
        seenDirectories.add(key);

        let children;
        try {
          children = await fs.readdir(root, { withFileTypes: true });
        } catch {
          continue;
        }

        for (const child of children) {
          if (!child.isDirectory()) {
            continue;
          }
          const specDirectory = path.join(root, child.name);
          const origin = root.includes(`${path.sep}.kiro${path.sep}`) ? 'kiro' : 'opencode';
          const spec = await readSpec(specDirectory, child.name, origin, 'workspace', log);
          if (!spec) {
            specIssues.push(
              toIssue('workspace', specDirectory, `El spec "${child.name}" no contiene archivos .md.`),
            );
            continue;
          }
          specs.set(child.name, spec);
        }
      }
    }
  }

  return {
    specs: [...specs.values()].sort((left, right) => left.id.localeCompare(right.id)),
    specIssues,
  };
}

export function createSpecTemplates(id: string, title: string): Record<string, string> {
  const heading = title.trim() || id;
  return {
    'requirements.md': `# ${heading}\n\n## Objetivo\n\nDescribe el problema y el resultado esperado.\n\n## Historias de usuario\n\n- Como <rol>, quiero <capacidad> para <beneficio>.\n\n## Criterios de aceptación\n\n- [ ] Pendiente de definir.\n`,
    'design.md': `# Diseño: ${heading}\n\n## Contexto\n\n## Arquitectura\n\n## Flujo\n\n## Errores y pruebas\n`,
    'tasks.md': `# Tareas: ${heading}\n\n- [ ] 1. Pendiente de definir.\n`,
  };
}

export function isValidSpecId(id: string): boolean {
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id);
}

export function getWorkspaceSpecRoot(folder: string): string {
  return path.join(folder, '.opencode', 'specs');
}

export async function writeSpec(
  root: string,
  id: string,
  title: string,
): Promise<{ directory: string; created: string[]; existing: string[] }> {
  const directory = path.join(root, id);
  await fs.mkdir(directory, { recursive: true });

  const created: string[] = [];
  const existing: string[] = [];
  for (const [fileName, content] of Object.entries(createSpecTemplates(id, title))) {
    const filePath = path.join(directory, fileName);
    try {
      await fs.writeFile(filePath, content, { encoding: 'utf8', flag: 'wx' });
      created.push(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        existing.push(filePath);
        continue;
      }
      throw error;
    }
  }

  return { directory, created, existing };
}
