import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseFrontmatter } from './frontmatter';
import {
  AgentsFile,
  BuiltinSkillEntry,
  Problem,
  SkillEntry,
  SkillSource,
  SkillSourceKind,
  SkillsModel,
  SteeringInclusion,
} from './types';

const MAX_SKILL_DEPTH = 6;
const MAX_ANCESTOR_DEPTH = 40;
const MAX_STEERING_DEPTH = 8;
const SKIPPED_DIRECTORIES = new Set(['node_modules']);

/**
 * Skills que OpenCode incluye en su binario y no en disco. La lista es estática
 * porque el CLI no expone sus recursos integrados; una skill del usuario con el
 * mismo ID la sustituye.
 */
export const CORE_SKILLS: BuiltinSkillEntry[] = [
  { id: 'opencode', name: 'OpenCode', description: 'Dudas sobre OpenCode: uso, configuración, SDK y plugins' },
  { id: 'report', name: 'Report', description: 'Reporta un issue de OpenCode con diagnóstico' },
];

export type Log = (message: string) => void;

export interface DiscoveryOptions {
  workspaceFolders: string[];
  includeCompatibility: boolean;
  includeKiroSteering: boolean;
  log: Log;
}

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

function createSource(dir: string, scope: 'global' | 'local', kind: SkillSourceKind): SkillSource {
  return { dir, scope, kind, label: displayPath(dir) };
}

export function getHomeDirectory(): string {
  return os.homedir();
}

export function getGlobalSkillSources(includeCompatibility: boolean): SkillSource[] {
  const home = os.homedir();
  const sources: SkillSource[] = [];

  if (includeCompatibility) {
    sources.push(createSource(path.join(home, '.claude', 'skills'), 'global', 'claude'));
    sources.push(createSource(path.join(home, '.agents', 'skills'), 'global', 'agents'));
  }

  sources.push(createSource(path.join(home, '.config', 'opencode', 'skills'), 'global', 'opencode'));
  return sources;
}

export function getAncestorDirectories(start: string): string[] {
  const directories: string[] = [];
  let current = path.resolve(start);

  for (let depth = 0; depth < MAX_ANCESTOR_DEPTH; depth += 1) {
    directories.push(current);
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  return directories;
}

export function getLocalSkillSources(
  workspaceFolders: string[],
  includeCompatibility: boolean,
  globalSources: SkillSource[],
): SkillSource[] {
  const sources: SkillSource[] = [];
  const seen = new Set(globalSources.map((source) => normalizePath(source.dir)));

  for (const folder of workspaceFolders) {
    const farToNear = [...getAncestorDirectories(folder)].reverse();
    const candidates: SkillSource[] = [];

    if (includeCompatibility) {
      for (const dir of farToNear) {
        candidates.push(createSource(path.join(dir, '.claude', 'skills'), 'local', 'claude'));
      }
      for (const dir of farToNear) {
        candidates.push(createSource(path.join(dir, '.agents', 'skills'), 'local', 'agents'));
      }
    }

    for (const dir of farToNear) {
      candidates.push(createSource(path.join(dir, '.opencode', 'skills'), 'local', 'opencode'));
    }

    for (const candidate of candidates) {
      const key = normalizePath(candidate.dir);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      sources.push(candidate);
    }
  }

  return sources;
}

function validateFrontmatter(raw: string, filePath: string, problems: Problem[]): void {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    return;
  }

  const closed = lines.slice(1).some((line) => line.trim() === '---');
  if (!closed) {
    problems.push({
      filePath,
      severity: 'warning',
      message: 'El frontmatter de la skill no está cerrado con ---.',
    });
  }
}

async function readSkillFile(
  filePath: string,
  source: SkillSource,
  id: string,
  log: Log,
  problems: Problem[],
): Promise<SkillEntry | undefined> {
  try {
    const [raw, stat] = await Promise.all([fs.readFile(filePath, 'utf8'), fs.stat(filePath)]);
    const frontmatter = parseFrontmatter(raw);
    validateFrontmatter(raw, filePath, problems);

    const nameValue = frontmatter.name;
    const descriptionValue = frontmatter.description;

    if (nameValue !== undefined && typeof nameValue !== 'string') {
      problems.push({
        filePath,
        severity: 'warning',
        message: 'El campo name del frontmatter no tiene un valor de texto válido.',
      });
    }
    if (descriptionValue !== undefined && typeof descriptionValue !== 'string') {
      problems.push({
        filePath,
        severity: 'warning',
        message: 'El campo description del frontmatter no tiene un valor de texto válido.',
      });
    }

    const name = typeof nameValue === 'string' && nameValue.trim().length > 0 ? nameValue.trim() : id;
    const description =
      typeof descriptionValue === 'string' && descriptionValue.trim().length > 0
        ? descriptionValue.trim()
        : undefined;

    return {
      id,
      name,
      description,
      filePath,
      dirPath: path.dirname(filePath),
      scope: source.scope,
      source,
      relativePath: path.relative(source.dir, filePath),
      mtimeMs: stat.mtimeMs,
    };
  } catch (error) {
    log(`No se pudo leer ${filePath}: ${String(error)}`);
    return undefined;
  }
}

async function scanDirectory(
  directory: string,
  source: SkillSource,
  depth: number,
  entries: SkillEntry[],
  log: Log,
  problems: Problem[],
): Promise<void> {
  if (depth > MAX_SKILL_DEPTH) {
    return;
  }

  let children;
  try {
    children = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }

  const skillFile = children.find((child) => child.isFile() && child.name === 'SKILL.md');
  if (skillFile) {
    const filePath = path.join(directory, skillFile.name);
    const skill = await readSkillFile(filePath, source, path.basename(directory), log, problems);
    if (skill) {
      entries.push(skill);
    }
    return;
  }

  for (const child of children) {
    if (!child.isDirectory()) {
      continue;
    }
    if (child.name.startsWith('.') || SKIPPED_DIRECTORIES.has(child.name)) {
      continue;
    }
    await scanDirectory(path.join(directory, child.name), source, depth + 1, entries, log, problems);
  }
}

export async function scanSource(source: SkillSource, log: Log, problems: Problem[]): Promise<SkillEntry[]> {
  let children;
  try {
    children = await fs.readdir(source.dir, { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      log(`No se pudo leer ${source.dir}: ${String(error)}`);
    }
    return [];
  }

  const entries: SkillEntry[] = [];

  for (const child of children) {
    if (child.name.startsWith('.') || SKIPPED_DIRECTORIES.has(child.name)) {
      continue;
    }

    const fullPath = path.join(source.dir, child.name);

    if (child.isFile() && child.name.toLowerCase().endsWith('.md')) {
      const id = path.basename(child.name, path.extname(child.name));
      const skill = await readSkillFile(fullPath, source, id, log, problems);
      if (skill) {
        entries.push(skill);
      }
      continue;
    }

    if (child.isDirectory()) {
      await scanDirectory(fullPath, source, 1, entries, log, problems);
    }
  }

  return entries;
}

async function scanSources(sources: SkillSource[], log: Log, problems: Problem[]): Promise<SkillEntry[]> {
  const byId = new Map<string, SkillEntry>();

  for (const source of sources) {
    const entries = await scanSource(source, log, problems);
    for (const entry of entries) {
      const previous = byId.get(entry.id);
      if (previous && previous.filePath !== entry.filePath) {
        problems.push({
          filePath: previous.filePath,
          severity: 'warning',
          message: `ID de skill duplicado: "${entry.id}" también se define en ${entry.filePath}. Prevalece la definición de la última fuente.`,
        });
      }
      byId.set(entry.id, entry);
    }
  }

  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id));
}

interface ExistingFile {
  exists: boolean;
  hasContent: boolean;
  mtimeMs?: number;
  raw?: string;
}

async function readExistingFile(filePath: string): Promise<ExistingFile> {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      return { exists: false, hasContent: false };
    }
    const raw = await fs.readFile(filePath, 'utf8');
    return { exists: true, hasContent: raw.trim().length > 0, mtimeMs: stat.mtimeMs, raw };
  } catch {
    return { exists: false, hasContent: false };
  }
}

function readSteeringMetadata(raw: string): {
  inclusion: SteeringInclusion;
  inclusionPatterns?: string[];
  steeringName?: string;
  steeringDescription?: string;
} {
  const frontmatter = parseFrontmatter(raw);
  const rawInclusion = typeof frontmatter.inclusion === 'string'
    ? frontmatter.inclusion.trim().toLowerCase()
    : '';
  const inclusion: SteeringInclusion =
    rawInclusion === 'filematch'
      ? 'fileMatch'
      : rawInclusion === 'manual' || rawInclusion === 'auto' || rawInclusion === 'always'
        ? rawInclusion
        : 'always';

  let inclusionPatterns: string[] | undefined;
  const rawPattern = frontmatter.fileMatchPattern;
  if (typeof rawPattern === 'string') {
    const trimmed = rawPattern.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      inclusionPatterns = trimmed
        .slice(1, -1)
        .split(',')
        .map((value) => value.trim().replace(/^["']|["']$/g, ''))
        .filter((value) => value.length > 0);
    } else if (trimmed.length > 0) {
      inclusionPatterns = [trimmed.replace(/^["']|["']$/g, '')];
    }
  }

  return {
    inclusion,
    inclusionPatterns,
    steeringName: typeof frontmatter.name === 'string' ? frontmatter.name : undefined,
    steeringDescription:
      typeof frontmatter.description === 'string' ? frontmatter.description : undefined,
  };
}

async function collectSteeringFiles(
  directory: string,
  depth: number,
  files: string[],
): Promise<void> {
  if (depth > MAX_STEERING_DEPTH) {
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
      await collectSteeringFiles(fullPath, depth + 1, files);
      continue;
    }
    if (child.isFile() && child.name.toLowerCase().endsWith('.md')) {
      files.push(fullPath);
    }
  }
}

function getAgentsSearchDirectories(folder: string): string[] {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(folder);
  const insideHome = resolved === home || resolved.startsWith(`${home}${path.sep}`);
  const directories: string[] = [];
  let current = resolved;

  for (let depth = 0; depth < MAX_ANCESTOR_DEPTH; depth += 1) {
    directories.push(current);
    if (!insideHome || current === home) {
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  return directories;
}

export async function discoverAgentsFiles(
  workspaceFolders: string[],
  problems: Problem[],
  includeKiroSteering: boolean,
): Promise<AgentsFile[]> {
  const steeringFileNames = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'CURSOR.md', 'KIRO.md', '.cursorrules'];
  const copilotInstructionsPath = path.join('.github', 'copilot-instructions.md');

  const files: AgentsFile[] = [];
  const seen = new Set<string>();

  const addFile = async (
    filePath: string,
    scope: 'global' | 'project',
    label: string,
    origin: 'steering' | 'kiro' = 'steering',
  ): Promise<void> => {
    const key = normalizePath(filePath);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);

    const file = await readExistingFile(filePath);
    if (file.exists && !file.hasContent) {
      problems.push({
        filePath,
        severity: 'info',
        message: `${path.basename(filePath)} está vacío y no se lista en la vista.`,
      });
    }
    if (!file.hasContent) {
      return;
    }

    const metadata = file.raw
      ? readSteeringMetadata(file.raw)
      : { inclusion: 'always' as const };
    files.push({
      filePath,
      fileName: path.basename(filePath),
      scope,
      label,
      mtimeMs: file.mtimeMs,
      origin,
      ...metadata,
    });
  };

  const addKiroSteeringDirectory = async (
    directory: string,
    scope: 'global' | 'project',
    label: string,
  ): Promise<void> => {
    const steeringFiles: string[] = [];
    await collectSteeringFiles(directory, 0, steeringFiles);
    steeringFiles.sort((left, right) => left.localeCompare(right));
    for (const filePath of steeringFiles) {
      await addFile(filePath, scope, label, 'kiro');
    }
  };

  const home = os.homedir();
  await addFile(path.join(home, '.config', 'opencode', 'AGENTS.md'), 'global', '~/.config/opencode/AGENTS.md');
  if (includeKiroSteering) {
    await addKiroSteeringDirectory(path.join(home, '.kiro', 'steering'), 'global', '~/.kiro/steering');
  }

  for (const folder of workspaceFolders) {
    for (const directory of getAgentsSearchDirectories(folder)) {
      const relative = path.relative(folder, directory);
      const label = relative.length === 0 ? 'workspace' : relative;
      for (const name of steeringFileNames) {
        await addFile(path.join(directory, name), 'project', label);
      }
      await addFile(path.join(directory, copilotInstructionsPath), 'project', label);
      if (includeKiroSteering) {
        const kiroLabel = relative.length === 0 ? '.kiro/steering' : `${relative}/.kiro/steering`;
        await addKiroSteeringDirectory(
          path.join(directory, '.kiro', 'steering'),
          'project',
          kiroLabel,
        );
      }
    }
  }

  return files;
}

export async function discoverSkills(options: DiscoveryOptions): Promise<SkillsModel> {
  const problems: Problem[] = [];
  const globalSources = getGlobalSkillSources(options.includeCompatibility);
  const localSources = getLocalSkillSources(options.workspaceFolders, options.includeCompatibility, globalSources);

  const [globalSkills, localSkills, agentsFiles] = await Promise.all([
    scanSources(globalSources, options.log, problems),
    scanSources(localSources, options.log, problems),
    discoverAgentsFiles(options.workspaceFolders, problems, options.includeKiroSteering),
  ]);

  return {
    globalSkills,
    localSkills,
    coreSkills: [],
    agentsFiles,
    mcpServers: [],
    mcpIssues: [],
    providers: [],
    providerIssues: [],
    permissions: [],
    permissionIssues: [],
    commands: [],
    coreCommands: [],
    commandIssues: [],
    agentsCatalog: [],
    coreAgents: [],
    agentIssues: [],
    hooks: [],
    hookIssues: [],
    specs: [],
    specIssues: [],
    problems,
  };
}
