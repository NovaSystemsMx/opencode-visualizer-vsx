import * as vscode from 'vscode';
import { AgentsFile, SkillEntry, SkillsModel } from './types';

type GroupId = 'global' | 'local' | 'agents';

interface GroupNode {
  kind: 'group';
  id: GroupId;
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

export type TreeNode = GroupNode | SkillNode | AgentsNode;

const EMPTY_MODEL: SkillsModel = {
  globalSkills: [],
  localSkills: [],
  agentsFiles: [],
};

export class SkillsTreeDataProvider implements vscode.TreeDataProvider<TreeNode> {
  private readonly changeEmitter = new vscode.EventEmitter<TreeNode | undefined | void>();
  readonly onDidChangeTreeData = this.changeEmitter.event;

  private model: SkillsModel = EMPTY_MODEL;
  private refreshing = false;

  constructor(
    private readonly loadModel: () => Promise<SkillsModel>,
    private readonly log: vscode.OutputChannel,
  ) {}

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

  getChildren(element?: TreeNode): TreeNode[] {
    if (!element) {
      return [
        { kind: 'group', id: 'global', label: 'Global' },
        { kind: 'group', id: 'local', label: 'Local' },
        { kind: 'group', id: 'agents', label: 'AGENTS.md' },
      ];
    }

    if (element.kind !== 'group') {
      return [];
    }

    switch (element.id) {
      case 'global':
        return this.model.globalSkills.map((skill) => ({ kind: 'skill', skill }));
      case 'local':
        return this.model.localSkills.map((skill) => ({ kind: 'skill', skill }));
      case 'agents':
        return this.model.agentsFiles.map((file) => ({ kind: 'agents', file }));
      default:
        return [];
    }
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    if (element.kind === 'group') {
      return this.createGroupItem(element);
    }
    if (element.kind === 'skill') {
      return this.createSkillItem(element.skill);
    }
    return this.createAgentsItem(element.file);
  }

  private countFor(id: GroupId): number {
    switch (id) {
      case 'global':
        return this.model.globalSkills.length;
      case 'local':
        return this.model.localSkills.length;
      case 'agents':
        return this.model.agentsFiles.length;
    }
  }

  private createGroupItem(node: GroupNode): vscode.TreeItem {
    const count = this.countFor(node.id);
    const item = new vscode.TreeItem(
      node.label,
      count > 0 ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None,
    );

    item.id = `group:${node.id}`;
    item.description = String(count);
    item.contextValue = 'opencodeSkillGroup';
    item.iconPath = new vscode.ThemeIcon(
      node.id === 'global' ? 'globe' : node.id === 'local' ? 'folder' : 'file-text',
    );

    return item;
  }

  private createSkillItem(skill: SkillEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(skill.name, vscode.TreeItemCollapsibleState.None);

    item.id = `skill:${skill.scope}:${skill.id}:${skill.filePath}`;
    item.description = skill.source.kind === 'opencode' ? skill.id : `${skill.id} - compat`;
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
