import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Log } from './discovery';
import { getAncestorDirectories } from './discovery';
import { parseJsonc } from './mcp';
import type { ConfigIssue, HookEntry, McpScope } from './types';

export interface HooksDiscoveryResult {
  hooks: HookEntry[];
  hookIssues: ConfigIssue[];
}

const HOOK_DIRECTORIES = [path.join('.kiro', 'hooks')] as const;
const MAX_HOOK_DEPTH = 4;

function displayPath(value: string): string {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(value);
  if (resolved.toLowerCase().startsWith(home.toLowerCase())) {
    return `~${resolved.slice(home.length)}`;
  }
  return resolved;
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

function readNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return undefined;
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

async function collectJsonFiles(directory: string, depth: number, files: string[]): Promise<void> {
  if (depth > MAX_HOOK_DEPTH) {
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
      await collectJsonFiles(fullPath, depth + 1, files);
      continue;
    }
    if (child.isFile() && child.name.toLowerCase().endsWith('.json')) {
      files.push(fullPath);
    }
  }
}

function toHook(
  value: unknown,
  index: number,
  scope: McpScope,
  filePath: string,
  configLabel: string,
  issues: ConfigIssue[],
): HookEntry | undefined {
  const record = asRecord(value);
  if (!record) {
    issues.push(
      createIssue(scope, filePath, 'warning', `El hook ${index + 1} no es un objeto válido.`),
    );
    return undefined;
  }

  const name = readString(record.name);
  if (!name) {
    issues.push(createIssue(scope, filePath, 'warning', `El hook ${index + 1} no tiene nombre.`));
    return undefined;
  }

  const trigger = readString(record.trigger);
  if (!trigger) {
    issues.push(
      createIssue(scope, filePath, 'warning', `El hook "${name}" no tiene un trigger válido.`),
    );
    return undefined;
  }

  const action = asRecord(record.action);
  const actionType = readString(action?.type);
  if (!actionType) {
    issues.push(
      createIssue(scope, filePath, 'warning', `El hook "${name}" no tiene una acción válida.`),
    );
    return undefined;
  }

  const command = readString(action?.command);
  const prompt = readString(action?.prompt);
  if (actionType === 'command' && !command) {
    issues.push(
      createIssue(scope, filePath, 'warning', `El hook "${name}" no tiene un comando válido.`),
    );
    return undefined;
  }
  if (actionType === 'agent' && !prompt) {
    issues.push(
      createIssue(scope, filePath, 'warning', `El hook "${name}" no tiene un prompt válido.`),
    );
    return undefined;
  }

  return {
    id: `${path.basename(filePath)}#${index + 1}`,
    scope,
    name,
    description: readString(record.description),
    trigger,
    matcher: readString(record.matcher),
    actionType,
    command,
    prompt,
    timeout: readNumber(record.timeout),
    enabled: readBoolean(record.enabled) ?? true,
    filePath,
    configLabel,
  };
}

async function loadHookFile(
  filePath: string,
  scope: McpScope,
  hooks: HookEntry[],
  hookIssues: ConfigIssue[],
  log: Log,
): Promise<void> {
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch {
    return;
  }

  let parsed: unknown;
  try {
    parsed = parseJsonc(raw);
  } catch (error) {
    log(`No se pudo interpretar ${filePath}: ${String(error)}`);
    hookIssues.push(
      createIssue(scope, filePath, 'error', `No se pudo interpretar el JSON: ${String(error)}`),
    );
    return;
  }

  const root = asRecord(parsed);
  const list = Array.isArray(root?.hooks) ? root.hooks : Array.isArray(parsed) ? parsed : undefined;
  if (!list) {
    hookIssues.push(
      createIssue(scope, filePath, 'warning', 'El archivo de hooks no contiene una lista hooks.'),
    );
    return;
  }

  const configLabel = displayPath(filePath);
  list.forEach((value, index) => {
    const hook = toHook(value, index, scope, filePath, configLabel, hookIssues);
    if (hook) {
      hooks.push(hook);
    }
  });
}

/**
 * Lee los hooks de Kiro de `.kiro/hooks/*.json` en cada ancestro del workspace
 * y en `~/.kiro/hooks`. Son compatibles con el formato de Kiro; OpenCode no
 * trae hooks nativos, así que la extensión los ejecuta desde eventos de VS Code.
 */
export async function discoverHooks(
  workspaceFolders: string[],
  log: Log,
): Promise<HooksDiscoveryResult> {
  const hooks: HookEntry[] = [];
  const hookIssues: ConfigIssue[] = [];
  const seen = new Set<string>();

  const loadDirectory = async (directory: string, scope: McpScope): Promise<void> => {
    const files: string[] = [];
    await collectJsonFiles(directory, 0, files);
    files.sort((left, right) => left.localeCompare(right));

    for (const filePath of files) {
      const key = path.resolve(filePath).toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      await loadHookFile(filePath, scope, hooks, hookIssues, log);
    }
  };

  await loadDirectory(path.join(os.homedir(), '.kiro', 'hooks'), 'global');

  const workspaceDirectories: string[] = [];
  const seenDirectories = new Set<string>();
  for (const folder of workspaceFolders) {
    const farToNear = [...getAncestorDirectories(folder)].reverse();
    for (const directory of farToNear) {
      const key = path.resolve(directory).toLowerCase();
      if (seenDirectories.has(key)) {
        continue;
      }
      seenDirectories.add(key);
      workspaceDirectories.push(directory);
    }
  }

  for (const directory of workspaceDirectories) {
    for (const hookDirectory of HOOK_DIRECTORIES) {
      await loadDirectory(path.join(directory, hookDirectory), 'workspace');
    }
  }

  return {
    hooks: hooks.sort((left, right) => left.name.localeCompare(right.name)),
    hookIssues: hookIssues.sort(
      (left, right) =>
        left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
    ),
  };
}

function normalizeTrigger(value: string): string {
  return value.replace(/[\s_-]/g, '').toLowerCase();
}

export function isRunnableHookTrigger(trigger: string): boolean {
  const normalized = normalizeTrigger(trigger);
  return [
    'filesave',
    'postfilesave',
    'filecreate',
    'postfilecreate',
    'filedelete',
    'postfiledelete',
    'precommit',
    'commit',
  ].includes(normalized);
}

export function matchesHookMatcher(hook: HookEntry, filePath: string): boolean {
  const matcher = hook.matcher?.trim();
  if (!matcher || matcher === '*') {
    return true;
  }

  try {
    return new RegExp(matcher).test(filePath.replace(/\\/g, '/'));
  } catch {
    return false;
  }
}

/**
 * Ejecuta los hooks de comando que correspondan al evento de VS Code. Solo se
 * admiten los eventos que VS Code puede observar: guardar, crear, eliminar y
 * un `PreCommit` propio de la extensión. Los hooks de tipo `agent` no se
 * ejecutan porque necesitan la sesión de Opencode.
 */
export function runCommandHooks(
  hooks: HookEntry[],
  trigger: string,
  filePath: string | undefined,
  cwd: string,
  log: Log,
): void {
  const normalized = normalizeTrigger(trigger);

  for (const hook of hooks) {
    if (!hook.enabled || normalizeTrigger(hook.trigger) !== normalized) {
      continue;
    }
    if (filePath && !matchesHookMatcher(hook, filePath)) {
      continue;
    }
    if (hook.actionType !== 'command' || !hook.command) {
      continue;
    }

    const timeoutSeconds = hook.timeout ?? 60;
    log(`Hook "${hook.name}" (${hook.trigger}): ${hook.command}`);

    let child;
    try {
      child = spawn(hook.command, {
        cwd,
        shell: true,
        env: {
          ...process.env,
          KIRO_HOOK_NAME: hook.name,
          KIRO_HOOK_TRIGGER: hook.trigger,
          KIRO_FILE_PATH: filePath ?? '',
        },
      });
    } catch (error) {
      log(`No se pudo ejecutar el hook "${hook.name}": ${String(error)}`);
      continue;
    }

    let timer: NodeJS.Timeout | undefined;
    if (timeoutSeconds > 0) {
      timer = setTimeout(() => {
        log(`El hook "${hook.name}" superó ${timeoutSeconds}s y se detuvo.`);
        child.kill();
      }, timeoutSeconds * 1000);
    }

    child.stdout?.on('data', (chunk: Buffer | string) => {
      const text = chunk.toString().trimEnd();
      if (text.length > 0) {
        log(text);
      }
    });
    child.stderr?.on('data', (chunk: Buffer | string) => {
      const text = chunk.toString().trimEnd();
      if (text.length > 0) {
        log(text);
      }
    });
    child.on('error', (error) => {
      if (timer) {
        clearTimeout(timer);
      }
      log(`El hook "${hook.name}" falló: ${String(error)}`);
    });
    child.on('close', (code) => {
      if (timer) {
        clearTimeout(timer);
      }
      log(`El hook "${hook.name}" terminó con código ${code ?? 'desconocido'}.`);
    });
  }
}
