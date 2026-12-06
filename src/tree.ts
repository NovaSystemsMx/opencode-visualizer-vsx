import * as vscode from 'vscode';
import { AgentsFile, SkillEntry, SkillsModel } from './types';

export type SectionId = 'skills' | 'agents';

type ScopeId = 'workspace' | 'global';

interface ScopeNode {
  kind: 'scope';
  section: SectionId;
  id: ScopeId;
  label: string;
}

interface SkillNode {
  kind: 'skill';
  skill: SkillEntry;
}

interface AgentsNode {
  kind: 'agents';
  file: AgentsFile;
}

export type TreeNode = ScopeNode | SkillNode | AgentsNode;

const EMPTY_MODEL: SkillsModel = {
  globalSkills: [],
  localSkills: [],
  agentsFiles: [],
};

const MAX_SKILL_DESCRIPTION_LENGTH = 80;

function getSkillDescription(skill: SkillEntry): string | undefined {
  if (!skill.description) {
    return undefined;
  }

  const description = skill.description.replace(/\s+/g, ' ').trim();
  if (description.length === 0) {
    return undefined;
  }
  if (description.toLowerCase() === skill.name.trim().toLowerCase()) {
    return undefined;
  }
  if (description.length <= MAX_SKILL_DESCRIPTION_LENGTH) {
    return description;
  }

  return `${description.slice(0, MAX_SKILL_DESCRIPTION_LENGTH - 1).trimEnd()}…`;
}

export class SkillsModelStore {
  private readonly changeEmitter = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changeEmitter.event;

  private model: SkillsModel = EMPTY_MODEL;
  private refreshing = false;

  constructor(
    private readonly loadModel: () => Promise<SkillsModel>,
    private readonly log: vscode.OutputChannel,
  ) {}

  get current(): SkillsModel {
    return this.model;
  }

  async refresh(): Promise<void> {
    if (this.refreshing) {
      return;
    }

    this.refreshing = true;
    try {
      this.model = await this.loadModel();
    } catch (error) {
      this.log.appendLine(`Error al descubrir skills: ${String(error)}`);
    } finally {
      this.refreshing = false;
      this.changeEmitter.fire();
    }
  }
}

export class SectionTreeDataProvider implements vscode.TreeDataProvider<TreeNode> {
  readonly onDidChangeTreeData: vscode.Event<TreeNode | undefined | void> = (listener, thisArgs, disposables) =>
    this.store.onDidChange(() => listener(undefined), thisArgs, disposables);

  constructor(
    private readonly section: SectionId,
    private readonly store: SkillsModelStore,
  ) {}

  getChildren(element?: TreeNode): TreeNode[] {
    if (!element) {
      return [
        { kind: 'scope', section: this.section, id: 'workspace', label: 'Workspace' },
        { kind: 'scope', section: this.section, id: 'global', label: 'Global' },
      ];
    }

    if (element.kind !== 'scope') {
      return [];
    }

    if (this.section === 'skills') {
      const skills = element.id === 'workspace' ? this.store.current.localSkills : this.store.current.globalSkills;
      return skills.map((skill) => ({ kind: 'skill', skill }));
    }

    const files = this.store.current.agentsFiles.filter((file) =>
      element.id === 'global' ? file.scope === 'global' : file.scope === 'project',
    );
    return files.map((file) => ({ kind: 'agents', file }));
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    if (element.kind === 'scope') {
      return this.createScopeItem(element);
    }
    if (element.kind === 'skill') {
      return this.createSkillItem(element.skill);
    }
    return this.createAgentsItem(element.file);
  }

  private countFor(scope: ScopeId): number {
    if (this.section === 'skills') {
      return scope === 'workspace' ? this.store.current.localSkills.length : this.store.current.globalSkills.length;
    }
    return this.store.current.agentsFiles.filter((file) =>
      scope === 'global' ? file.scope === 'global' : file.scope === 'project',
    ).length;
  }

  private createScopeItem(node: ScopeNode): vscode.TreeItem {
    const count = this.countFor(node.id);
    const item = new vscode.TreeItem(
      node.label,
      count > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None,
    );

    item.id = `scope:${node.section}:${node.id}`;
    item.description = String(count);
    item.contextValue = 'opencodeScope';
    item.iconPath = new vscode.ThemeIcon(node.id === 'workspace' ? 'folder' : 'globe');

    return item;
  }

  private createSkillItem(skill: SkillEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(skill.name, vscode.TreeItemCollapsibleState.None);

    item.id = `skill:${skill.scope}:${skill.id}:${skill.filePath}`;
    item.description = getSkillDescription(skill);
    item.contextValue = 'opencodeSkill';
    item.iconPath = new vscode.ThemeIcon('symbol-method');
    item.tooltip = this.createSkillTooltip(skill);
    item.command = {
      command: 'opencodeSkillVisualizer.openFile',
      title: 'Abrir SKILL.md',
      arguments: [vscode.Uri.file(skill.filePath)],
    };

    return item;
  }

  private createSkillTooltip(skill: SkillEntry): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${skill.id}**`);

    if (skill.name !== skill.id) {
      tooltip.appendMarkdown(`\n\n${skill.name}`);
    }
    if (skill.description) {
      tooltip.appendMarkdown(`\n\n${skill.description}`);
    }

    tooltip.appendMarkdown(`\n\nOrigen: \`${skill.source.label}\``);
    tooltip.appendMarkdown(`\n\nArchivo: \`${skill.filePath}\``);

    return tooltip;
  }

  private createAgentsItem(file: AgentsFile): vscode.TreeItem {
    const item = new vscode.TreeItem('AGENTS.md', vscode.TreeItemCollapsibleState.None);

    item.id = `agents:${file.filePath}`;
    item.description = file.scope === 'global' ? 'global' : file.label;
    item.contextValue = 'opencodeAgents';
    item.iconPath = new vscode.ThemeIcon('file-text');
    item.tooltip = new vscode.MarkdownString(`\`${file.filePath}\``);
    item.command = {
      command: 'opencodeSkillVisualizer.openFile',
      title: 'Abrir AGENTS.md',
      arguments: [vscode.Uri.file(file.filePath)],
    };

    return item;
  }
}
