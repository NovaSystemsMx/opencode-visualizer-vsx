import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Log } from './discovery';
import { McpConfigIssue, McpScope, McpServer, Problem } from './types';

const CONFIG_FILE_NAMES = ['opencode.json', 'opencode.jsonc'];
const MANIFEST_SCHEMA_URL = 'https://opencode.ai/config.json';

export interface McpConfigFile {
  filePath: string;
  scope: McpScope;
  label: string;
}

function displayPath(value: string): string {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(value);
  if (resolved.toLowerCase().startsWith(home.toLowerCase())) {
    return `~${resolved.slice(home.length)}`;
  }
  return resolved;
}

export function getGlobalMcpConfigDirectory(): string {
  return path.join(os.homedir(), '.config', 'opencode');
}

export function getGlobalMcpConfigCandidates(): string[] {
  return CONFIG_FILE_NAMES.map((name) => path.join(getGlobalMcpConfigDirectory(), name));
}

export function getWorkspaceMcpConfigCandidates(folder: string): string[] {
  return [
    path.join(folder, 'opencode.json'),
    path.join(folder, 'opencode.jsonc'),
    path.join(folder, '.opencode', 'opencode.json'),
    path.join(folder, '.opencode', 'opencode.jsonc'),
  ];
}

export function getMcpConfigFiles(workspaceFolders: string[]): McpConfigFile[] {
  const files: McpConfigFile[] = [];
  const seen = new Set<string>();

  const add = (filePath: string, scope: McpScope): void => {
    const key = path.resolve(filePath).toLowerCase();
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    files.push({ filePath, scope, label: displayPath(filePath) });
  };

  for (const name of CONFIG_FILE_NAMES) {
    add(path.join(getGlobalMcpConfigDirectory(), name), 'global');
  }

  for (const folder of workspaceFolders) {
    for (const name of CONFIG_FILE_NAMES) {
      add(path.join(folder, name), 'workspace');
      add(path.join(folder, '.opencode', name), 'workspace');
    }
  }

  return files;
}

export function createMcpConfigSkeleton(): string {
  return `{\n  "$schema": "${MANIFEST_SCHEMA_URL}",\n  "mcp": {\n    "servers": {}\n  }\n}\n`;
}

function stripComments(input: string): string {
  let result = '';
  let inString = false;
  let escaped = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (inLineComment) {
      if (char === '\n') {
        inLineComment = false;
        result += char;
      }
      continue;
    }

    if (inBlockComment) {
      if (char === '*' && next === '/') {
        inBlockComment = false;
        index += 1;
      }
      continue;
    }

    if (inString) {
      result += char;
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
      continue;
    }
    if (char === '/' && next === '/') {
      inLineComment = true;
      index += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      inBlockComment = true;
      index += 1;
      continue;
    }

    result += char;
  }

  return result;
}

function stripTrailingCommas(input: string): string {
  let result = '';
  let inString = false;
  let escaped = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];

    if (inString) {
      result += char;
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
      continue;
    }

    if (char === ',') {
      let nextIndex = index + 1;
      while (nextIndex < input.length && /\s/.test(input[nextIndex])) {
        nextIndex += 1;
      }
      if (input[nextIndex] === '}' || input[nextIndex] === ']') {
        continue;
      }
    }

    result += char;
  }

  return result;
}

export function parseJsonc(raw: string): unknown {
  const withoutBom = raw.replace(/^\uFEFF/, '');
  return JSON.parse(stripTrailingCommas(stripComments(withoutBom)));
}

function describeServer(value: Record<string, unknown>): { type: 'local' | 'remote'; detail?: string } {
  const command = Array.isArray(value.command)
    ? value.command.filter((part): part is string => typeof part === 'string').join(' ')
    : undefined;
  const url = typeof value.url === 'string' ? value.url : undefined;

  if (value.type === 'remote' || (!command && url)) {
    return { type: 'remote', detail: url };
  }
  return { type: 'local', detail: command };
}

function toServer(
  name: string,
  value: unknown,
  config: McpConfigFile,
  mtimeMs?: number,
): McpServer | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const { type, detail } = describeServer(record);

  return {
    name,
    scope: config.scope,
    type,
    detail,
    disabled: record.disabled === true,
    filePath: config.filePath,
    configLabel: config.label,
    mtimeMs,
  };
}

interface ConfigContents {
  raw: string;
  mtimeMs?: number;
}

async function readConfig(filePath: string): Promise<ConfigContents | undefined> {
  try {
    const [raw, stat] = await Promise.all([fs.readFile(filePath, 'utf8'), fs.stat(filePath)]);
    return { raw, mtimeMs: stat.mtimeMs };
  } catch {
    return undefined;
  }
}

export interface McpDiscoveryResult {
  servers: McpServer[];
  issues: McpConfigIssue[];
  defaults: OpenCodeDefaults;
}

export interface OpenCodeDefaults {
  model?: string;
  agent?: string;
}

export async function discoverMcpServers(
  workspaceFolders: string[],
  log: Log,
  problems: Problem[],
): Promise<McpDiscoveryResult> {
  const servers = new Map<string, McpServer>();
  const issues: McpConfigIssue[] = [];
  const defaults: OpenCodeDefaults = {};

  const addIssue = (
    config: McpConfigFile,
    severity: McpConfigIssue['severity'],
    message: string,
  ): void => {
    issues.push({
      filePath: config.filePath,
      fileName: path.basename(config.filePath),
      scope: config.scope,
      severity,
      message,
    });
    problems.push({ filePath: config.filePath, severity, message });
  };

  for (const config of getMcpConfigFiles(workspaceFolders)) {
    const contents = await readConfig(config.filePath);
    if (contents === undefined) {
      continue;
    }

    let parsed: unknown;
    try {
      parsed = parseJsonc(contents.raw);
    } catch (error) {
      log(`No se pudo interpretar ${config.filePath}: ${String(error)}`);
      addIssue(config, 'error', `No se pudo interpretar el JSON: ${String(error)}`);
      continue;
    }

    const mcpSection = (parsed as { mcp?: { servers?: unknown } } | undefined)?.mcp;
    const serversSection = mcpSection?.servers;

    const root =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : undefined;
    if (root) {
      if (typeof root.model === 'string' && root.model.trim().length > 0) {
        defaults.model = root.model.trim();
      }
      if (typeof root.default_agent === 'string' && root.default_agent.trim().length > 0) {
        defaults.agent = root.default_agent.trim();
      }
    }

    if (serversSection === undefined) {
      continue;
    }
    if (!serversSection || typeof serversSection !== 'object' || Array.isArray(serversSection)) {
      addIssue(config, 'warning', 'La sección mcp.servers no es un objeto válido.');
      continue;
    }

    for (const [name, value] of Object.entries(serversSection as Record<string, unknown>)) {
      const server = toServer(name, value, config, contents.mtimeMs);
      if (server) {
        servers.set(`${server.scope}:${server.name}`, server);
      } else {
        addIssue(config, 'warning', `El servidor MCP "${name}" no tiene una configuración válida.`);
      }
    }
  }

  return {
    servers: [...servers.values()].sort((left, right) => left.name.localeCompare(right.name)),
    issues: issues.sort(
      (left, right) =>
        left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
    ),
    defaults,
  };
}

export interface McpServerInput {
  type: 'local' | 'remote';
  command?: string[];
  url?: string;
  environment?: Record<string, string>;
  headers?: Record<string, string>;
}

export function buildMcpServerConfig(input: McpServerInput): Record<string, unknown> {
  if (input.type === 'remote') {
    const value: Record<string, unknown> = { type: 'remote', url: input.url ?? '' };
    if (input.headers && Object.keys(input.headers).length > 0) {
      value.headers = input.headers;
    }
    return value;
  }

  const value: Record<string, unknown> = { type: 'local', command: input.command ?? [] };
  if (input.environment && Object.keys(input.environment).length > 0) {
    value.environment = input.environment;
  }
  return value;
}

export function createMcpConfigWithServer(name: string, value: unknown): string {
  const config = {
    $schema: MANIFEST_SCHEMA_URL,
    mcp: { servers: { [name]: value } },
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

type JsoncTokenType = '{' | '}' | '[' | ']' | ':' | ',' | 'string' | 'value' | 'comment';

interface JsoncToken {
  type: JsoncTokenType;
  start: number;
  end: number;
  value?: string;
}

function tokenizeJsonc(input: string): JsoncToken[] {
  const tokens: JsoncToken[] = [];
  let index = 0;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === '/' && input[index + 1] === '/') {
      const start = index;
      index += 2;
      while (index < input.length && input[index] !== '\n') {
        index += 1;
      }
      tokens.push({ type: 'comment', start, end: index });
      continue;
    }

    if (char === '/' && input[index + 1] === '*') {
      const start = index;
      index += 2;
      while (index < input.length && !(input[index] === '*' && input[index + 1] === '/')) {
        index += 1;
      }
      index = Math.min(index + 2, input.length);
      tokens.push({ type: 'comment', start, end: index });
      continue;
    }

    if (char === '"') {
      const start = index;
      index += 1;
      let value = '';
      while (index < input.length) {
        const current = input[index];
        if (current === '\\') {
          value += current;
          if (index + 1 < input.length) {
            value += input[index + 1];
            index += 2;
          } else {
            index += 1;
          }
          continue;
        }
        if (current === '"') {
          index += 1;
          break;
        }
        value += current;
        index += 1;
      }
      tokens.push({ type: 'string', start, end: index, value });
      continue;
    }

    if (char === '{' || char === '}' || char === '[' || char === ']' || char === ':' || char === ',') {
      tokens.push({ type: char, start: index, end: index + 1 });
      index += 1;
      continue;
    }

    const start = index;
    while (index < input.length && !/[\s{}\[\]:,"\/]/.test(input[index])) {
      index += 1;
    }
    if (index === start) {
      index += 1;
    }
    tokens.push({ type: 'value', start, end: index });
  }

  return tokens;
}

interface ServersSpan {
  open: number;
  close: number;
}

function findServersSpan(input: string): ServersSpan | undefined {
  const tokens = tokenizeJsonc(input);
  const stack: Array<{ kind: 'object' | 'array'; key?: string }> = [];
  let pendingKey: string | undefined;
  let open: number | undefined;
  let close: number | undefined;
  let targetDepth = 0;

  for (const token of tokens) {
    if (token.type === '{' || token.type === '[') {
      const key = token.type === '{' ? pendingKey : undefined;
      pendingKey = undefined;
      const parent = stack[stack.length - 1];
      const grandparent = stack[stack.length - 2];

      stack.push({ kind: token.type === '{' ? 'object' : 'array', key });

      if (
        token.type === '{' &&
        open === undefined &&
        key === 'servers' &&
        stack.length === 3 &&
        parent?.kind === 'object' &&
        parent.key === 'mcp' &&
        grandparent?.kind === 'object' &&
        grandparent.key === undefined
      ) {
        open = token.start;
        targetDepth = stack.length;
      }
      continue;
    }

    if (token.type === '}' || token.type === ']') {
      if (open !== undefined && stack.length === targetDepth) {
        close = token.start;
        break;
      }
      stack.pop();
      pendingKey = undefined;
      continue;
    }

    if (token.type === ',') {
      pendingKey = undefined;
      continue;
    }

    if (token.type === 'string') {
      const top = stack[stack.length - 1];
      if (top?.kind === 'object') {
        pendingKey = token.value;
      }
    }
  }

  if (open === undefined || close === undefined) {
    return undefined;
  }
  return { open, close };
}

function getServersObject(parsed: unknown): Record<string, unknown> | undefined {
  const servers = (parsed as { mcp?: { servers?: unknown } } | undefined)?.mcp?.servers;
  if (!servers || typeof servers !== 'object' || Array.isArray(servers)) {
    return undefined;
  }
  return servers as Record<string, unknown>;
}

interface ObjectProperty {
  name: string;
  keyStart: number;
  keyEnd: number;
  valueStart: number;
  valueEnd: number;
  valueType: JsoncTokenType;
  objectOpen?: number;
  objectClose?: number;
}

function getSignificantTokens(input: string): JsoncToken[] {
  return tokenizeJsonc(input).filter((token) => token.type !== 'comment');
}

function findObjectProperties(input: string, open: number, close: number): ObjectProperty[] {
  const tokens = getSignificantTokens(input).filter((token) => token.start > open && token.end <= close);
  const properties: ObjectProperty[] = [];
  let index = 0;

  while (index < tokens.length) {
    const keyToken = tokens[index];
    if (keyToken.type !== 'string' || tokens[index + 1]?.type !== ':') {
      index += 1;
      continue;
    }

    const valueToken = tokens[index + 2];
    if (!valueToken) {
      break;
    }

    let endIndex = index + 2;
    let objectOpen: number | undefined;
    let objectClose: number | undefined;

    if (valueToken.type === '{' || valueToken.type === '[') {
      const closingType = valueToken.type === '{' ? '}' : ']';
      let depth = 0;
      while (endIndex < tokens.length) {
        const current = tokens[endIndex];
        if (current.type === valueToken.type) {
          depth += 1;
        } else if (current.type === closingType) {
          depth -= 1;
          if (depth === 0) {
            break;
          }
        }
        endIndex += 1;
      }
      if (endIndex >= tokens.length) {
        break;
      }
      if (valueToken.type === '{') {
        objectOpen = valueToken.start;
        objectClose = tokens[endIndex].start;
      }
    }

    properties.push({
      name: keyToken.value ?? '',
      keyStart: keyToken.start,
      keyEnd: keyToken.end,
      valueStart: valueToken.start,
      valueEnd: tokens[endIndex].end,
      valueType: valueToken.type,
      objectOpen,
      objectClose,
    });
    index = endIndex + 1;
  }

  return properties;
}

function insertProperty(
  input: string,
  open: number,
  close: number,
  name: string,
  value: unknown,
): string {
  const content = input.slice(open + 1, close);

  if (!content.includes('\n')) {
    const leading = /^\s*/.exec(content)?.[0] ?? '';
    const rest = content.slice(leading.length);
    const entry = `${JSON.stringify(name)}: ${JSON.stringify(value)}`;
    const separator = leading.length > 0 ? ' ' : '';
    const insertion = rest.length > 0 ? `${entry}, ` : entry;
    return `${input.slice(0, open + 1)}${separator}${insertion}${rest}${input.slice(close)}`;
  }

  const lineStart = input.lastIndexOf('\n', open - 1) + 1;
  const lineIndentMatch = /^[ \t]*/.exec(input.slice(lineStart, open));
  const lineIndent = lineIndentMatch ? lineIndentMatch[0] : '';

  const newlineIndex = content.indexOf('\n');
  const afterNewline = newlineIndex >= 0 ? content.slice(newlineIndex + 1) : '';
  const propertyIndentMatch = /^([ \t]+)"/m.exec(afterNewline);
  const propertyIndent = propertyIndentMatch ? propertyIndentMatch[1] : `${lineIndent}  `;

  const serialized = JSON.stringify(value, null, 2) ?? '{}';
  const indentedValue = serialized
    .split('\n')
    .map((line, index) => (index === 0 ? line : `${propertyIndent}${line}`))
    .join('\n');
  const entry = `${propertyIndent}${JSON.stringify(name)}: ${indentedValue}`;
  const hasExisting = findObjectProperties(input, open, close).length > 0;
  const insertion = hasExisting ? `\n${entry},` : `\n${entry}\n${lineIndent}`;

  return `${input.slice(0, open + 1)}${insertion}${input.slice(open + 1)}`;
}

interface ServerEntry {
  serversOpen: number;
  serversClose: number;
  property: ObjectProperty;
}

function findServerEntry(input: string, name: string): ServerEntry | undefined {
  const span = findServersSpan(input);
  if (!span) {
    return undefined;
  }

  const property = findObjectProperties(input, span.open, span.close).find((entry) => entry.name === name);
  if (!property) {
    return undefined;
  }

  return { serversOpen: span.open, serversClose: span.close, property };
}

/**
 * Inserta un servidor en el objeto `mcp.servers` conservando comentarios y
 * comas finales. Devuelve `undefined` si no encuentra la estructura.
 */
export function upsertMcpServer(raw: string, name: string, value: unknown): string | undefined {
  let parsed: unknown;
  try {
    parsed = parseJsonc(raw);
  } catch {
    return undefined;
  }

  const servers = getServersObject(parsed);
  if (!servers || Object.prototype.hasOwnProperty.call(servers, name)) {
    return undefined;
  }

  const span = findServersSpan(raw);
  if (!span) {
    return undefined;
  }

  return insertProperty(raw, span.open, span.close, name, value);
}

/**
 * Activa o desactiva un servidor cambiando `disabled` en su entrada y
 * conservando el resto del archivo, incluidos los comentarios.
 */
export function setMcpServerDisabled(raw: string, name: string, disabled: boolean): string | undefined {
  const entry = findServerEntry(raw, name);
  if (entry?.property.objectOpen === undefined || entry.property.objectClose === undefined) {
    return undefined;
  }

  const properties = findObjectProperties(raw, entry.property.objectOpen, entry.property.objectClose);
  const current = properties.find((property) => property.name === 'disabled');

  let output: string;
  if (current) {
    output = `${raw.slice(0, current.valueStart)}${disabled ? 'true' : 'false'}${raw.slice(current.valueEnd)}`;
  } else if (disabled) {
    output = insertProperty(raw, entry.property.objectOpen, entry.property.objectClose, 'disabled', true);
  } else {
    output = raw;
  }

  try {
    const servers = getServersObject(parseJsonc(output));
    const server = servers?.[name];
    if (!server || typeof server !== 'object' || Array.isArray(server)) {
      return undefined;
    }
    const actual = (server as Record<string, unknown>).disabled === true;
    if (actual !== disabled) {
      return undefined;
    }
  } catch {
    return undefined;
  }

  return output;
}

/**
 * Elimina la entrada de un servidor de `mcp.servers` ajustando la coma
 * necesaria y conservando el resto del archivo.
 */
export function removeMcpServer(raw: string, name: string): string | undefined {
  const entry = findServerEntry(raw, name);
  if (!entry) {
    return undefined;
  }

  const properties = findObjectProperties(raw, entry.serversOpen, entry.serversClose);
  const property = properties.find((item) => item.name === name);
  if (!property) {
    return undefined;
  }

  const tokens = getSignificantTokens(raw);
  const next = tokens.find((token) => token.start >= property.valueEnd);
  const previous = [...tokens].reverse().find((token) => token.end <= property.keyStart);

  let start = property.keyStart;
  let end = property.valueEnd;

  if (next?.type === ',') {
    end = next.end;
  } else if (previous?.type === ',') {
    start = previous.start;
  }

  const lineStart = raw.lastIndexOf('\n', start - 1) + 1;
  if (/^[ \t]*$/.test(raw.slice(lineStart, start))) {
    start = lineStart;
  }
  const trailingLine = /^[ \t]*\r?\n/.exec(raw.slice(end));
  if (trailingLine) {
    end += trailingLine[0].length;
  }

  const output = `${raw.slice(0, start)}${raw.slice(end)}`;

  try {
    const servers = getServersObject(parseJsonc(output));
    if (!servers || Object.prototype.hasOwnProperty.call(servers, name)) {
      return undefined;
    }
  } catch {
    return undefined;
  }

  return output;
}

export async function readConfiguredServerNames(filePath: string): Promise<string[]> {
  const contents = await readConfig(filePath);
  if (!contents) {
    return [];
  }
  try {
    const servers = getServersObject(parseJsonc(contents.raw));
    return servers ? Object.keys(servers) : [];
  } catch {
    return [];
  }
}
