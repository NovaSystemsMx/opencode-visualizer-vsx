import * as vscode from 'vscode';
import { isRunnableHookTrigger } from './hooks';
import {
  AgentEntry,
  AgentsFile,
  BuiltinAgentEntry,
  BuiltinCommandEntry,
  BuiltinSkillEntry,
  CommandEntry,
  ConfigIssue,
  HookEntry,
  McpConfigIssue,
  McpServer,
  PermissionRule,
  ProviderEntry,
  ProviderModel,
  SkillEntry,
  SkillsModel,
  SpecEntry,
  SpecFileEntry,
  SteeringInclusion,
} from './types';

export type SectionId =
  | 'skills'
  | 'agents'
  | 'subagents'
  | 'commands'
  | 'mcp'
  | 'providers'
  | 'permissions'
  | 'hooks'
  | 'specs';

export type SortMode = 'name' | 'path' | 'modified';

type ScopeId = 'workspace' | 'global' | 'core';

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

interface ProviderNode {
  kind: 'provider';
  provider: ProviderEntry;
}

interface ProviderModelNode {
  kind: 'providerModel';
  provider: ProviderEntry;
  model: ProviderModel;
}

interface PermissionNode {
  kind: 'permission';
  rule: PermissionRule;
}

interface ConfigIssueNode {
  kind: 'configIssue';
  issue: ConfigIssue;
}

interface CommandNode {
  kind: 'command';
  command: CommandEntry;
}

interface CoreCommandNode {
  kind: 'coreCommand';
  command: BuiltinCommandEntry;
}

interface CoreSkillNode {
  kind: 'coreSkill';
  skill: BuiltinSkillEntry;
}

interface CoreAgentNode {
  kind: 'coreAgent';
  agent: BuiltinAgentEntry;
}

interface AgentNode {
  kind: 'agent';
  agent: AgentEntry;
}

interface HookNode {
  kind: 'hook';
  hook: HookEntry;
}

interface SpecNode {
  kind: 'spec';
  spec: SpecEntry;
}

interface SpecFileNode {
  kind: 'specFile';
  spec: SpecEntry;
  file: SpecFileEntry;
}

export type TreeNode =
  | ScopeNode
  | SkillNode
  | AgentsNode
  | CommandNode
  | CoreCommandNode
  | CoreSkillNode
  | CoreAgentNode
  | AgentNode
  | HookNode
  | SpecNode
  | SpecFileNode
  | McpNode
  | McpIssueNode
  | ProviderNode
  | ProviderModelNode
  | PermissionNode
  | ConfigIssueNode;

const EMPTY_MODEL: SkillsModel = {
  globalSkills: [],
  localSkills: [],
  coreSkills: [],
  agentsFiles: [],
  mcpServers: [],
  mcpIssues: [],
  providers: [],
  providerIssues: [],
  permissions: [],
  permissionIssues: [],
  commands: [],
  coreCommands: [],
  commandIssues: [],
  agentsCatalog: [],
  coreAgents: [],
  agentIssues: [],
  hooks: [],
  hookIssues: [],
  specs: [],
  specIssues: [],
  problems: [],
};

const MAX_SKILL_DESCRIPTION_LENGTH = 80;
const FAVORITES_KEY = 'opencodeVisualizer.favorites';

function getInclusionLabel(inclusion: SteeringInclusion, patterns?: string[]): string | undefined {
  if (inclusion === 'always') {
    return undefined;
  }
  if (inclusion === 'fileMatch') {
    return patterns && patterns.length > 0 ? `fileMatch: ${patterns.join(', ')}` : 'fileMatch';
  }
  return inclusion;
}

function getDescriptionLabel(description: string | undefined, name: string): string | undefined {
  if (!description) {
    return undefined;
  }

  const normalized = description.replace(/\s+/g, ' ').trim();
  if (normalized.length === 0) {
    return undefined;
  }
  if (normalized.toLowerCase() === name.trim().toLowerCase()) {
    return undefined;
  }
  if (normalized.length <= MAX_SKILL_DESCRIPTION_LENGTH) {
    return normalized;
  }

  return `${normalized.slice(0, MAX_SKILL_DESCRIPTION_LENGTH - 1).trimEnd()}…`;
}

function getSkillDescription(skill: SkillEntry): string | undefined {
  return getDescriptionLabel(skill.description, skill.name);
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

  /**
   * Las skills integradas son la fuente de menor precedencia: cualquier skill
   * descubierta en disco con el mismo ID la sustituye, en cualquier scope.
   */
  getEffectiveCoreSkills(): BuiltinSkillEntry[] {
    const overridden = new Set(
      [...this.model.localSkills, ...this.model.globalSkills].map((skill) => skill.id),
    );
    return (this.model.coreSkills ?? []).filter((skill) => !overridden.has(skill.id));
  }

  getCoreSkills(): BuiltinSkillEntry[] {
    return this.getEffectiveCoreSkills()
      .filter((skill) => this.matches(skill.id, skill.name, skill.description, 'Core'))
      .sort((left, right) => left.id.localeCompare(right.id));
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

  getProviders(scope: 'global' | 'workspace'): ProviderEntry[] {
    return this.model.providers
      .filter(
        (provider) =>
          provider.scope === scope &&
          (this.matches(
            provider.id,
            provider.name,
            provider.packageName,
            provider.baseURL,
            provider.configLabel,
          ) ||
            provider.models.some((model) => this.matches(model.id, model.name, model.modelID))),
      )
      .sort((left, right) => (left.name ?? left.id).localeCompare(right.name ?? right.id));
  }

  getProviderModels(provider: ProviderEntry): ProviderModel[] {
    if (this.filterText.length === 0) {
      return provider.models;
    }
    return provider.models.filter((model) => this.matches(model.id, model.name, model.modelID));
  }

  getProviderIssues(scope: 'global' | 'workspace'): ConfigIssue[] {
    return this.sortIssues(
      this.model.providerIssues.filter(
        (issue) => issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      ),
    );
  }

  getPermissions(scope: 'global' | 'workspace'): PermissionRule[] {
    // El orden importa (gana la última regla que coincide), así que se conserva
    // el orden de descubrimiento: directo antes que .opencode.
    return this.model.permissions.filter(
      (rule) =>
        rule.scope === scope &&
        this.matches(rule.action, rule.resource, rule.effect, rule.configLabel),
    );
  }

  getPermissionIssues(scope: 'global' | 'workspace'): ConfigIssue[] {
    return this.sortIssues(
      this.model.permissionIssues.filter(
        (issue) => issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      ),
    );
  }

  getCommands(scope: 'global' | 'workspace'): CommandEntry[] {
    return this.model.commands
      .filter(
        (command) =>
          command.scope === scope &&
          this.matches(
            command.id,
            command.description,
            command.agent,
            command.model,
            command.configLabel,
          ),
      )
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  getEffectiveCoreCommands(): BuiltinCommandEntry[] {
    const overridden = new Set(this.model.commands.map((command) => command.id));
    return (this.model.coreCommands ?? []).filter((command) => !overridden.has(command.id));
  }

  getCoreCommands(): BuiltinCommandEntry[] {
    return this.getEffectiveCoreCommands()
      .filter((command) => this.matches(command.id, command.description, 'Core'))
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  getCommandIssues(scope: 'global' | 'workspace'): ConfigIssue[] {
    return this.sortIssues(
      this.model.commandIssues.filter(
        (issue) => issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      ),
    );
  }

  getAgentDefinitions(scope: 'global' | 'workspace'): AgentEntry[] {
    return this.model.agentsCatalog
      .filter(
        (agent) =>
          agent.scope === scope &&
          this.matches(agent.id, agent.description, agent.mode, agent.model, agent.configLabel),
      )
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  getEffectiveCoreAgents(): BuiltinAgentEntry[] {
    return this.model.coreAgents ?? [];
  }

  getCoreAgents(): BuiltinAgentEntry[] {
    return this.getEffectiveCoreAgents()
      .filter((agent) => this.matches(agent.id, agent.description, agent.mode, 'Core'))
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  /**
   * Definiciones del usuario que comparten ID con un agente integrado. No lo
   * sustituyen: Opencode fusiona los campos definidos con el integrado.
   */
  getAgentCustomizations(id: string): AgentEntry[] {
    return this.model.agentsCatalog
      .filter((agent) => agent.id === id)
      .sort((left, right) => left.configLabel.localeCompare(right.configLabel));
  }

  getAgentIssues(scope: 'global' | 'workspace'): ConfigIssue[] {
    return this.sortIssues(
      this.model.agentIssues.filter(
        (issue) => issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      ),
    );
  }

  getHooks(scope: 'global' | 'workspace'): HookEntry[] {
    return this.model.hooks
      .filter(
        (hook) =>
          hook.scope === scope &&
          this.matches(
            hook.name,
            hook.description,
            hook.trigger,
            hook.matcher,
            hook.command,
            hook.prompt,
            hook.configLabel,
          ),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  getHookIssues(scope: 'global' | 'workspace'): ConfigIssue[] {
    return this.sortIssues(
      this.model.hookIssues.filter(
        (issue) => issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      ),
    );
  }

  getSpecs(scope: 'global' | 'workspace'): SpecEntry[] {
    if (scope === 'global') {
      return [];
    }
    return this.model.specs
      .filter(
        (spec) =>
          spec.scope === scope &&
          (this.matches(spec.id, spec.title) ||
            spec.files.some((file) => this.matches(file.fileName, file.kind))),
      )
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  getSpecIssues(scope: 'global' | 'workspace'): ConfigIssue[] {
    if (scope === 'global') {
      return [];
    }
    return this.sortIssues(
      this.model.specIssues.filter(
        (issue) => issue.scope === scope && this.matches(issue.fileName, issue.message, issue.filePath),
      ),
    );
  }

  getSpecFiles(spec: SpecEntry): SpecFileEntry[] {
    if (this.filterText.length === 0 || this.matches(spec.id, spec.title)) {
      return spec.files;
    }
    return spec.files.filter((file) => this.matches(file.fileName, file.kind));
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

  private sortIssues(issues: ConfigIssue[]): ConfigIssue[] {
    return issues.sort(
      (left, right) =>
        left.fileName.localeCompare(right.fileName) || left.message.localeCompare(right.message),
    );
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
      const supportsCore =
        this.section === 'commands' || this.section === 'skills' || this.section === 'subagents';
      const scopes: ScopeNode[] = [
        { kind: 'scope', section: this.section, id: 'workspace', label: 'Workspace' },
        { kind: 'scope', section: this.section, id: 'global', label: 'Global' },
        ...(supportsCore
          ? [{ kind: 'scope', section: this.section, id: 'core', label: 'Core' } as ScopeNode]
          : []),
      ];
      return scopes.filter((scope) => this.countFor(scope.id) > 0);
    }

    if (element.kind === 'provider') {
      return this.store
        .getProviderModels(element.provider)
        .map((model): TreeNode => ({ kind: 'providerModel', provider: element.provider, model }));
    }

    if (element.kind === 'spec') {
      return this.store
        .getSpecFiles(element.spec)
        .map((file): TreeNode => ({ kind: 'specFile', spec: element.spec, file }));
    }

    if (element.kind !== 'scope') {
      return [];
    }

    if (this.section === 'skills') {
      if (element.id === 'core') {
        return this.store
          .getCoreSkills()
          .map((skill): TreeNode => ({ kind: 'coreSkill', skill }));
      }

      const scope = element.id === 'workspace' ? 'local' : 'global';
      return this.store.getSkills(scope).map((skill) => ({ kind: 'skill', skill }));
    }

    if (this.section === 'commands') {
      if (element.id === 'core') {
        return this.store
          .getCoreCommands()
          .map((command): TreeNode => ({ kind: 'coreCommand', command }));
      }

      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getCommandIssues(scope)
        .map((issue): TreeNode => ({ kind: 'configIssue', issue }));
      const commands = this.store
        .getCommands(scope)
        .map((command): TreeNode => ({ kind: 'command', command }));
      return [...issues, ...commands];
    }

    if (this.section === 'subagents') {
      if (element.id === 'core') {
        return this.store
          .getCoreAgents()
          .map((agent): TreeNode => ({ kind: 'coreAgent', agent }));
      }

      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getAgentIssues(scope)
        .map((issue): TreeNode => ({ kind: 'configIssue', issue }));
      const agents = this.store
        .getAgentDefinitions(scope)
        .map((agent): TreeNode => ({ kind: 'agent', agent }));
      return [...issues, ...agents];
    }

    if (this.section === 'hooks') {
      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getHookIssues(scope)
        .map((issue): TreeNode => ({ kind: 'configIssue', issue }));
      const hooks = this.store
        .getHooks(scope)
        .map((hook): TreeNode => ({ kind: 'hook', hook }));
      return [...issues, ...hooks];
    }

    if (this.section === 'specs') {
      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getSpecIssues(scope)
        .map((issue): TreeNode => ({ kind: 'configIssue', issue }));
      const specs = this.store
        .getSpecs(scope)
        .map((spec): TreeNode => ({ kind: 'spec', spec }));
      return [...issues, ...specs];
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

    if (this.section === 'providers') {
      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getProviderIssues(scope)
        .map((issue): TreeNode => ({ kind: 'configIssue', issue }));
      const providers = this.store
        .getProviders(scope)
        .map((provider): TreeNode => ({ kind: 'provider', provider }));
      return [...issues, ...providers];
    }

    if (this.section === 'permissions') {
      const scope = element.id === 'workspace' ? 'workspace' : 'global';
      const issues = this.store
        .getPermissionIssues(scope)
        .map((issue): TreeNode => ({ kind: 'configIssue', issue }));
      const rules = this.store
        .getPermissions(scope)
        .map((rule): TreeNode => ({ kind: 'permission', rule }));
      return [...issues, ...rules];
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
    if (element.kind === 'command') {
      return this.createCommandItem(element.command);
    }
    if (element.kind === 'coreCommand') {
      return this.createCoreCommandItem(element.command);
    }
    if (element.kind === 'coreSkill') {
      return this.createCoreSkillItem(element.skill);
    }
    if (element.kind === 'coreAgent') {
      return this.createCoreAgentItem(element.agent);
    }
    if (element.kind === 'agent') {
      return this.createAgentItem(element.agent);
    }
    if (element.kind === 'hook') {
      return this.createHookItem(element.hook);
    }
    if (element.kind === 'spec') {
      return this.createSpecItem(element.spec);
    }
    if (element.kind === 'specFile') {
      return this.createSpecFileItem(element.spec, element.file);
    }
    if (element.kind === 'mcpIssue') {
      return this.createMcpIssueItem(element.issue);
    }
    if (element.kind === 'provider') {
      return this.createProviderItem(element.provider);
    }
    if (element.kind === 'providerModel') {
      return this.createProviderModelItem(element.provider, element.model);
    }
    if (element.kind === 'permission') {
      return this.createPermissionItem(element.rule);
    }
    if (element.kind === 'configIssue') {
      return this.createConfigIssueItem(element.issue);
    }
    return this.createAgentsItem(element.file);
  }

  private countFor(scope: ScopeId): number {
    if (this.section === 'skills') {
      if (scope === 'core') {
        return this.store.getCoreSkills().length;
      }
      return this.store.getSkills(scope === 'workspace' ? 'local' : 'global').length;
    }
    if (this.section === 'mcp') {
      return (
        this.store.getMcp(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getMcpIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    if (this.section === 'commands') {
      if (scope === 'core') {
        return this.store.getCoreCommands().length;
      }
      return (
        this.store.getCommands(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getCommandIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    if (this.section === 'providers') {
      return (
        this.store.getProviders(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getProviderIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    if (this.section === 'permissions') {
      return (
        this.store.getPermissions(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getPermissionIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    if (this.section === 'subagents') {
      if (scope === 'core') {
        return this.store.getCoreAgents().length;
      }
      return (
        this.store.getAgentDefinitions(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getAgentIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    if (this.section === 'hooks') {
      return (
        this.store.getHooks(scope === 'workspace' ? 'workspace' : 'global').length +
        this.store.getHookIssues(scope === 'workspace' ? 'workspace' : 'global').length
      );
    }
    if (this.section === 'specs') {
      if (scope === 'global') {
        return 0;
      }
      return (
        this.store.getSpecs('workspace').length + this.store.getSpecIssues('workspace').length
      );
    }
    return this.store.getAgents(scope === 'global' ? 'global' : 'project').length;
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
    item.description = server.disabled ? `${server.type} (deshabilitado)` : server.type;
    item.contextValue = server.disabled ? 'opencodeMcpServerDisabled' : 'opencodeMcpServer';
    item.iconPath = new vscode.ThemeIcon('mcp');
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

  private createProviderItem(provider: ProviderEntry): vscode.TreeItem {
    const modelCount = provider.models.length;
    const visibleModels = this.store.getProviderModels(provider).length;
    const modelLabel = `${modelCount} ${modelCount === 1 ? 'modelo' : 'modelos'}`;
    const displayName = provider.name && provider.name !== provider.id ? provider.name : undefined;
    const item = new vscode.TreeItem(
      provider.id,
      visibleModels > 0
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );

    item.id = `provider:${provider.scope}:${provider.id}`;
    item.description = displayName ? `${displayName} · ${modelLabel}` : modelLabel;
    item.contextValue = 'opencodeProvider';
    item.iconPath = new vscode.ThemeIcon('server');
    item.tooltip = this.createProviderTooltip(provider);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir configuración',
      arguments: [vscode.Uri.file(provider.filePath)],
    };

    return item;
  }

  private createProviderTooltip(provider: ProviderEntry): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${provider.id}**`);

    if (provider.name && provider.name !== provider.id) {
      tooltip.appendMarkdown(`\n\n${provider.name}`);
    }
    if (provider.packageName) {
      tooltip.appendMarkdown(`\n\nPaquete: \`${provider.packageName}\``);
    }
    if (provider.baseURL) {
      tooltip.appendMarkdown(`\n\nEndpoint: \`${provider.baseURL}\``);
    }

    if (provider.models.length > 0) {
      tooltip.appendMarkdown('\n\nModelos:');
      for (const model of provider.models) {
        const label = model.name ? `${model.name} (\`${model.id}\`)` : `\`${model.id}\``;
        tooltip.appendMarkdown(`\n- ${label}${model.disabled ? ' (deshabilitado)' : ''}`);
      }
    } else {
      tooltip.appendMarkdown('\n\nSin modelos propios: usa el catálogo del provider.');
    }

    tooltip.appendMarkdown(`\n\nConfiguración: \`${provider.configLabel}\``);

    return tooltip;
  }

  private createProviderModelItem(
    provider: ProviderEntry,
    model: ProviderModel,
  ): vscode.TreeItem {
    const label = model.name ?? model.id;
    const details: string[] = [];

    if (model.name && model.name !== model.id) {
      details.push(model.id);
    }
    if (model.modelID && model.modelID !== model.id) {
      details.push(`modelID: ${model.modelID}`);
    }
    if (model.disabled) {
      details.push('deshabilitado');
    }

    const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
    item.id = `providerModel:${provider.scope}:${provider.id}:${model.id}`;
    item.description = details.length > 0 ? details.join(' · ') : undefined;
    item.contextValue = 'opencodeProviderModel';
    item.iconPath = new vscode.ThemeIcon(model.disabled ? 'circle-slash' : 'symbol-constant');
    item.tooltip = this.createProviderModelTooltip(provider, model);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir configuración',
      arguments: [vscode.Uri.file(provider.filePath)],
    };

    return item;
  }

  private createProviderModelTooltip(
    provider: ProviderEntry,
    model: ProviderModel,
  ): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${model.name ?? model.id}**\n\nModelo: \`${model.id}\``);

    if (model.modelID && model.modelID !== model.id) {
      tooltip.appendMarkdown(`\n\nmodelID: \`${model.modelID}\``);
    }
    if (model.disabled) {
      tooltip.appendMarkdown('\n\nEstado: deshabilitado (`disabled: true`)');
    }

    tooltip.appendMarkdown(`\n\nProvider: \`${provider.id}\``);
    tooltip.appendMarkdown(`\n\nConfiguración: \`${provider.configLabel}\``);

    return tooltip;
  }

  private createPermissionItem(rule: PermissionRule): vscode.TreeItem {
    const item = new vscode.TreeItem(rule.action, vscode.TreeItemCollapsibleState.None);

    item.id = `permission:${rule.scope}:${rule.filePath}:${rule.index}`;
    item.description = `${rule.resource} · ${rule.effect}`;
    item.contextValue = 'opencodePermission';
    item.iconPath = new vscode.ThemeIcon(
      rule.effect === 'allow'
        ? 'pass'
        : rule.effect === 'deny'
          ? 'error'
          : rule.effect === 'ask'
            ? 'question'
            : 'symbol-event',
    );
    item.tooltip = this.createPermissionTooltip(rule);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir configuración',
      arguments: [vscode.Uri.file(rule.filePath)],
    };

    return item;
  }

  private createPermissionTooltip(rule: PermissionRule): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${rule.action}**\n\n`);
    tooltip.appendCodeblock(`resource: ${rule.resource}\neffect: ${rule.effect}`, 'yaml');
    tooltip.appendMarkdown(
      `\n\nRegla ${rule.index + 1}. Gana la última regla que coincide, así que el orden importa.`,
    );
    tooltip.appendMarkdown(`\n\nConfiguración: \`${rule.configLabel}\``);

    return tooltip;
  }

  private createConfigIssueItem(issue: ConfigIssue): vscode.TreeItem {
    const item = new vscode.TreeItem(issue.fileName, vscode.TreeItemCollapsibleState.None);

    item.id = `configIssue:${issue.scope}:${issue.filePath}:${issue.message}`;
    item.description = issue.message;
    item.contextValue = 'opencodeConfigIssue';
    item.iconPath = new vscode.ThemeIcon(issue.severity === 'error' ? 'error' : 'warning');
    item.tooltip = `${issue.filePath}\n${issue.message}`;
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir configuración',
      arguments: [vscode.Uri.file(issue.filePath)],
    };

    return item;
  }

  private createCommandItem(command: CommandEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(`/${command.id}`, vscode.TreeItemCollapsibleState.None);

    item.id = `command:${command.scope}:${command.id}`;
    item.description = command.description;
    item.contextValue = 'opencodeCommand';
    item.iconPath = new vscode.ThemeIcon('play');
    item.tooltip = this.createCommandTooltip(command);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: command.source === 'file' ? 'Abrir comando' : 'Abrir configuración',
      arguments: [vscode.Uri.file(command.filePath)],
    };

    return item;
  }

  private createCommandTooltip(command: CommandEntry): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**/${command.id}**`);

    if (command.description) {
      tooltip.appendMarkdown(`\n\n${command.description}`);
    }
    if (command.agent) {
      tooltip.appendMarkdown(`\n\nAgente: \`${command.agent}\``);
    }
    if (command.model) {
      tooltip.appendMarkdown(`\n\nModelo: \`${command.model}\``);
    }
    if (command.subagent !== undefined) {
      tooltip.appendMarkdown(
        `\n\nEjecución: ${command.subagent ? 'subagente en segundo plano' : 'sesión actual'}`,
      );
    }

    tooltip.appendMarkdown(
      `\n\nOrigen: ${command.source === 'file' ? 'archivo de comando' : 'configuración'}`,
    );
    tooltip.appendMarkdown(`\n\nArchivo: \`${command.filePath}\``);

    return tooltip;
  }

  private createCoreCommandItem(command: BuiltinCommandEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(`/${command.id}`, vscode.TreeItemCollapsibleState.None);

    item.id = `core-command:${command.id}`;
    item.description = command.description;
    item.contextValue = 'opencodeCoreCommand';
    item.iconPath = new vscode.ThemeIcon('play');

    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**/${command.id}**`);
    if (command.description) {
      tooltip.appendMarkdown(`\n\n${command.description}`);
    }
    tooltip.appendMarkdown('\n\nOrigen: incluido en OpenCode');
    tooltip.appendMarkdown(
      '\n\nSin archivo: un comando personalizado con el mismo nombre lo sustituye.',
    );
    item.tooltip = tooltip;

    return item;
  }

  private createCoreSkillItem(skill: BuiltinSkillEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(skill.name, vscode.TreeItemCollapsibleState.None);

    item.id = `core-skill:${skill.id}`;
    item.description = getDescriptionLabel(skill.description, skill.name);
    item.contextValue = 'opencodeCoreSkill';
    item.iconPath = new vscode.ThemeIcon('symbol-method');

    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${skill.id}**`);
    if (skill.name !== skill.id) {
      tooltip.appendMarkdown(`\n\n${skill.name}`);
    }
    if (skill.description) {
      tooltip.appendMarkdown(`\n\n${skill.description}`);
    }
    tooltip.appendMarkdown('\n\nOrigen: incluida en OpenCode');
    tooltip.appendMarkdown(
      '\n\nSin archivo: una skill personalizada con el mismo ID la sustituye.',
    );
    item.tooltip = tooltip;

    return item;
  }

  private createCoreAgentTooltip(agent: BuiltinAgentEntry): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${agent.id}**`);

    if (agent.description) {
      tooltip.appendMarkdown(`\n\n${agent.description}`);
    }
    tooltip.appendMarkdown(`\n\nModo: \`${agent.mode}\``);
    tooltip.appendMarkdown('\n\nOrigen: incluido en OpenCode');

    const customizations = this.store.getAgentCustomizations(agent.id);
    if (customizations.length === 0) {
      tooltip.appendMarkdown(
        '\n\nSin archivo: una definición con el mismo ID se fusiona con este agente.',
      );
    } else {
      tooltip.appendMarkdown('\n\nPersonalizado en:');
      for (const customization of customizations) {
        const scope = customization.scope === 'workspace' ? 'Workspace' : 'Global';
        tooltip.appendMarkdown(`\n- ${scope}: \`${customization.configLabel}\``);
      }
      tooltip.appendMarkdown(
        '\n\nLas definiciones con el mismo ID se fusionan con el agente integrado.',
      );
    }

    return tooltip;
  }

  private createCoreAgentItem(agent: BuiltinAgentEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(agent.id, vscode.TreeItemCollapsibleState.None);

    item.id = `core-agent:${agent.id}`;
    item.description = agent.description ?? agent.mode;
    item.contextValue = 'opencodeCoreAgent';
    item.iconPath = new vscode.ThemeIcon('symbol-event');
    item.tooltip = this.createCoreAgentTooltip(agent);

    return item;
  }

  private createAgentItem(agent: AgentEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(agent.id, vscode.TreeItemCollapsibleState.None);

    item.id = `agent:${agent.scope}:${agent.id}:${agent.filePath}`;
    item.description = agent.description ?? agent.mode;
    item.contextValue = agent.disabled ? 'opencodeAgentDisabled' : 'opencodeAgent';
    item.iconPath = new vscode.ThemeIcon(agent.disabled ? 'circle-slash' : 'symbol-event');
    item.tooltip = this.createAgentTooltip(agent);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: agent.source === 'file' ? 'Abrir agente' : 'Abrir configuración',
      arguments: [vscode.Uri.file(agent.filePath)],
    };

    return item;
  }

  private createAgentTooltip(agent: AgentEntry): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${agent.id}**`);

    if (agent.description) {
      tooltip.appendMarkdown(`\n\n${agent.description}`);
    }
    if (agent.mode) {
      tooltip.appendMarkdown(`\n\nModo: \`${agent.mode}\``);
    }
    if (agent.model) {
      tooltip.appendMarkdown(`\n\nModelo: \`${agent.model}\``);
    }
    if (agent.hidden) {
      tooltip.appendMarkdown('\n\nOculto en OpenCode.');
    }
    if (agent.disabled) {
      tooltip.appendMarkdown('\n\nDeshabilitado en la configuración.');
    }

    tooltip.appendMarkdown(
      `\n\nOrigen: ${agent.source === 'file' ? 'archivo de agente' : 'configuración'}`,
    );
    tooltip.appendMarkdown(`\n\nArchivo: \`${agent.filePath}\``);

    return tooltip;
  }

  private createHookItem(hook: HookEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(hook.name, vscode.TreeItemCollapsibleState.None);

    item.id = `hook:${hook.scope}:${hook.filePath}:${hook.id}`;
    item.description = hook.enabled ? hook.trigger : `${hook.trigger} (deshabilitado)`;
    item.contextValue = 'opencodeHook';
    item.iconPath = new vscode.ThemeIcon(hook.enabled ? 'zap' : 'circle-slash');
    item.tooltip = this.createHookTooltip(hook);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir hook',
      arguments: [vscode.Uri.file(hook.filePath)],
    };

    return item;
  }

  private createHookTooltip(hook: HookEntry): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${hook.name}**`);

    if (hook.description) {
      tooltip.appendMarkdown(`\n\n${hook.description}`);
    }
    tooltip.appendMarkdown(`\n\nTrigger: \`${hook.trigger}\``);
    if (hook.matcher) {
      tooltip.appendMarkdown(`\n\nMatcher: \`${hook.matcher}\``);
    }
    if (hook.actionType === 'command') {
      tooltip.appendMarkdown(`\n\nComando: \`${hook.command ?? ''}\``);
      if (!isRunnableHookTrigger(hook.trigger)) {
        tooltip.appendMarkdown(
          '\n\nEste trigger no se puede observar desde VS Code y no se ejecutará automáticamente.',
        );
      } else {
        tooltip.appendMarkdown(
          '\n\nSe ejecuta desde VS Code si `opencodeVisualizer.enableHooks` está activo.',
        );
      }
    } else if (hook.actionType === 'agent') {
      tooltip.appendMarkdown(
        `\n\nPrompt de agente: ${hook.prompt ?? ''}\n\nLas acciones de agente necesitan la sesión de Opencode y no se ejecutan desde la extensión.`,
      );
    } else {
      tooltip.appendMarkdown(`\n\nAcción: \`${hook.actionType}\``);
    }
    tooltip.appendMarkdown(`\n\nEstado: ${hook.enabled ? 'habilitado' : 'deshabilitado'}`);
    tooltip.appendMarkdown(`\n\nArchivo: \`${hook.filePath}\``);

    return tooltip;
  }

  private createSpecItem(spec: SpecEntry): vscode.TreeItem {
    const item = new vscode.TreeItem(
      spec.id,
      spec.files.length > 0
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );

    item.id = `spec:${spec.origin}:${spec.directory}`;
    item.description = spec.title;
    item.contextValue = 'opencodeSpec';
    item.iconPath = new vscode.ThemeIcon('checklist');

    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`**${spec.id}**`);
    if (spec.title) {
      tooltip.appendMarkdown(`\n\n${spec.title}`);
    }
    tooltip.appendMarkdown(
      `\n\nOrigen: ${spec.origin === 'kiro' ? '.kiro/specs' : '.opencode/specs'}`,
    );
    tooltip.appendMarkdown(`\n\nArchivos: ${spec.files.map((file) => file.fileName).join(', ')}`);
    tooltip.appendMarkdown(`\n\nCarpeta: \`${spec.directory}\``);
    item.tooltip = tooltip;

    return item;
  }

  private createSpecFileItem(spec: SpecEntry, file: SpecFileEntry): vscode.TreeItem {
    const labels: Record<string, string> = {
      requirements: 'Requisitos',
      bugfix: 'Bugfix',
      design: 'Diseño',
      tasks: 'Tareas',
      other: 'Otro',
    };
    const item = new vscode.TreeItem(file.fileName, vscode.TreeItemCollapsibleState.None);

    item.id = `spec-file:${spec.directory}:${file.fileName}`;
    item.description = labels[file.kind] ?? 'Otro';
    item.contextValue = 'opencodeSpecFile';
    item.iconPath = new vscode.ThemeIcon('file');
    item.tooltip = new vscode.MarkdownString(`\`${file.filePath}\`\n\nSpec: ${spec.id}`);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir archivo del spec',
      arguments: [vscode.Uri.file(file.filePath)],
    };

    return item;
  }

  private createAgentsItem(file: AgentsFile): vscode.TreeItem {
    const displayName =
      (file.steeringName && file.steeringName.trim().length > 0
        ? file.steeringName.trim()
        : file.fileName.replace(/\.md$/i, ''));
    const item = new vscode.TreeItem(displayName, vscode.TreeItemCollapsibleState.None);

    const inclusion = getInclusionLabel(file.inclusion ?? 'always', file.inclusionPatterns);
    const originLabel =
      file.scope === 'global' ? undefined : file.label === 'workspace' ? undefined : file.label;
    const details = [originLabel, inclusion].filter(
      (value): value is string => value !== undefined && value.length > 0,
    );

    item.id = `agents:${file.filePath}`;
    item.description = details.length > 0 ? details.join(' · ') : undefined;
    item.contextValue = 'opencodeAgents';
    item.iconPath = new vscode.ThemeIcon('file');
    item.tooltip = this.createAgentsTooltip(file, inclusion);
    item.command = {
      command: 'opencodeVisualizer.openFile',
      title: 'Abrir archivo de steering',
      arguments: [vscode.Uri.file(file.filePath)],
    };

    return item;
  }

  private createAgentsTooltip(file: AgentsFile, inclusion: string | undefined): vscode.MarkdownString {
    const tooltip = new vscode.MarkdownString(`\`${file.filePath}\``);

    if (file.steeringDescription) {
      tooltip.appendMarkdown(`\n\n${file.steeringDescription}`);
    }
    if (file.origin === 'kiro') {
      tooltip.appendMarkdown(`\n\nOrigen: steering de Kiro`);
    }
    tooltip.appendMarkdown(`\n\nInclusión: ${inclusion ?? 'always'}`);
    if (file.inclusionPatterns && file.inclusionPatterns.length > 0) {
      tooltip.appendMarkdown(`\n\nPatrón: \`${file.inclusionPatterns.join(', ')}\``);
    }

    return tooltip;
  }
}
