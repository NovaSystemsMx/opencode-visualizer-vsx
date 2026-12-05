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
}

export interface AgentsFile {
  filePath: string;
  scope: 'global' | 'project';
  label: string;
}

export interface SkillsModel {
  globalSkills: SkillEntry[];
  localSkills: SkillEntry[];
  agentsFiles: AgentsFile[];
}
