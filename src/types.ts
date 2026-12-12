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
  inclusion?: SteeringInclusion;
  inclusionPatterns?: string[];
  steeringName?: string;
  steeringDescription?: string;
  origin?: 'steering' | 'kiro';
}

export type SteeringInclusion = 'always' | 'fileMatch' | 'manual' | 'auto';

export type AgentMode = 'primary' | 'subagent' | 'all';

export interface AgentEntry {
  id: string;
  scope: McpScope;
  description?: string;
  mode?: AgentMode;
  model?: string;
  hidden?: boolean;
  disabled?: boolean;
  source: 'file' | 'config';
  filePath: string;
  configLabel: string;
  mtimeMs?: number;
}

export interface HookEntry {
  id: string;
  scope: McpScope;
  name: string;
  description?: string;
  trigger: string;
  matcher?: string;
  actionType: string;
  command?: string;
  prompt?: string;
  timeout?: number;
  enabled: boolean;
  filePath: string;
  configLabel: string;
}

export type SpecFileKind = 'requirements' | 'bugfix' | 'design' | 'tasks' | 'other';

export interface SpecFileEntry {
  kind: SpecFileKind;
  fileName: string;
  filePath: string;
}

export interface SpecEntry {
  id: string;
  scope: McpScope;
  title?: string;
  directory: string;
  origin: 'opencode' | 'kiro';
  files: SpecFileEntry[];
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

/** Skill integrada en OpenCode: no procede de disco ni de la configuración. */
export interface BuiltinSkillEntry {
  id: string;
  name: string;
  description?: string;
}

/** Agente integrado en OpenCode: no procede de disco ni de la configuración. */
export interface BuiltinAgentEntry {
  id: string;
  mode: AgentMode;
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
  coreSkills: BuiltinSkillEntry[];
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
  agentsCatalog: AgentEntry[];
  coreAgents: BuiltinAgentEntry[];
  agentIssues: ConfigIssue[];
  hooks: HookEntry[];
  hookIssues: ConfigIssue[];
  specs: SpecEntry[];
  specIssues: ConfigIssue[];
  defaultModel?: string;
  defaultAgent?: string;
  problems: Problem[];
}
