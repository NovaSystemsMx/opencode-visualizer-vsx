import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Log } from './discovery';
import { getAncestorDirectories } from './discovery';
import { parseFrontmatter } from './frontmatter';
import { getGlobalMcpConfigDirectory, parseJsonc } from './mcp';
import type {
  AgentEntry,
  AgentMode,
  BuiltinAgentEntry,
  ConfigIssue,
  McpScope,
} from './types';

export interface AgentsDiscoveryResult {
  agents: AgentEntry[];
  agentIssues: ConfigIssue[];
}

interface ConfigContents {
  raw: string;
  mtimeMs?: number;
}

const AGENT_DIRECTORIES = ['agent', 'agents'] as const;
const CONFIG_FILE_NAMES = ['opencode.json', 'opencode.jsonc'] as const;
const MAX_AGENT_DEPTH = 10;
const AGENT_MODES: AgentMode[] = ['primary', 'subagent', 'all'];

/**
 * Agentes visibles que OpenCode incluye de fábrica. La lista es estática porque
 * el CLI no expone sus agentes integrados; una definición con el mismo ID se
 * fusiona con ellos en vez de reemplazarlos.
 */
export const CORE_AGENTS: BuiltinAgentEntry[] = [
  { id: 'build', mode: 'primary', description: 'Agente de código por defecto' },
  { id: 'plan', mode: 'primary', description: 'Explora y planifica sin editar' },
  { id: 'general', mode: 'subagent', description: 'Investigación y trabajo multi-paso' },
  { id: 'explore', mode: 'subagent', description: 'Busca y lee sin editar' },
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

function readMode(value: unknown): AgentMode | undefined {
  const mode = readString(value)?.toLowerCase();
  return AGENT_MODES.find((candidate) => candidate === mode);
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

function toConfigAgent(
  id: string,
  value: unknown,
  scope: McpScope,
  filePath: string,
  configLabel: string,
  mtimeMs: number | undefined,
  issues: ConfigIssue[],
): AgentEntry | undefined {
  const record = asRecord(value);
  if (!record) {
    return undefined;
  }

  const rawMode = readString(record.mode);
  const mode = readMode(record.mode);
  if (rawMode && !mode) {
    issues.push(
      createIssue(
        scope,
        filePath,
        'warning',
        `El agente "${id}" tiene un modo no válido: ${rawMode}. Usa primary, subagent o all.`,
      ),
    );
  }

  return {
    id,
    scope,
    description: readString(record.description),
    mode,
    model: readModel(record.model),
    hidden: readBoolean(record.hidden),
    disabled: readBoolean(record.disabled) ?? readBoolean(record.disable),
    source: 'config',
    filePath,
    configLabel,
    mtimeMs,
  };
}

function toFileAgent(
  id: string,
  raw: string,
  scope: McpScope,
  filePath: string,
  mtimeMs: number | undefined,
  issues: ConfigIssue[],
): AgentEntry {
  const frontmatter = parseFrontmatter(raw);
  const rawMode = readString(frontmatter.mode);
  const mode = readMode(frontmatter.mode);
  if (rawMode && !mode) {
    issues.push(
      createIssue(
        scope,
        filePath,
        'warning',
        `El agente "${id}" tiene un modo no válido: ${rawMode}. Usa primary, subagent o all.`,
      ),
    );
  }

  return {
    id: readString(frontmatter.name) ?? id,
    scope,
    description: readString(frontmatter.description),
    mode,
    model: readModel(frontmatter.model),
    hidden: readBoolean(frontmatter.hidden),
    disabled: readBoolean(frontmatter.disabled) ?? readBoolean(frontmatter.disable),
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
  if (depth > MAX_AGENT_DEPTH) {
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
 * Lee los agentes personalizados de `.opencode/agents` (y del directorio legado
 * `agent`) y de `agents`/`agent` en los archivos de configuración. Respeta la
 * precedencia de Opencode: global, después el proyecto y, dentro de cada uno,
 * los archivos de agente por encima de la configuración del mismo directorio.
 */
export async function discoverAgents(
  workspaceFolders: string[],
  log: Log,
): Promise<AgentsDiscoveryResult> {
  const agents = new Map<string, AgentEntry>();
  const agentIssues: ConfigIssue[] = [];

  const register = (agent: AgentEntry): void => {
    agents.set(`${agent.scope}:${agent.id}`, agent);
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
      agentIssues.push(
        createIssue(scope, filePath, 'error', `No se pudo interpretar el JSON: ${String(error)}`),
      );
      return;
    }

    const root = asRecord(parsed);
    if (!root) {
      return;
    }

    // `agent` es la forma antigua; `agents` gana si ambas existen.
    for (const sectionName of ['agent', 'agents'] as const) {
      const section = root[sectionName];
      if (section === undefined) {
        continue;
      }

      const record = asRecord(section);
      if (!record) {
        agentIssues.push(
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
        const agent = toConfigAgent(id, value, scope, filePath, label, contents.mtimeMs, agentIssues);
        if (agent) {
          register(agent);
        } else {
          agentIssues.push(
            createIssue(
              scope,
              filePath,
              'warning',
              `El agente "${id}" no es un objeto válido.`,
            ),
          );
        }
      }
    }
  };

  const loadAgentDirectory = async (directory: string, scope: McpScope): Promise<void> => {
    const files: string[] = [];
    await collectMarkdownFiles(directory, 0, files);
    files.sort((left, right) => left.localeCompare(right));

    for (const filePath of files) {
      const contents = await readFile(filePath);
      if (contents === undefined) {
        continue;
      }

      const id = path.relative(directory, filePath).replace(/\\/g, '/').replace(/\.md$/i, '');
      register(toFileAgent(id, contents.raw, scope, filePath, contents.mtimeMs, agentIssues));
    }
  };

  const globalDirectory = getGlobalMcpConfigDirectory();
  for (const name of CONFIG_FILE_NAMES) {
    await loadConfigFile(path.join(globalDirectory, name), 'global');
  }
  for (const name of AGENT_DIRECTORIES) {
    await loadAgentDirectory(path.join(globalDirectory, name), 'global');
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

  // En cada directorio, de lejos a cerca, se lee primero `opencode.json(c)` y
  // después `.opencode`; los archivos de agente ganan a la configuración del
  // mismo directorio, igual que en el resto de Opencode.
  for (const directory of workspaceDirectories) {
    for (const name of CONFIG_FILE_NAMES) {
      await loadConfigFile(path.join(directory, name), 'workspace');
    }

    const opencodeDirectory = path.join(directory, '.opencode');
    for (const name of CONFIG_FILE_NAMES) {
      await loadConfigFile(path.join(opencodeDirectory, name), 'workspace');
    }
    for (const name of AGENT_DIRECTORIES) {
      await loadAgentDirectory(path.join(opencodeDirectory, name), 'workspace');
    }
  }

  return {
    agents: [...agents.values()].sort((left, right) => left.id.localeCompare(right.id)),
    agentIssues: agentIssues.sort(
      (left, right) =>
        left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
    ),
  };
}
