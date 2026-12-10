export type SkillScope = 'global' | 'local';

export type SkillSourceKind = 'opencode' | 'claude' | 'agents';

export interface SkillSource {
  dir: string;
  scope: SkillScope;
  kind: SkillSourceKind;
  label: string;
}

export interface SkillEntry {
  id: string;
  name: string;
  description?: string;
  filePath: string;
  dirPath: string;
  scope: SkillScope;
  source: SkillSource;
  relativePath: string;
  mtimeMs?: number;
  favorite?: boolean;
}

export interface AgentsFile {
  filePath: string;
  fileName: string;
  scope: 'global' | 'project';
  label: string;
  mtimeMs?: number;
}

export type McpScope = 'global' | 'workspace';

export interface McpServer {
  name: string;
  scope: McpScope;
  type: 'local' | 'remote';
  detail?: string;
  disabled: boolean;
  filePath: string;
  configLabel: string;
  mtimeMs?: number;
}

export interface ConfigIssue {
  filePath: string;
  fileName: string;
  scope: McpScope;
  severity: ProblemSeverity;
  message: string;
}

export type McpConfigIssue = ConfigIssue;

export interface ProviderModel {
  id: string;
  name?: string;
  modelID?: string;
  disabled?: boolean;
}

export interface ProviderEntry {
  id: string;
  scope: McpScope;
  name?: string;
  packageName?: string;
  baseURL?: string;
  models: ProviderModel[];
  filePath: string;
  configLabel: string;
  mtimeMs?: number;
}

export interface PermissionRule {
  scope: McpScope;
  action: string;
  resource: string;
  effect: string;
  index: number;
  filePath: string;
  configLabel: string;
}

export interface CommandEntry {
  id: string;
  scope: McpScope;
  description?: string;
  agent?: string;
  model?: string;
  subagent?: boolean;
  source: 'file' | 'config';
  filePath: string;
  configLabel: string;
  mtimeMs?: number;
}

export interface BuiltinCommandEntry {
  id: string;
  description?: string;
}

export type ProblemSeverity = 'error' | 'warning' | 'info';

export interface Problem {
  filePath: string;
  message: string;
  severity: ProblemSeverity;
}

export interface SkillsModel {
  globalSkills: SkillEntry[];
  localSkills: SkillEntry[];
  agentsFiles: AgentsFile[];
  mcpServers: McpServer[];
  mcpIssues: McpConfigIssue[];
  providers: ProviderEntry[];
  providerIssues: ConfigIssue[];
  permissions: PermissionRule[];
  permissionIssues: ConfigIssue[];
  commands: CommandEntry[];
  coreCommands: BuiltinCommandEntry[];
  commandIssues: ConfigIssue[];
  defaultModel?: string;
  defaultAgent?: string;
  problems: Problem[];
}
