export type FrontmatterValue = string | Record<string, string>;

export type Frontmatter = Record<string, FrontmatterValue>;

interface BlockScalar {
  lines: string[];
  nextIndex: number;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if (first === '"' && last === '"') {
      return trimmed
        .slice(1, -1)
        .replace(/\\(["\\n])/g, (_match, character: string) =>
          character === 'n' ? '\n' : character,
        );
    }
    if (first === "'" && last === "'") {
      return trimmed.slice(1, -1).replace(/''/g, "'");
    }
  }
  return trimmed;
}

function readBlockScalar(source: string[], start: number, end: number): BlockScalar {
  const lines: string[] = [];
  let indentation: number | undefined;
  let index = start;

  while (index < end) {
    const line = source[index];

    if (line.trim().length === 0) {
      lines.push('');
      index += 1;
      continue;
    }

    const indentationMatch = /^(\s+)/.exec(line);
    if (!indentationMatch) {
      break;
    }

    const currentIndentation = indentationMatch[1].length;
    if (indentation === undefined) {
      indentation = currentIndentation;
    }
    if (currentIndentation < indentation) {
      break;
    }

    lines.push(line.slice(indentation));
    index += 1;
  }

  return { lines, nextIndex: index };
}

function foldBlockLines(lines: string[], style: '>' | '|'): string {
  if (style === '|') {
    return lines.join('\n');
  }

  let result = '';
  let previousWasEmpty = false;

  for (const line of lines) {
    if (line.length === 0) {
      result += '\n';
      previousWasEmpty = true;
      continue;
    }

    if (result.length === 0) {
      result = line;
    } else if (previousWasEmpty) {
      result += line;
    } else {
      result += ` ${line}`;
    }
    previousWasEmpty = false;
  }

  return result;
}

function applyChomping(value: string, indicator: string): string {
  if (indicator === '-') {
    return value.replace(/\n+$/, '');
  }
  if (indicator === '+') {
    return value;
  }
  return `${value.replace(/\n+$/, '')}\n`;
}

/**
 * Parser deliberadamente pequeño para el subconjunto de YAML que usa
 * Opencode: valores inline, mapas anidados y block scalars (`>`/`|`).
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

  for (let index = 1; index < endIndex; index += 1) {
    const line = lines[index];

    if (line.trim().length === 0 || line.trimStart().startsWith('#')) {
      continue;
    }

    const topLevel = /^([A-Za-z0-9_./-]+):\s*(.*)$/.exec(line);
    if (topLevel) {
      currentKey = topLevel[1].trim();
      const rawValue = topLevel[2].trim();
      const blockIndicator = /^([>|])([+-]?)$/.exec(rawValue);

      if (blockIndicator) {
        const block = readBlockScalar(lines, index + 1, endIndex);
        const folded = foldBlockLines(block.lines, blockIndicator[1] as '>' | '|');
        result[currentKey] = applyChomping(folded, blockIndicator[2]);
        index = block.nextIndex - 1;
        continue;
      }

      result[currentKey] = rawValue.length === 0 ? {} : unquote(rawValue);
      continue;
    }

    const nested = /^\s+([^:\s][^:]*):\s*(.*)$/.exec(line);
    if (nested && currentKey) {
      const parentValue = result[currentKey];
      const parent = typeof parentValue === 'object' ? parentValue : {};
      const key = nested[1].trim();
      parent[key] = unquote(nested[2]);
      result[currentKey] = parent;
    }
  }

  return result;
}
