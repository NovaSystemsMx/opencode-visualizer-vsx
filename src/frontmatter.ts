export type FrontmatterValue = string | Record<string, string>;

export type Frontmatter = Record<string, FrontmatterValue>;

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if (first === '"' && last === '"') {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
    if (first === "'" && last === "'") {
      return trimmed.slice(1, -1).replace(/''/g, "'");
    }
  }
  return trimmed;
}

/**
 * Parser deliberadamente pequeño: solo necesita name, description y
 * metadata.opencode/autoinvoke. No pretende cubrir todo YAML.
 */
export function parseFrontmatter(text: string): Frontmatter {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines.length === 0 || lines[0].trim() !== '---') {
    return {};
  }

  let endIndex = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === '---') {
      endIndex = index;
      break;
    }
  }
  if (endIndex === -1) {
    return {};
  }

  const result: Frontmatter = {};
  let currentKey: string | undefined;

  for (const line of lines.slice(1, endIndex)) {
    if (line.trim().length === 0 || line.trimStart().startsWith('#')) {
      continue;
    }

    const nested = /^\s+([^:\s][^:]*):\s*(.*)$/.exec(line);
    if (nested && currentKey) {
      const parentValue = result[currentKey];
      const parent = typeof parentValue === 'object' ? parentValue : {};
      const key = nested[1].trim();
      const value = unquote(nested[2]);
      parent[key] = value;
      result[currentKey] = parent;
      continue;
    }

    const topLevel = /^([A-Za-z0-9_./-]+):\s*(.*)$/.exec(line);
    if (!topLevel) {
      continue;
    }

    currentKey = topLevel[1].trim();
    const value = unquote(topLevel[2]);
    result[currentKey] = value.length === 0 ? {} : value;
  }

  return result;
}
