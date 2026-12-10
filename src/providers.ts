import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { Log } from './discovery';
import { getMcpConfigFiles, parseJsonc } from './mcp';
import type { ConfigIssue, PermissionRule, ProviderEntry, ProviderModel } from './types';

export interface ProvidersDiscoveryResult {
  providers: ProviderEntry[];
  providerIssues: ConfigIssue[];
  permissions: PermissionRule[];
  permissionIssues: ConfigIssue[];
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

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function readModels(value: unknown): ProviderModel[] {
  const record = asRecord(value);
  if (!record) {
    return [];
  }

  const models: ProviderModel[] = [];
  for (const [id, raw] of Object.entries(record)) {
    const model = asRecord(raw);
    models.push({
      id,
      name: readString(model?.name),
      modelID: readString(model?.modelID),
      disabled: typeof model?.disabled === 'boolean' ? model.disabled : undefined,
    });
  }

  return models.sort((left, right) => (left.name ?? left.id).localeCompare(right.name ?? right.id));
}

function mergeModels(base: ProviderModel[], next: ProviderModel[]): ProviderModel[] {
  const merged = new Map<string, ProviderModel>(base.map((model) => [model.id, model]));

  for (const model of next) {
    const existing = merged.get(model.id);
    merged.set(
      model.id,
      existing
        ? {
            id: model.id,
            name: model.name ?? existing.name,
            modelID: model.modelID ?? existing.modelID,
            disabled: model.disabled ?? existing.disabled,
          }
        : model,
    );
  }

  return [...merged.values()].sort((left, right) =>
    (left.name ?? left.id).localeCompare(right.name ?? right.id),
  );
}

function toProvider(
  id: string,
  value: unknown,
  scope: ProviderEntry['scope'],
  filePath: string,
  configLabel: string,
  mtimeMs?: number,
): ProviderEntry | undefined {
  const record = asRecord(value);
  if (!record) {
    return undefined;
  }

  const settings = asRecord(record.settings);

  return {
    id,
    scope,
    name: readString(record.name),
    packageName: readString(record.package),
    baseURL: readString(settings?.baseURL),
    models: readModels(record.models),
    filePath,
    configLabel,
    mtimeMs,
  };
}

function readPermissions(
  value: unknown,
  scope: PermissionRule['scope'],
  filePath: string,
  configLabel: string,
  startIndex: number,
): PermissionRule[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const rules: PermissionRule[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const action = readString(record?.action);
    const resource = readString(record?.resource);
    const effect = readString(record?.effect);
    if (!action || !resource || !effect) {
      continue;
    }
    rules.push({
      scope,
      action,
      resource,
      effect,
      index: startIndex + rules.length,
      filePath,
      configLabel,
    });
  }

  return rules;
}

/**
 * Lee `providers` y `permissions` de los mismos archivos de configuración que
 * MCP, respetando el scope y la precedencia de `.opencode` sobre el archivo
 * directo. No emite diagnósticos: los avisos se muestran en su propia vista.
 */
export async function discoverProvidersAndPermissions(
  workspaceFolders: string[],
  log: Log,
): Promise<ProvidersDiscoveryResult> {
  const providers = new Map<string, ProviderEntry>();
  const providerIssues: ConfigIssue[] = [];
  const permissions: PermissionRule[] = [];
  const permissionIssues: ConfigIssue[] = [];
  const permissionCounts = new Map<string, number>();

  const addIssue = (
    target: ConfigIssue[],
    scope: ConfigIssue['scope'],
    filePath: string,
    severity: ConfigIssue['severity'],
    message: string,
  ): void => {
    target.push({
      filePath,
      fileName: path.basename(filePath),
      scope,
      severity,
      message,
    });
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
      addIssue(
        providerIssues,
        config.scope,
        config.filePath,
        'error',
        `No se pudo interpretar el JSON: ${String(error)}`,
      );
      addIssue(
        permissionIssues,
        config.scope,
        config.filePath,
        'error',
        `No se pudo interpretar el JSON: ${String(error)}`,
      );
      continue;
    }

    const root = asRecord(parsed);
    if (!root) {
      continue;
    }

    if (root.providers !== undefined) {
      const section = asRecord(root.providers);
      if (!section) {
        addIssue(
          providerIssues,
          config.scope,
          config.filePath,
          'warning',
          'La sección providers no es un objeto válido.',
        );
      } else {
        for (const [id, value] of Object.entries(section)) {
          const provider = toProvider(
            id,
            value,
            config.scope,
            config.filePath,
            config.label,
            contents.mtimeMs,
          );
          if (provider) {
            const key = `${provider.scope}:${provider.id}`;
            const existing = providers.get(key);
            providers.set(
              key,
              existing
                ? {
                    ...existing,
                    name: provider.name ?? existing.name,
                    packageName: provider.packageName ?? existing.packageName,
                    baseURL: provider.baseURL ?? existing.baseURL,
                    models: mergeModels(existing.models, provider.models),
                    filePath: provider.filePath,
                    configLabel: provider.configLabel,
                    mtimeMs: provider.mtimeMs,
                  }
                : provider,
            );
          } else {
            addIssue(
              providerIssues,
              config.scope,
              config.filePath,
              'warning',
              `El provider "${id}" no tiene una configuración válida.`,
            );
          }
        }
      }
    }

    if (root.permissions !== undefined) {
      if (!Array.isArray(root.permissions)) {
        addIssue(
          permissionIssues,
          config.scope,
          config.filePath,
          'warning',
          'La sección permissions no es una lista válida.',
        );
      } else {
        const startIndex = permissionCounts.get(config.scope) ?? 0;
        const rules = readPermissions(
          root.permissions,
          config.scope,
          config.filePath,
          config.label,
          startIndex,
        );
        if (rules.length < root.permissions.length) {
          addIssue(
            permissionIssues,
            config.scope,
            config.filePath,
            'warning',
            'Hay reglas de permisos incompletas: se omiten las que no tienen action, resource y effect.',
          );
        }
        permissionCounts.set(config.scope, startIndex + rules.length);
        permissions.push(...rules);
      }
    }
  }

  return {
    providers: [...providers.values()].sort((left, right) =>
      (left.name ?? left.id).localeCompare(right.name ?? right.id),
    ),
    providerIssues: sortIssues(providerIssues),
    permissions,
    permissionIssues: sortIssues(permissionIssues),
  };
}

function sortIssues(issues: ConfigIssue[]): ConfigIssue[] {
  return issues.sort(
    (left, right) =>
      left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
  );
}
