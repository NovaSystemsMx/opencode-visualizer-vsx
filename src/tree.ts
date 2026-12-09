import * as vscode from 'vscode';
import { AgentsFile, McpConfigIssue, McpServer, SkillEntry, SkillsModel } from './types';

export type SectionId = 'skills' | 'agents' | 'mcp' | 'opencode';

export type SortMode = 'name' | 'path' | 'modified';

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

interface McpNode {
  kind: 'mcp';
  server: McpServer;
}

interface McpIssueNode {
  kind: 'mcpIssue';
  issue: McpConfigIssue;
}

interface ActionNode {
  kind: 'action';
  action: 'launch' | 'resume';
  label: string;
}

export type TreeNode = ScopeNode | SkillNode | AgentsNode | McpNode | McpIssueNode | ActionNode;

const EMPTY_MODEL: SkillsModel = {
  globalSkills: [],
  localSkills: [],
  agentsFiles: [],
  mcpServers: [],
  mcpIssues: [],
  problems: [],
};

const MAX_SKILL_DESCRIPTION_LENGTH = 80;
const FAVORITES_KEY = 'opencodeVisualizer.favorites';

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
  private filterText = '';
  private sortMode: SortMode = 'name';
  private readonly favorites: Set<string>;
  private readonly state?: vscode.Memento;

  constructor(
    private readonly loadModel: () => Promise<SkillsModel>,
    private readonly log: vscode.OutputChannel,
    state?: vscode.Memento,
  ) {
    this.state = state;
    this.favorites = new Set(state?.get<string[]>(FAVORITES_KEY, []) ?? []);
  }

  get current(): SkillsModel {
    return this.model;
  }

  get filter(): string {
    return this.filterText;
  }

  get sort(): SortMode {
    return this.sortMode;
  }

  setFilter(value: string): void {
    const next = value.trim();
    if (next === this.filterText) {
      return;
    }
    this.filterText = next;
    this.changeEmitter.fire();
  }

  setSortMode(mode: SortMode): void {
    if (mode === this.sortMode) {
      return;
    }
    this.sortMode = mode;
    this.changeEmitter.fire();
  }

  toggleFavorite(skill: SkillEntry): void {
    if (this.favorites.has(skill.filePath)) {
      this.favorites.delete(skill.filePath);
    } else {
      this.favorites.add(skill.filePath);
    }
    void this.state?.update(FAVORITES_KEY, [...this.favorites]);
    this.changeEmitter.fire();
  }

  isFavorite(skill: SkillEntry): boolean {
    return this.favorites.has(skill.filePath);
  }

  getSkills(scope: 'local' | 'global'): SkillEntry[] {
    const source = scope === 'local' ? this.model.localSkills : this.model.globalSkills;
    const skills = source.filter((skill) =>
      this.matches(skill.id, skill.name, skill.description, skill.relativePath, skill.source.label),
    );

    skills.sort((left, right) => this.compareSkills(left, right));
    return skills.map((skill) => ({ ...skill, favorite: this.favorites.has(skill.filePath) }));
  }

  getAgents(scope: 'global' | 'project'): AgentsFile[] {
    return this.model.agentsFiles
      .filter(
        (file) =>
          (scope === 'global' ? file.scope === 'global' : file.scope === 'project') &&
          this.matches(file.label, file.filePath),
      )
      .sort((left, right) => left.label.localeCompare(right.label));
  }

  getMcp(scope: 'global' | 'workspace'): McpServer[] {
    return this.model.mcpServers
      .filter(
        (server) =>
          server.scope === scope &&
          this.matches(server.name, server.detail, server.type, server.configLabel),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  getMcpIssues(scope: 'global' | 'workspace'): McpConfigIssue[] {
    return this.model.mcpIssues
      .filter(
        (issue) =>
          issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      )
      .sort(
        (left, right) =>
          left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
      );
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

  private matches(...values: Array<string | undefined>): boolean {
    if (this.filterText.length === 0) {
      return true;
    }
    const needle = this.filterText.toLowerCase();
    return values.some((value) => value !== undefined && value.toLowerCase().includes(needle));
  }

  private compareSkills(left: SkillEntry, right: SkillEntry): number {
    const favoriteDelta =
      (this.favorites.has(left.filePath) ? 0 : 1) - (this.favorites.has(right.filePath) ? 0 : 1);
    if (favoriteDelta !== 0) {
      return favoriteDelta;
    }

    if (this.sortMode === 'path') {
      return left.relativePath.localeCompare(right.relativePath);
    }
    if (this.sortMode === 'modified') {
      return (right.mtimeMs ?? 0) - (left.mtimeMs ?? 0);
    }
    return (left.name || left.id).localeCompare(right.name || right.id);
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
      if (this.section === 'opencode') {
        return [
          { kind: 'action', action: 'launch', label: 'Abrir OpenCode' },
          { kind: 'action', action: 'resume', label: 'Reanudar última sesión' },
        ];
      }
      return [
        { kind: 'scope', section: this.section, id: 'workspace', label: 'Workspace' },
        { kind: 'scope', section: this.section, id: 'global', label: 'Global' },
      ];
    }

    if (element.kind !== 'scope') {
      return [];
    }

    if (this.section === 'skills') {
      const scope = element.id === 'workspace' ? 'local' : 'global';
      return this.store.getSkills(scope).map((skill) => ({ kind: 'skill', skill }));
    }

    if (this.section === 'mcp') {
      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getMcpIssues(scope)
        .map((issue): TreeNode => ({ kind: 'mcpIssue', issue }));
      const servers = this.store
        .getMcp(scope)
        .map((server): TreeNode => ({ kind: 'mcp', server }));
      return [...issues, ...servers];
    }

    const scope = element.id === 'global' ? 'global' : 'project';
    return this.store.getAgents(scope).map((file) => ({ kind: 'agents', file }));
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    if (element.kind === 'scope') {
      return this.createScopeItem(element);
    }
    if (element.kind === 'skill') {
      return this.createSkillItem(element.skill);
    }
    if (element.kind === 'mcp') {
      return this.createMcpItem(element.server);
    }
    if (element.kind === 'action') {
      return this.createActionItem(element);
    }
    if (element.kind === 'mcpIssue') {
      return this.createMcpIssueItem(element.issue);
    }
    return this.createAgentsItem(element.file);
  }

  private countFor(scope: ScopeId): number {
    if (this.section === 'skills') {
      return this.store.getSkills(scope === 'workspace' ? 'local' : 'global').length;
    }
    if (this.section === 'mcp') {
      return (
        this.store.getMcp(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getMcpIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    return this.store.getAgents(scope === 'global' ? 'global' : 'project').length;
  }

  private createActionItem(node: ActionNode): vscode.TreeItem {
    const isLaunch = node.action === 'launch';
    const item = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.None);

    item.id = `action:${node.action}`;
    item.contextValue = 'opencodeAction';
    item.iconPath = new vscode.ThemeIcon(isLaunch ? 'terminal' : 'history');
    item.command = {
      command: isLaunch
        ? 'opencodeVisualizer.launchOpenCode'
        : 'opencodeVisualizer.resumeOpenCode',
      title: node.label,
    };

    return item;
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
    item.contextValue = skill.favorite ? 'opencodeSkillFavorite' : 'opencodeSkill';
    item.iconPath = new vscode.ThemeIcon(skill.favorite ? 'star-full' : 'symbol-method');
    item.tooltip = this.createSkillTooltip(skill);
    item.command = {
      command: 'opencodeVisualizer.openFile',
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
    if (skill.favorite) {
      tooltip.appendMarkdown('\n\nFavorito');
    }

    tooltip.appendMarkdown(`\n\nOrigen: \`${skill.source.label}\``);
    tooltip.appendMarkdown(`\n\nArchivo: \`${skill.filePath}\``);

    return tooltip;
  }

  private createMcpIssueItem(issue: McpConfigIssue): vscode.TreeItem {
    const item = new vscode.TreeItem(issue.fileName, vscode.TreeItemCollapsibleState.None);

    item.id = `mcpIssue:${issue.scope}:${issue.filePath}:${issue.message}`;
    item.description = issue.message;
    item.contextValue = 'opencodeMcpIssue';
    item.iconPath = new vscode.ThemeIcon(issue.severity === 'error' ? 'error' : 'warning');
    item.tooltip = `${issue.filePath}\n${issue.message}`;
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir configuración MCP',
      arguments: [vscode.Uri.file(issue.filePath)],
    };

    return item;
  }

  private createMcpItem(server: McpServer): vscode.TreeItem {
    const item = new vscode.TreeItem(server.name, vscode.TreeItemCollapsibleState.None);

    item.id = `mcp:${server.scope}:${server.name}`;
    item.description = server.disabled ? `${server.type} (disabled)` : server.type;
    item.contextValue = server.disabled ? 'opencodeMcpServerDisabled' : 'opencodeMcpServer';
    item.iconPath = new vscode.ThemeIcon('server-environment');
    item.tooltip = this.createMcpTooltip(server);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Open MCP Config',
      arguments: [vscode.Uri.file(server.filePath)],
    };

    return item;
  }

  private createMcpTooltip(server: McpServer): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${server.name}** (${server.type})`);

    if (server.detail) {
      tooltip.appendCodeblock(server.detail, 'text');
    }
    if (server.disabled) {
      tooltip.appendMarkdown(`\n\nEstado: deshabilitado (\`disabled: true\`)`);
    }

    tooltip.appendMarkdown(`\n\nConfiguración: \`${server.configLabel}\``);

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
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir AGENTS.md',
      arguments: [vscode.Uri.file(file.filePath)],
    };

    return item;
  }
}
