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

export interface McpConfigIssue {
  filePath: string;
  fileName: string;
  scope: McpScope;
  severity: ProblemSeverity;
  message: string;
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
  defaultModel?: string;
  defaultAgent?: string;
  problems: Problem[];
}
