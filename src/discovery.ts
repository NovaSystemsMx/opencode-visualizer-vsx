import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseFrontmatter } from './frontmatter';
import { AgentsFile, SkillEntry, SkillSource, SkillSourceKind, SkillsModel } from './types';

const MAX_SKILL_DEPTH = 6;
const MAX_ANCESTOR_DEPTH = 40;
const SKIPPED_DIRECTORIES = new Set(['node_modules']);

export type Log = (message: string) => void;

export interface DiscoveryOptions {
  workspaceFolders: string[];
  includeCompatibility: boolean;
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

async function readSkillFile(
  filePath: string,
  source: SkillSource,
  id: string,
  log: Log,
): Promise<SkillEntry | undefined> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const frontmatter = parseFrontmatter(raw);

    const nameValue = frontmatter.name;
    const descriptionValue = frontmatter.description;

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
    const skill = await readSkillFile(filePath, source, path.basename(directory), log);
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
    await scanDirectory(path.join(directory, child.name), source, depth + 1, entries, log);
  }
}

export async function scanSource(source: SkillSource, log: Log): Promise<SkillEntry[]> {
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
      const skill = await readSkillFile(fullPath, source, id, log);
      if (skill) {
        entries.push(skill);
      }
      continue;
    }

    if (child.isDirectory()) {
      await scanDirectory(fullPath, source, 1, entries, log);
    }
  }

  return entries;
}

async function scanSources(sources: SkillSource[], log: Log): Promise<SkillEntry[]> {
  const byId = new Map<string, SkillEntry>();

  for (const source of sources) {
    const entries = await scanSource(source, log);
    for (const entry of entries) {
      byId.set(entry.id, entry);
    }
  }

  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id));
}

async function hasContent(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      return false;
    }
    const raw = await fs.readFile(filePath, 'utf8');
    return raw.trim().length > 0;
  } catch {
    return false;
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

export async function discoverAgentsFiles(workspaceFolders: string[]): Promise<AgentsFile[]> {
  const files: AgentsFile[] = [];
  const seen = new Set<string>();

  const globalPath = path.join(os.homedir(), '.config', 'opencode', 'AGENTS.md');
  if (await hasContent(globalPath)) {
    seen.add(normalizePath(globalPath));
    files.push({ filePath: globalPath, scope: 'global', label: '~/.config/opencode/AGENTS.md' });
  }

  for (const folder of workspaceFolders) {
    for (const directory of getAgentsSearchDirectories(folder)) {
      const candidate = path.join(directory, 'AGENTS.md');
      const key = normalizePath(candidate);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (await hasContent(candidate)) {
        const relative = path.relative(folder, directory);
        files.push({
          filePath: candidate,
          scope: 'project',
          label: relative.length === 0 ? 'workspace' : relative,
        });
      }
    }
  }

  return files;
}

export async function discoverSkills(options: DiscoveryOptions): Promise<SkillsModel> {
  const globalSources = getGlobalSkillSources(options.includeCompatibility);
  const localSources = getLocalSkillSources(options.workspaceFolders, options.includeCompatibility, globalSources);

  const [globalSkills, localSkills, agentsFiles] = await Promise.all([
    scanSources(globalSources, options.log),
    scanSources(localSources, options.log),
    discoverAgentsFiles(options.workspaceFolders),
  ]);

  return { globalSkills, localSkills, agentsFiles };
}
