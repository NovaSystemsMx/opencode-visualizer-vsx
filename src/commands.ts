import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Log } from './discovery';
import { getAncestorDirectories } from './discovery';
import { parseFrontmatter } from './frontmatter';
import { getGlobalMcpConfigDirectory, parseJsonc } from './mcp';
import type { BuiltinCommandEntry, CommandEntry, ConfigIssue, McpScope } from './types';

export interface CommandsDiscoveryResult {
  commands: CommandEntry[];
  commandIssues: ConfigIssue[];
}

interface ConfigContents {
  raw: string;
  mtimeMs?: number;
}

const COMMAND_DIRECTORIES = ['command', 'commands'] as const;
const CONFIG_FILE_NAMES = ['opencode.json', 'opencode.jsonc'] as const;
const MAX_COMMAND_DEPTH = 10;

/** Comandos que OpenCode registra internamente; no proceden de un archivo ni de la configuración. */
export const CORE_COMMANDS: BuiltinCommandEntry[] = [
  { id: 'init', description: 'guided AGENTS.md setup' },
  { id: 'review', description: 'review changes [commit|branch|pr], defaults to uncommitted' },
];

function normalizePath(value: string): string {
  return path.resolve(value).replace(/\\/g, '/').toLowerCase();
}

function displayPath(value: string): string {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(value);
  if (resolved.toLowerCase().startsWith(home.toLowerCase())) {
    return `~${resolved.slice(home.length)}`;
  }
  return resolved;
}

async function readFile(filePath: string): Promise<ConfigContents | undefined> {
  try {
    const [raw, stat] = await Promise.all([fs.readFile(filePath, 'utf8'), fs.stat(filePath)]);
    return { raw, mtimeMs: stat.mtimeMs };
  } catch {
    return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readModel(value: unknown): string | undefined {
  const direct = readString(value);
  if (direct) {
    return direct;
  }

  const record = asRecord(value);
  const providerID = readString(record?.providerID);
  const model = readString(record?.model);
  if (!providerID || !model) {
    return undefined;
  }

  const variant = readString(record?.variant);
  return `${providerID}/${model}${variant ? `#${variant}` : ''}`;
}

function readBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return undefined;
}

function readFrontmatterBoolean(value: unknown): boolean | undefined {
  return readBoolean(value);
}

function createIssue(
  scope: McpScope,
  filePath: string,
  severity: ConfigIssue['severity'],
  message: string,
): ConfigIssue {
  return {
    filePath,
    fileName: path.basename(filePath),
    scope,
    severity,
    message,
  };
}

function toConfigCommand(
  id: string,
  value: unknown,
  scope: McpScope,
  filePath: string,
  configLabel: string,
  mtimeMs?: number,
): CommandEntry | undefined {
  const record = asRecord(value);
  if (!record || !readString(record.template)) {
    return undefined;
  }

  return {
    id,
    scope,
    description: readString(record.description),
    agent: readString(record.agent),
    model: readModel(record.model),
    subagent: readBoolean(record.subagent) ?? readBoolean(record.subtask),
    source: 'config',
    filePath,
    configLabel,
    mtimeMs,
  };
}

function hasUnclosedFrontmatter(raw: string): boolean {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    return false;
  }
  return !lines.slice(1).some((line) => line.trim() === '---');
}

function toFileCommand(
  id: string,
  raw: string,
  scope: McpScope,
  filePath: string,
  mtimeMs: number | undefined,
  issues: ConfigIssue[],
): CommandEntry {
  const frontmatter = parseFrontmatter(raw);
  if (hasUnclosedFrontmatter(raw)) {
    issues.push(
      createIssue(scope, filePath, 'warning', 'El frontmatter del comando no está cerrado con ---.'),
    );
  }

  return {
    id,
    scope,
    description: readString(frontmatter.description),
    agent: readString(frontmatter.agent),
    model: readModel(frontmatter.model),
    subagent:
      readFrontmatterBoolean(frontmatter.subagent) ?? readFrontmatterBoolean(frontmatter.subtask),
    source: 'file',
    filePath,
    configLabel: displayPath(filePath),
    mtimeMs,
  };
}

async function collectMarkdownFiles(
  directory: string,
  depth: number,
  files: string[],
): Promise<void> {
  if (depth > MAX_COMMAND_DEPTH) {
    return;
  }

  let children;
  try {
    children = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }

  for (const child of children) {
    const fullPath = path.join(directory, child.name);
    if (child.isDirectory()) {
      await collectMarkdownFiles(fullPath, depth + 1, files);
      continue;
    }
    if (child.isFile() && child.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }
}

/**
 * Lee los comandos personalizados de `.opencode/commands` (y el directorio legado `command`)
 * y de `commands`/`command` en los archivos de configuración. Respeta la
 * precedencia de Opencode: global, después el proyecto y, dentro de cada uno,
 * los archivos de comando por encima de la configuración del mismo directorio.
 * Los comandos integrados de OpenCode se exponen aparte en `CORE_COMMANDS`.
 */
export async function discoverCommands(
  workspaceFolders: string[],
  log: Log,
): Promise<CommandsDiscoveryResult> {
  const commands = new Map<string, CommandEntry>();
  const commandIssues: ConfigIssue[] = [];

  const register = (command: CommandEntry): void => {
    commands.set(`${command.scope}:${command.id}`, command);
  };

  const loadConfigFile = async (filePath: string, scope: McpScope): Promise<void> => {
    const contents = await readFile(filePath);
    if (contents === undefined) {
      return;
    }

    let parsed: unknown;
    try {
      parsed = parseJsonc(contents.raw);
    } catch (error) {
      log(`No se pudo interpretar ${filePath}: ${String(error)}`);
      commandIssues.push(
        createIssue(scope, filePath, 'error', `No se pudo interpretar el JSON: ${String(error)}`),
      );
      return;
    }

    const root = asRecord(parsed);
    if (!root) {
      return;
    }

    // `command` es la forma antigua; `commands` gana si ambas existen.
    for (const sectionName of ['command', 'commands'] as const) {
      const section = root[sectionName];
      if (section === undefined) {
        continue;
      }

      const record = asRecord(section);
      if (!record) {
        commandIssues.push(
          createIssue(
            scope,
            filePath,
            'warning',
            `La sección ${sectionName} no es un objeto válido.`,
          ),
        );
        continue;
      }

      const label = displayPath(filePath);
      for (const [id, value] of Object.entries(record)) {
        const command = toConfigCommand(id, value, scope, filePath, label, contents.mtimeMs);
        if (command) {
          register(command);
        } else {
          commandIssues.push(
            createIssue(
              scope,
              filePath,
              'warning',
              `El comando "${id}" no tiene una plantilla válida.`,
            ),
          );
        }
      }
    }
  };

  const loadCommandDirectory = async (directory: string, scope: McpScope): Promise<void> => {
    const files: string[] = [];
    await collectMarkdownFiles(directory, 0, files);
    files.sort((left, right) => left.localeCompare(right));

    for (const filePath of files) {
      const contents = await readFile(filePath);
      if (contents === undefined) {
        continue;
      }

      const id = path.relative(directory, filePath).replace(/\\/g, '/').replace(/\.md$/i, '');
      register(
        toFileCommand(id, contents.raw, scope, filePath, contents.mtimeMs, commandIssues),
      );
    }
  };

  const globalDirectory = getGlobalMcpConfigDirectory();
  for (const name of CONFIG_FILE_NAMES) {
    await loadConfigFile(path.join(globalDirectory, name), 'global');
  }
  for (const name of COMMAND_DIRECTORIES) {
    await loadCommandDirectory(path.join(globalDirectory, name), 'global');
  }

  const workspaceDirectories: string[] = [];
  const seen = new Set<string>();
  for (const folder of workspaceFolders) {
    const farToNear = [...getAncestorDirectories(folder)].reverse();
    for (const directory of farToNear) {
      const key = normalizePath(directory);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      workspaceDirectories.push(directory);
    }
  }

  // Los archivos directos `opencode.json(c)` de todos los ancestros se leen
  // antes que los directorios `.opencode`, igual que hace Opencode.
  for (const directory of workspaceDirectories) {
    for (const name of CONFIG_FILE_NAMES) {
      await loadConfigFile(path.join(directory, name), 'workspace');
    }
  }

  for (const directory of workspaceDirectories) {
    const opencodeDirectory = path.join(directory, '.opencode');
    for (const name of CONFIG_FILE_NAMES) {
      await loadConfigFile(path.join(opencodeDirectory, name), 'workspace');
    }
    for (const name of COMMAND_DIRECTORIES) {
      await loadCommandDirectory(path.join(opencodeDirectory, name), 'workspace');
    }
  }

  return {
    commands: [...commands.values()].sort((left, right) => left.id.localeCompare(right.id)),
    commandIssues: commandIssues.sort(
      (left, right) =>
        left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
    ),
  };
}
