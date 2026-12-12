import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { CORE_SKILLS, discoverSkills } from './discovery';
import {
  createMcpConfigSkeleton,
  discoverMcpServers,
  getGlobalMcpConfigCandidates,
  getGlobalMcpConfigDirectory,
  getWorkspaceMcpConfigCandidates,
  removeMcpServer,
  setMcpServerDisabled,
} from './mcp';
import { SectionTreeDataProvider, SkillsModelStore, SortMode, TreeNode } from './tree';
import { discoverProvidersAndPermissions } from './providers';
import { CORE_COMMANDS, discoverCommands } from './commands';
import { CORE_AGENTS, discoverAgents } from './agents';
import { discoverHooks, runCommandHooks } from './hooks';
import { discoverSpecs, getWorkspaceSpecRoot, isValidSpecId, writeSpec } from './specs';
import { McpServer, ProblemSeverity, SkillsModel } from './types';

const SKILLS_VIEW_ID = 'opencodeVisualizer.skills';
const AGENTS_VIEW_ID = 'opencodeVisualizer.agents';
const SUBAGENTS_VIEW_ID = 'opencodeVisualizer.subagents';
const COMMANDS_VIEW_ID = 'opencodeVisualizer.commands';
const HOOKS_VIEW_ID = 'opencodeVisualizer.hooks';
const SPECS_VIEW_ID = 'opencodeVisualizer.specs';
const MCP_VIEW_ID = 'opencodeVisualizer.mcp';
const PROVIDERS_VIEW_ID = 'opencodeVisualizer.providers';
const PERMISSIONS_VIEW_ID = 'opencodeVisualizer.permissions';
const OPENCODE_VIEW_ID = 'opencodeVisualizer.opencode';
const CONFIGURATION_KEY = 'opencodeVisualizer.includeCompatibilitySkills';
const KIRO_STEERING_KEY = 'opencodeVisualizer.includeKiroSteering';
const KIRO_SPECS_KEY = 'opencodeVisualizer.includeKiroSpecs';
const ENABLE_HOOKS_KEY = 'opencodeVisualizer.enableHooks';
const OPENCODE_TERMINAL_NAME = 'opencode';
const OPENCODE_TERMINAL_COMMAND = 'opencode';
const OPENCODE_RESUME_COMMAND = 'opencode --continue';

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('Opencode Visualizer');
  context.subscriptions.push(log);

  const store = new SkillsModelStore(createModelLoader(log), log, context.globalState);

  const resolveHookRoot = (filePath?: string): string => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (filePath) {
      const file = path.resolve(filePath).toLowerCase();
      for (const folder of folders) {
        const base = path.resolve(folder.uri.fsPath).toLowerCase();
        if (file === base || file.startsWith(`${base}${path.sep}`)) {
          return folder.uri.fsPath;
        }
      }
    }
    return folders[0]?.uri.fsPath ?? (filePath ? path.dirname(filePath) : os.homedir());
  };

  const triggerHooks = (trigger: string, filePath?: string): void => {
    if (!vscode.workspace.getConfiguration('opencodeVisualizer').get<boolean>('enableHooks', false)) {
      return;
    }
    runCommandHooks(
      store.current.hooks,
      trigger,
      filePath,
      resolveHookRoot(filePath),
      (message) => log.appendLine(message),
    );
  };

  let opencodeView: vscode.Disposable | undefined;
  try {
    opencodeView = vscode.window.registerWebviewViewProvider(
      OPENCODE_VIEW_ID,
      new OpenCodeActionsWebviewProvider(),
    );
  } catch (error) {
    log.appendLine(`No se pudo registrar la vista OPENCODE: ${String(error)}`);
  }
  const skillsView = vscode.window.createTreeView(SKILLS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('skills', store),
    showCollapseAll: true,
  });
  const agentsView = vscode.window.createTreeView(AGENTS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('agents', store),
    showCollapseAll: true,
  });
  const subagentsView = vscode.window.createTreeView(SUBAGENTS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('subagents', store),
    showCollapseAll: true,
  });
  const commandsView = vscode.window.createTreeView(COMMANDS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('commands', store),
    showCollapseAll: true,
  });
  const hooksView = vscode.window.createTreeView(HOOKS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('hooks', store),
    showCollapseAll: true,
  });
  const specsView = vscode.window.createTreeView(SPECS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('specs', store),
    showCollapseAll: true,
  });
  const mcpView = vscode.window.createTreeView(MCP_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('mcp', store),
    showCollapseAll: true,
  });
  const providersView = vscode.window.createTreeView(PROVIDERS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('providers', store),
    showCollapseAll: true,
  });
  const permissionsView = vscode.window.createTreeView(PERMISSIONS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('permissions', store),
    showCollapseAll: true,
  });
  context.subscriptions.push(
    ...(opencodeView ? [opencodeView] : []),
    skillsView,
    agentsView,
    subagentsView,
    commandsView,
    hooksView,
    specsView,
    mcpView,
    providersView,
    permissionsView,
  );

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'opencodeVisualizer.showMenu';
  context.subscriptions.push(statusBar);

  const diagnostics = vscode.languages.createDiagnosticCollection('opencodeVisualizer');
  context.subscriptions.push(diagnostics);

  const updateMessages = (): void => {
    const {
      localSkills,
      globalSkills,
      agentsFiles,
      agentsCatalog,
      hooks,
      specs,
      mcpServers,
      providers,
      permissions,
      commands,
    } = store.current;
    const filtering = store.filter.length > 0;

    const totalSkills =
      localSkills.length + globalSkills.length + store.getEffectiveCoreSkills().length;
    const visibleSkills =
      store.getSkills('local').length +
      store.getSkills('global').length +
      store.getCoreSkills().length;
    skillsView.message =
      totalSkills === 0
        ? 'No se encontraron skills de Opencode.'
        : filtering && visibleSkills === 0
          ? 'Ninguna skill coincide con el filtro.'
          : undefined;

    const visibleAgents = store.getAgents('project').length + store.getAgents('global').length;
    agentsView.message =
      agentsFiles.length === 0
        ? 'No se encontraron archivos de steering con contenido.'
        : filtering && visibleAgents === 0
          ? 'Ningún archivo de steering coincide con el filtro.'
          : undefined;

    const visibleAgentDefinitions =
      store.getAgentDefinitions('workspace').length +
      store.getAgentDefinitions('global').length +
      store.getCoreAgents().length;
    const totalAgents = agentsCatalog.length + store.getEffectiveCoreAgents().length;
    subagentsView.message =
      totalAgents === 0
        ? 'No se encontraron agentes de Opencode.'
        : filtering && visibleAgentDefinitions === 0
          ? 'Ningún agente coincide con el filtro.'
          : undefined;

    const visibleHooks = store.getHooks('workspace').length + store.getHooks('global').length;
    hooksView.message =
      hooks.length === 0
        ? 'No se encontraron hooks de Kiro en .kiro/hooks.'
        : filtering && visibleHooks === 0
          ? 'Ningún hook coincide con el filtro.'
          : undefined;

    const visibleSpecs = store.getSpecs('workspace').length;
    specsView.message =
      specs.length === 0
        ? 'No se encontraron specs. Usa el botón + para crear uno.'
        : filtering && visibleSpecs === 0
          ? 'Ningún spec coincide con el filtro.'
          : undefined;

    const visibleCommands =
      store.getCommands('workspace').length +
      store.getCommands('global').length +
      store.getCoreCommands().length;
    const totalCommands = commands.length + store.getEffectiveCoreCommands().length;
    commandsView.message =
      totalCommands === 0
        ? 'No se encontraron comandos de Opencode.'
        : filtering && visibleCommands === 0
          ? 'Ningún comando coincide con el filtro.'
          : undefined;

    const visibleMcp = store.getMcp('workspace').length + store.getMcp('global').length;
    mcpView.message =
      mcpServers.length === 0
        ? 'No se encontraron servidores MCP. Usa Open MCP Config para darlos de alta.'
        : filtering && visibleMcp === 0
          ? 'Ningún servidor MCP coincide con el filtro.'
          : undefined;

    const visibleProviders =
      store.getProviders('workspace').length + store.getProviders('global').length;
    providersView.message =
      providers.length === 0
        ? 'No se encontraron providers configurados en opencode.json.'
        : filtering && visibleProviders === 0
          ? 'Ningún provider coincide con el filtro.'
          : undefined;

    const visiblePermissions =
      store.getPermissions('workspace').length + store.getPermissions('global').length;
    permissionsView.message =
      permissions.length === 0
        ? 'No se encontraron reglas de permisos en opencode.json.'
        : filtering && visiblePermissions === 0
          ? 'Ninguna regla de permisos coincide con el filtro.'
          : undefined;
  };

  const updateStatusBar = (): void => {
    const {
      localSkills,
      globalSkills,
      agentsFiles,
      agentsCatalog,
      hooks,
      specs,
      mcpServers,
      providers,
      permissions,
      commands,
      defaultModel,
      defaultAgent,
    } = store.current;
    const totalSkills =
      localSkills.length + globalSkills.length + store.getEffectiveCoreSkills().length;
    const totalAgents = agentsCatalog.length + store.getEffectiveCoreAgents().length;

    statusBar.text = `$(symbol-method) ${totalSkills}  $(file) ${agentsFiles.length}  $(symbol-event) ${totalAgents}  $(mcp) ${mcpServers.length}`;

    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown('**Opencode Visualizer**\n\n');
    const coreSkills = store.getEffectiveCoreSkills().length;
    const skillsDetail =
      coreSkills > 0
        ? `Workspace ${localSkills.length} / Global ${globalSkills.length} / Core ${coreSkills}`
        : `Workspace ${localSkills.length} / Global ${globalSkills.length}`;
    tooltip.appendMarkdown(`- Skills: ${totalSkills} (${skillsDetail})\n`);
    tooltip.appendMarkdown(`- Steering: ${agentsFiles.length}\n`);
    const coreAgents = store.getEffectiveCoreAgents().length;
    const agentsDetail =
      coreAgents > 0 ? ` (personalizados ${agentsCatalog.length} / Core ${coreAgents})` : '';
    tooltip.appendMarkdown(`- Agentes: ${totalAgents}${agentsDetail}\n`);
    tooltip.appendMarkdown(`- Hooks: ${hooks.length}\n`);
    tooltip.appendMarkdown(`- Specs: ${specs.length}\n`);
    tooltip.appendMarkdown(`- MCP: ${mcpServers.length}\n`);
    tooltip.appendMarkdown(`- Comandos: ${commands.length + store.getEffectiveCoreCommands().length}\n`);
    tooltip.appendMarkdown(`- Providers: ${providers.length}\n`);
    tooltip.appendMarkdown(`- Reglas de permisos: ${permissions.length}\n`);
    tooltip.appendMarkdown(`- Modelo: ${defaultModel ? `\`${defaultModel}\`` : 'no configurado'}\n`);
    tooltip.appendMarkdown(`- Agente: ${defaultAgent ? `\`${defaultAgent}\`` : 'no configurado'}\n`);
    if (store.filter.length > 0) {
      tooltip.appendMarkdown(`\nFiltro activo: \`${store.filter}\``);
    }
    tooltip.appendMarkdown('\n\nHaz clic para abrir el menú rápido.');
    statusBar.tooltip = tooltip;
    statusBar.show();
  };

  const updateDiagnostics = (): void => {
    diagnostics.clear();
    const grouped = new Map<string, vscode.Diagnostic[]>();

    for (const problem of store.current.problems) {
      const diagnostic = new vscode.Diagnostic(
        new vscode.Range(0, 0, 0, 0),
        problem.message,
        toDiagnosticSeverity(problem.severity),
      );
      diagnostic.source = 'Opencode Visualizer';
      const list = grouped.get(problem.filePath) ?? [];
      list.push(diagnostic);
      grouped.set(problem.filePath, list);
    }

    for (const [filePath, list] of grouped) {
      diagnostics.set(vscode.Uri.file(filePath), list);
    }
  };

  context.subscriptions.push(
    store.onDidChange(() => {
      updateMessages();
      updateStatusBar();
      updateDiagnostics();
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('opencodeVisualizer.refresh', () => store.refresh()),
    vscode.commands.registerCommand('opencodeVisualizer.openMcpConfig', () => openMcpConfig(log)),
    vscode.commands.registerCommand('opencodeVisualizer.disableMcpServer', (node?: TreeNode) =>
      changeMcpServerDisabled(store, log, node, true),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.enableMcpServer', (node?: TreeNode) =>
      changeMcpServerDisabled(store, log, node, false),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.disableAllMcpServers', () =>
      setAllMcpServersDisabled(store, log, true),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.enableAllMcpServers', () =>
      setAllMcpServersDisabled(store, log, false),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.deleteMcpServer', (node?: TreeNode) =>
      deleteMcpServer(store, log, node),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.launchOpenCode', () => launchOpenCode()),
    vscode.commands.registerCommand('opencodeVisualizer.launchNewOpenCode', () => createOpenCodeTerminal()),
    vscode.commands.registerCommand('opencodeVisualizer.resumeOpenCode', () => resumeOpenCodeSession()),
    vscode.commands.registerCommand('opencodeVisualizer.insertFileReference', () => insertFileReference()),
    vscode.commands.registerCommand('opencodeVisualizer.createSkill', () => createSkill(store, log)),
    vscode.commands.registerCommand('opencodeVisualizer.createAgentsFile', () => createAgentsFile(store, log)),
    vscode.commands.registerCommand('opencodeVisualizer.createSpec', () => createSpec(store, log)),
    vscode.commands.registerCommand('opencodeVisualizer.filterView', () => filterView(store)),
    vscode.commands.registerCommand('opencodeVisualizer.clearFilter', () => store.setFilter('')),
    vscode.commands.registerCommand('opencodeVisualizer.sortView', () => sortView(store)),
    vscode.commands.registerCommand('opencodeVisualizer.addFavorite', (node?: TreeNode) => {
      if (node?.kind === 'skill') {
        store.toggleFavorite(node.skill);
      }
    }),
    vscode.commands.registerCommand('opencodeVisualizer.removeFavorite', (node?: TreeNode) => {
      if (node?.kind === 'skill') {
        store.toggleFavorite(node.skill);
      }
    }),
    vscode.commands.registerCommand('opencodeVisualizer.revealNode', (node?: TreeNode) => revealNode(node)),
    vscode.commands.registerCommand('opencodeVisualizer.copyNodeId', (node?: TreeNode) => copyNodeValue(node, 'id')),
    vscode.commands.registerCommand('opencodeVisualizer.copyNodePath', (node?: TreeNode) =>
      copyNodeValue(node, 'path'),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.showMenu', () => showMenu(store)),
    vscode.commands.registerCommand('opencodeVisualizer.showOpenCodeDefaults', () =>
      showOpenCodeDefaults(store),
    ),
    vscode.commands.registerCommand('opencodeVisualizer.openFile', async (uri: unknown) => {
      if (!(uri instanceof vscode.Uri)) {
        return;
      }
      try {
        await vscode.window.showTextDocument(uri, { preview: true });
      } catch (error) {
        log.appendLine(`No se pudo abrir ${uri.fsPath}: ${String(error)}`);
        void vscode.window.showErrorMessage('No se pudo abrir el archivo seleccionado.');
      }
    }),
  );

  let watchers: vscode.Disposable[] = [];
  let refreshTimer: NodeJS.Timeout | undefined;

  const scheduleRefresh = (): void => {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      void store.refresh();
    }, 250);
  };

  const addWatcher = (base: string, pattern: string): void => {
    if (!fs.existsSync(base)) {
      return;
    }
    try {
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(vscode.Uri.file(base), pattern),
      );
      watcher.onDidCreate(scheduleRefresh);
      watcher.onDidChange(scheduleRefresh);
      watcher.onDidDelete(scheduleRefresh);
      watchers.push(watcher);
    } catch (error) {
      log.appendLine(`No se pudo vigilar ${base}/${pattern}: ${String(error)}`);
    }
  };

  const setupWatchers = (): void => {
    for (const watcher of watchers) {
      watcher.dispose();
    }
    watchers = [];

    const home = os.homedir();
    const globalDirectories = [
      path.join(home, '.config', 'opencode'),
      path.join(home, '.claude'),
      path.join(home, '.agents'),
    ];
    for (const directory of globalDirectories) {
      addWatcher(directory, 'skills/**');
      addWatcher(directory, 'AGENTS.md');
    }
    for (const name of ['opencode.json', 'opencode.jsonc']) {
      addWatcher(getGlobalMcpConfigDirectory(), name);
    }
    addWatcher(path.join(home, '.config', 'opencode'), 'commands/**');
    addWatcher(path.join(home, '.config', 'opencode'), 'command/**');
    addWatcher(path.join(home, '.config', 'opencode'), 'agents/**');
    addWatcher(path.join(home, '.config', 'opencode'), 'agent/**');
    addWatcher(path.join(home, '.kiro'), 'steering/**');
    addWatcher(path.join(home, '.kiro'), 'hooks/**');

    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const base = folder.uri.fsPath;
      for (const directoryName of ['.opencode', '.claude', '.agents']) {
        addWatcher(base, `${directoryName}/skills/**`);
      }
      addWatcher(base, '.opencode/commands/**');
      addWatcher(base, '.opencode/command/**');
      addWatcher(base, '.opencode/agents/**');
      addWatcher(base, '.opencode/agent/**');
      addWatcher(base, '.opencode/specs/**');
      addWatcher(base, '.kiro/specs/**');
      addWatcher(base, '.kiro/steering/**');
      addWatcher(base, '.kiro/hooks/**');
      addWatcher(base, 'AGENTS.md');
      for (const name of ['opencode.json', 'opencode.jsonc']) {
        addWatcher(base, name);
        addWatcher(base, `.opencode/${name}`);
      }
    }
  };

  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      setupWatchers();
      scheduleRefresh();
    }),
    vscode.workspace.onDidSaveTextDocument((document) => {
      triggerHooks('FileSave', document.uri.fsPath);
      triggerHooks('PostFileSave', document.uri.fsPath);
    }),
    vscode.workspace.onDidCreateFiles((event) => {
      for (const uri of event.files) {
        triggerHooks('FileCreate', uri.fsPath);
        triggerHooks('PostFileCreate', uri.fsPath);
      }
    }),
    vscode.workspace.onDidDeleteFiles((event) => {
      for (const uri of event.files) {
        triggerHooks('FileDelete', uri.fsPath);
        triggerHooks('PostFileDelete', uri.fsPath);
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration(CONFIGURATION_KEY) ||
        event.affectsConfiguration(KIRO_STEERING_KEY) ||
        event.affectsConfiguration(KIRO_SPECS_KEY) ||
        event.affectsConfiguration(ENABLE_HOOKS_KEY)
      ) {
        scheduleRefresh();
      }
    }),
    {
      dispose: () => {
        if (refreshTimer) {
          clearTimeout(refreshTimer);
        }
        for (const watcher of watchers) {
          watcher.dispose();
        }
      },
    },
  );

  setupWatchers();
  void watchGitCommits(
    (root) => {
      triggerHooks('PreCommit', root);
      triggerHooks('Commit', root);
    },
    log,
  ).then((disposable) => {
    if (disposable) {
      context.subscriptions.push(disposable);
    }
  });
  void store.refresh();
}

interface GitCommitRepository {
  rootUri: vscode.Uri;
  state: {
    HEAD?: { commit?: string };
    onDidChange: vscode.Event<void>;
  };
}

interface GitCommitApi {
  repositories: GitCommitRepository[];
  onDidOpenRepository: vscode.Event<GitCommitRepository>;
}

async function watchGitCommits(
  onCommit: (root: string) => void,
  log: vscode.OutputChannel,
): Promise<vscode.Disposable | undefined> {
  const extension = vscode.extensions.getExtension('vscode.git');
  if (!extension) {
    return undefined;
  }

  try {
    const exports = extension.isActive ? extension.exports : await extension.activate();
    const api = (exports as { getAPI?: (version: number) => unknown }).getAPI?.(1) as
      | GitCommitApi
      | undefined;
    if (!api) {
      return undefined;
    }

    const lastCommit = new Map<string, string | undefined>();
    const disposables: vscode.Disposable[] = [];

    const watchRepository = (repository: GitCommitRepository): void => {
      const root = repository.rootUri.fsPath;
      lastCommit.set(root, repository.state.HEAD?.commit);
      disposables.push(
        repository.state.onDidChange(() => {
          const commit = repository.state.HEAD?.commit;
          const previous = lastCommit.get(root);
          if (commit && previous && commit !== previous) {
            onCommit(root);
          }
          lastCommit.set(root, commit);
        }),
      );
    };

    for (const repository of api.repositories) {
      watchRepository(repository);
    }
    disposables.push(api.onDidOpenRepository(watchRepository));

    return {
      dispose: () => {
        for (const disposable of disposables) {
          disposable.dispose();
        }
      },
    };
  } catch (error) {
    log.appendLine(`No se pudo observar los commits de Git: ${String(error)}`);
    return undefined;
  }
}

function createOpenCodeTerminal(command = OPENCODE_TERMINAL_COMMAND): vscode.Terminal {
  const terminal = vscode.window.createTerminal({
    name: OPENCODE_TERMINAL_NAME,
    iconPath: new vscode.ThemeIcon('terminal'),
    location: { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
    env: { OPENCODE_CALLER: 'vscode' },
  });
  terminal.show();
  terminal.sendText(command);
  return terminal;
}

function launchOpenCode(): void {
  const active = vscode.window.activeTerminal;
  const existing =
    active && active.name === OPENCODE_TERMINAL_NAME
      ? active
      : vscode.window.terminals.find((terminal) => terminal.name === OPENCODE_TERMINAL_NAME);
  if (existing) {
    existing.show();
    return;
  }

  createOpenCodeTerminal();
}

function resumeOpenCodeSession(): void {
  createOpenCodeTerminal(OPENCODE_RESUME_COMMAND);
}

function insertFileReference(): void {
  const terminal = vscode.window.activeTerminal;
  if (!terminal || terminal.name !== OPENCODE_TERMINAL_NAME) {
    void vscode.window.showInformationMessage(
      'Abre Opencode con el botón Abrir Opencode para insertar la referencia.',
    );
    return;
  }

  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return;
  }

  const document = editor.document;
  if (!vscode.workspace.getWorkspaceFolder(document.uri)) {
    void vscode.window.showInformationMessage('El archivo no pertenece a ninguna carpeta del workspace.');
    return;
  }

  let reference = `@${vscode.workspace.asRelativePath(document.uri)}`;
  const selection = editor.selection;
  if (!selection.isEmpty) {
    const startLine = selection.start.line + 1;
    const endLine =
      selection.end.character === 0 && selection.end.line > selection.start.line
        ? selection.end.line
        : selection.end.line + 1;
    reference += startLine === endLine ? `#${startLine}` : `#${startLine}-${endLine}`;
  }

  terminal.sendText(reference, false);
  terminal.show();
}

function homeRelative(target: string): string {
  const home = path.resolve(os.homedir());
  const resolved = path.resolve(target);
  if (resolved.toLowerCase().startsWith(home.toLowerCase())) {
    return `~${resolved.slice(home.length)}`;
  }
  return resolved;
}

async function pickScope(
  title: string,
  placeHolder: string,
  workspaceTarget: (folder: vscode.WorkspaceFolder) => { target: string; description: string },
  globalTarget: string,
  globalDescription: string,
): Promise<string | undefined> {
  const choices: Array<vscode.QuickPickItem & { target: string }> = [];
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const { target, description } = workspaceTarget(folder);
    choices.push({ label: `Workspace: ${folder.name}`, description, target });
  }
  choices.push({ label: 'Global', description: globalDescription, target: globalTarget });

  if (choices.length === 1) {
    return choices[0].target;
  }

  const choice = await vscode.window.showQuickPick(choices, { title, placeHolder });
  return choice?.target;
}

function toYamlValue(value: string): string {
  if (/[:#"'\\\n]/.test(value) || /^\s|\s$/.test(value)) {
    return `"${value.replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
  }
  return value;
}

function buildSkillTemplate(name: string, description: string): string {
  return [
    '---',
    `name: ${toYamlValue(name)}`,
    `description: ${toYamlValue(description)}`,
    '---',
    '',
    `# ${name}`,
    '',
    'Describe aquí cuándo debe usarse la skill y qué pasos debe seguir el agente.',
    '',
  ].join('\n');
}

function buildAgentsBaseTemplate(): string {
  return [
    '# AGENTS.md',
    '',
    'Instrucciones para los agentes de Opencode.',
    '',
    '## Contexto',
    '',
    'Describe el proyecto, su objetivo y las tecnologías principales.',
    '',
    '## Convenciones',
    '',
    '- Estilo de código y nombres.',
    '- Pruebas y validaciones obligatorias.',
    '',
    '## Flujo de trabajo',
    '',
    '- Comandos habituales.',
    '- Qué revisar antes de cerrar un cambio.',
    '',
  ].join('\n');
}

type AgentsTemplateId = 'base' | 'product' | 'tech' | 'structure' | 'complete';

function markdownHeading(level: number, text: string): string {
  return `${'#'.repeat(level)} ${text}`;
}

function buildProductSection(level: number): string {
  const sub = level + 1;
  return [
    markdownHeading(level, 'Producto'),
    '',
    markdownHeading(sub, 'Visión'),
    '',
    'Describe qué construye el producto y para quién.',
    '',
    markdownHeading(sub, 'Usuarios'),
    '',
    '- Usuario principal:',
    '- Usuarios secundarios:',
    '',
    markdownHeading(sub, 'Problemas'),
    '',
    '- ...',
    '',
    markdownHeading(sub, 'Alcance'),
    '',
    '- Incluido: ...',
    '- Fuera de alcance: ...',
    '',
    markdownHeading(sub, 'Métricas de éxito'),
    '',
    '- ...',
  ].join('\n');
}

function buildTechSection(level: number): string {
  const sub = level + 1;
  return [
    markdownHeading(level, 'Tecnología'),
    '',
    markdownHeading(sub, 'Stack'),
    '',
    '- Lenguaje:',
    '- Framework:',
    '- Persistencia:',
    '- Pruebas:',
    '',
    markdownHeading(sub, 'Arquitectura'),
    '',
    'Describe los componentes principales y cómo se comunican.',
    '',
    markdownHeading(sub, 'Convenciones'),
    '',
    '- Estilo y nombres.',
    '- Manejo de errores.',
    '- Dependencias permitidas.',
    '',
    markdownHeading(sub, 'Comandos'),
    '',
    '- Instalar:',
    '- Desarrollar:',
    '- Probar:',
    '- Compilar:',
  ].join('\n');
}

function buildStructureSection(level: number): string {
  const sub = level + 1;
  return [
    markdownHeading(level, 'Estructura'),
    '',
    markdownHeading(sub, 'Directorios'),
    '',
    '- `src/`: ...',
    '- `tests/`: ...',
    '',
    markdownHeading(sub, 'Puntos de entrada'),
    '',
    '- ...',
    '',
    markdownHeading(sub, 'Flujo de datos'),
    '',
    'Describe cómo viaja la información entre los componentes.',
    '',
    markdownHeading(sub, 'Dónde tocar'),
    '',
    '- Nueva funcionalidad: ...',
    '- Nuevo test: ...',
    '- Nueva configuración: ...',
  ].join('\n');
}

function buildAgentsTemplateFromId(template: AgentsTemplateId): string {
  if (template === 'product') {
    return `${buildProductSection(1)}\n`;
  }
  if (template === 'tech') {
    return `${buildTechSection(1)}\n`;
  }
  if (template === 'structure') {
    return `${buildStructureSection(1)}\n`;
  }
  if (template === 'complete') {
    return [
      markdownHeading(1, 'AGENTS.md'),
      '',
      buildProductSection(2),
      '',
      buildTechSection(2),
      '',
      buildStructureSection(2),
      '',
    ].join('\n');
  }
  return buildAgentsBaseTemplate();
}

const AGENTS_TEMPLATES: Array<vscode.QuickPickItem & { id: AgentsTemplateId }> = [
  { id: 'base', label: 'Base', description: 'Instrucciones generales para empezar.' },
  { id: 'product', label: 'Producto', description: 'Visión, usuarios, alcance y métricas.' },
  { id: 'tech', label: 'Tecnología', description: 'Stack, arquitectura, convenciones y comandos.' },
  {
    id: 'structure',
    label: 'Estructura',
    description: 'Directorios, puntos de entrada y flujo de datos.',
  },
  {
    id: 'complete',
    label: 'Completa',
    description: 'Producto, tecnología y estructura en un solo archivo.',
  },
];

function validateSkillId(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return 'Indica un ID.';
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed)) {
    return 'Usa letras, números, punto, guion o guion bajo; no puede empezar por punto.';
  }
  return undefined;
}

async function createSkill(store: SkillsModelStore, log: vscode.OutputChannel): Promise<void> {
  const baseDirectory = await pickScope(
    'Crear skill',
    '¿Dónde creo la skill?',
    (folder) => ({
      target: path.join(folder.uri.fsPath, '.opencode', 'skills'),
      description: path.join('.opencode', 'skills', '<id>', 'SKILL.md'),
    }),
    path.join(os.homedir(), '.config', 'opencode', 'skills'),
    '~/.config/opencode/skills/<id>/SKILL.md',
  );
  if (!baseDirectory) {
    return;
  }

  const id = await vscode.window.showInputBox({
    title: 'Crear skill',
    prompt: 'ID de la skill (nombre de la carpeta)',
    placeHolder: 'mi-skill',
    validateInput: validateSkillId,
    ignoreFocusOut: true,
  });
  if (!id) {
    return;
  }

  const trimmedId = id.trim();
  const name = await vscode.window.showInputBox({
    title: 'Crear skill',
    prompt: 'Nombre visible',
    value: trimmedId,
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim().length === 0 ? 'Indica un nombre.' : undefined),
  });
  if (!name) {
    return;
  }

  const description = await vscode.window.showInputBox({
    title: 'Crear skill',
    prompt: 'Descripción',
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim().length === 0 ? 'Indica una descripción.' : undefined),
  });
  if (!description) {
    return;
  }

  const directory = path.join(baseDirectory, trimmedId);
  const filePath = path.join(directory, 'SKILL.md');

  if (fs.existsSync(filePath)) {
    void vscode.window.showInformationMessage(`Ya existe una skill en ${filePath}. Se abre el archivo.`);
    await vscode.window.showTextDocument(vscode.Uri.file(filePath));
    return;
  }

  try {
    await fs.promises.mkdir(directory, { recursive: true });
    await fs.promises.writeFile(filePath, buildSkillTemplate(name.trim(), description.trim()), 'utf8');
    log.appendLine(`Skill creada: ${filePath}`);
    await vscode.window.showTextDocument(vscode.Uri.file(filePath));
    await store.refresh();
  } catch (error) {
    log.appendLine(`No se pudo crear la skill ${filePath}: ${String(error)}`);
    void vscode.window.showErrorMessage('No se pudo crear la skill.');
  }
}

async function createAgentsFile(store: SkillsModelStore, log: vscode.OutputChannel): Promise<void> {
  const target = await pickScope(
    'Crear AGENTS.md',
    '¿Dónde creo el archivo?',
    (folder) => ({
      target: path.join(folder.uri.fsPath, 'AGENTS.md'),
      description: 'AGENTS.md en la raíz del workspace',
    }),
    path.join(os.homedir(), '.config', 'opencode', 'AGENTS.md'),
    '~/.config/opencode/AGENTS.md',
  );
  if (!target) {
    return;
  }

  if (fs.existsSync(target)) {
    void vscode.window.showInformationMessage(`Ya existe ${homeRelative(target)}. Se abre el archivo.`);
    await vscode.window.showTextDocument(vscode.Uri.file(target));
    return;
  }

  const template = await vscode.window.showQuickPick(AGENTS_TEMPLATES, {
    title: 'Crear AGENTS.md',
    placeHolder: 'Plantilla de steering',
  });
  if (!template) {
    return;
  }

  const inclusion = await vscode.window.showQuickPick(
    [
      {
        id: 'always' as const,
        label: 'always',
        description: 'OpenCode incluye el archivo siempre.',
      },
      {
        id: 'fileMatch' as const,
        label: 'fileMatch',
        description: 'Solo se incluye cuando el archivo cumple el patrón.',
      },
      {
        id: 'manual' as const,
        label: 'manual',
        description: 'Solo se incluye manualmente.',
      },
    ],
    { title: 'Crear AGENTS.md', placeHolder: 'Modo de inclusión del steering' },
  );
  if (!inclusion) {
    return;
  }

  let pattern: string | undefined;
  if (inclusion.id === 'fileMatch') {
    pattern = await vscode.window.showInputBox({
      title: 'Crear AGENTS.md',
      prompt: 'Patrón de archivos (expresión regular sobre la ruta)',
      placeHolder: '\\.(ts|tsx)$',
      ignoreFocusOut: true,
      validateInput: (value) => (value.trim().length === 0 ? 'Indica un patrón.' : undefined),
    });
    if (!pattern) {
      return;
    }
  }

  const frontmatter =
    inclusion.id === 'always'
      ? ''
      : `---\ninclusion: ${inclusion.id}\n${
          pattern ? `fileMatchPattern: ${pattern.trim()}\n` : ''
        }---\n\n`;

  try {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(
      target,
      `${frontmatter}${buildAgentsTemplateFromId(template.id)}`,
      'utf8',
    );
    log.appendLine(`AGENTS.md creado: ${target}`);
    await vscode.window.showTextDocument(vscode.Uri.file(target));
    await store.refresh();
  } catch (error) {
    log.appendLine(`No se pudo crear ${target}: ${String(error)}`);
    void vscode.window.showErrorMessage('No se pudo crear el AGENTS.md.');
  }
}

async function createSpec(store: SkillsModelStore, log: vscode.OutputChannel): Promise<void> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length === 0) {
    void vscode.window.showInformationMessage('Abre una carpeta de workspace para crear un spec.');
    return;
  }

  let folder = folders[0];
  if (folders.length > 1) {
    const choice = await vscode.window.showQuickPick(
      folders.map((candidate) => ({
        label: candidate.name,
        description: candidate.uri.fsPath,
        folder: candidate,
      })),
      { title: 'Crear spec', placeHolder: 'Workspace del spec' },
    );
    if (!choice) {
      return;
    }
    folder = choice.folder;
  }

  const id = await vscode.window.showInputBox({
    title: 'Crear spec',
    prompt: 'ID del spec (nombre de la carpeta)',
    placeHolder: 'mi-funcionalidad',
    validateInput: (value) =>
      isValidSpecId(value.trim())
        ? undefined
        : 'Usa letras, números, punto, guion o guion bajo; no puede empezar por punto.',
    ignoreFocusOut: true,
  });
  if (!id) {
    return;
  }

  const trimmedId = id.trim();
  const title = await vscode.window.showInputBox({
    title: 'Crear spec',
    prompt: 'Título del spec',
    value: trimmedId,
    ignoreFocusOut: true,
    validateInput: (value) => (value.trim().length === 0 ? 'Indica un título.' : undefined),
  });
  if (!title) {
    return;
  }

  try {
    const result = await writeSpec(
      getWorkspaceSpecRoot(folder.uri.fsPath),
      trimmedId,
      title.trim(),
    );
    if (result.created.length === 0) {
      void vscode.window.showInformationMessage(
        `Ya existe un spec en ${homeRelative(result.directory)}. Se abre el archivo.`,
      );
    } else {
      log.appendLine(`Spec creado: ${result.directory}`);
    }
    const targetFile =
      [...result.created, ...result.existing].find(
        (filePath) => path.basename(filePath) === 'requirements.md',
      ) ?? result.created[0] ?? result.existing[0];
    if (targetFile) {
      await vscode.window.showTextDocument(vscode.Uri.file(targetFile));
    }
    await store.refresh();
  } catch (error) {
    log.appendLine(`No se pudo crear el spec ${trimmedId}: ${String(error)}`);
    void vscode.window.showErrorMessage('No se pudo crear el spec.');
  }
}

function toDiagnosticSeverity(severity: ProblemSeverity): vscode.DiagnosticSeverity {
  if (severity === 'error') {
    return vscode.DiagnosticSeverity.Error;
  }
  if (severity === 'warning') {
    return vscode.DiagnosticSeverity.Warning;
  }
  return vscode.DiagnosticSeverity.Information;
}

function getNodeFilePath(node: TreeNode): string | undefined {
  if (node.kind === 'skill') {
    return node.skill.filePath;
  }
  if (node.kind === 'agents') {
    return node.file.filePath;
  }
  if (node.kind === 'mcp') {
    return node.server.filePath;
  }
  if (node.kind === 'mcpIssue') {
    return node.issue.filePath;
  }
  if (node.kind === 'provider' || node.kind === 'providerModel') {
    return node.provider.filePath;
  }
  if (node.kind === 'permission') {
    return node.rule.filePath;
  }
  if (node.kind === 'command') {
    return node.command.filePath;
  }
  if (node.kind === 'agent') {
    return node.agent.filePath;
  }
  if (node.kind === 'hook') {
    return node.hook.filePath;
  }
  if (node.kind === 'spec') {
    return node.spec.directory;
  }
  if (node.kind === 'specFile') {
    return node.file.filePath;
  }
  if (node.kind === 'configIssue') {
    return node.issue.filePath;
  }
  return undefined;
}

function getNodeId(node: TreeNode): string | undefined {
  if (node.kind === 'skill') {
    return node.skill.id;
  }
  if (node.kind === 'mcp') {
    return node.server.name;
  }
  if (node.kind === 'provider') {
    return node.provider.id;
  }
  if (node.kind === 'command') {
    return node.command.id;
  }
  if (node.kind === 'coreCommand') {
    return node.command.id;
  }
  if (node.kind === 'coreSkill') {
    return node.skill.id;
  }
  if (node.kind === 'coreAgent') {
    return node.agent.id;
  }
  if (node.kind === 'agent') {
    return node.agent.id;
  }
  if (node.kind === 'hook') {
    return node.hook.name;
  }
  if (node.kind === 'spec') {
    return node.spec.id;
  }
  if (node.kind === 'specFile') {
    return node.file.fileName;
  }
  return undefined;
}

async function revealNode(node?: TreeNode): Promise<void> {
  const filePath = node ? getNodeFilePath(node) : undefined;
  if (!filePath) {
    return;
  }
  try {
    await vscode.commands.executeCommand('revealFileInExplorer', vscode.Uri.file(filePath));
  } catch {
    void vscode.window.showErrorMessage('No se pudo revelar el archivo en el explorador.');
  }
}

async function copyNodeValue(node: TreeNode | undefined, kind: 'id' | 'path'): Promise<void> {
  if (!node) {
    return;
  }
  const value = kind === 'id' ? getNodeId(node) : getNodeFilePath(node);
  if (!value) {
    return;
  }
  await vscode.env.clipboard.writeText(value);
  void vscode.window.showInformationMessage(`Copiado: ${value}`);
}

async function filterView(store: SkillsModelStore): Promise<void> {
  const value = await vscode.window.showInputBox({
    title: 'Filtrar Opencode Visualizer',
    prompt: 'Texto para filtrar skills, steering, agentes, comandos, hooks, specs, MCP, providers y permisos',
    value: store.filter,
    placeHolder: 'Vacío para quitar el filtro',
    ignoreFocusOut: true,
  });
  if (value === undefined) {
    return;
  }
  store.setFilter(value);
}

const SORT_LABELS: Record<SortMode, string> = {
  name: 'Nombre',
  path: 'Ruta',
  modified: 'Fecha de modificación',
};

async function sortView(store: SkillsModelStore): Promise<void> {
  const choices: Array<vscode.QuickPickItem & { mode: SortMode }> = [
    { label: 'Nombre', description: 'Orden alfabético de las skills', mode: 'name' },
    { label: 'Ruta', description: 'Ruta relativa de la skill', mode: 'path' },
    { label: 'Fecha de modificación', description: 'Más reciente primero', mode: 'modified' },
  ];
  const choice = await vscode.window.showQuickPick(choices, {
    title: 'Ordenar skills',
    placeHolder: `Criterio actual: ${SORT_LABELS[store.sort]}`,
  });
  if (choice) {
    store.setSortMode(choice.mode);
  }
}

async function setAllMcpServersDisabled(
  store: SkillsModelStore,
  log: vscode.OutputChannel,
  disabled: boolean,
): Promise<void> {
  const all = store.current.mcpServers;
  if (all.length === 0) {
    void vscode.window.showInformationMessage('No hay servidores MCP configurados.');
    return;
  }

  const targets = all.filter((server) => server.disabled !== disabled);
  if (targets.length === 0) {
    void vscode.window.showInformationMessage(
      disabled
        ? 'Todos los servidores MCP ya están deshabilitados.'
        : 'Todos los servidores MCP ya están habilitados.',
    );
    return;
  }

  const byFile = new Map<string, McpServer[]>();
  for (const server of targets) {
    const list = byFile.get(server.filePath) ?? [];
    list.push(server);
    byFile.set(server.filePath, list);
  }

  let changed = 0;
  const failures: string[] = [];

  for (const [filePath, list] of byFile) {
    try {
      const raw = await fs.promises.readFile(filePath, 'utf8');
      let current = raw;
      for (const server of list) {
        const output = setMcpServerDisabled(current, server.name, disabled);
        if (output === undefined) {
          failures.push(server.name);
          log.appendLine(`No se pudo actualizar el servidor MCP ${server.name} en ${filePath}.`);
          continue;
        }
        if (output !== current) {
          current = output;
          changed += 1;
        }
      }
      if (current !== raw) {
        await fs.promises.writeFile(filePath, current, 'utf8');
      }
    } catch (error) {
      log.appendLine(
        `No se pudieron actualizar los servidores MCP en ${filePath}: ${String(error)}`,
      );
      failures.push(...list.map((server) => server.name));
    }
  }

  log.appendLine(
    `Servidores MCP ${disabled ? 'deshabilitados' : 'habilitados'} en bloque: ${changed} en ${byFile.size} archivo(s).`,
  );
  await store.refresh();
  void vscode.window.showInformationMessage(
    `Se ${disabled ? 'deshabilitaron' : 'habilitaron'} ${changed} servidores MCP.`,
  );
  if (failures.length > 0) {
    void vscode.window.showWarningMessage(
      `No se pudieron actualizar: ${failures.join(', ')}. Revisa el canal de salida.`,
    );
  }
}

class OpenCodeActionsWebviewProvider implements vscode.WebviewViewProvider {
  resolveWebviewView(webviewView: vscode.WebviewView): void {
    webviewView.webview.options = { enableScripts: true };
    webviewView.webview.html = this.getHtml(webviewView.webview);
    webviewView.webview.onDidReceiveMessage((message: { command?: string }) => {
      if (message.command === 'launch') {
        launchOpenCode();
      } else if (message.command === 'resume') {
        resumeOpenCodeSession();
      }
    });
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = randomNonce();
    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
  body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); margin: 0; padding: 12px; }
  button.action { display: flex; align-items: center; justify-content: center; gap: 8px; width: 90%; height: 34px; margin: 0 auto 10px; padding: 6px 12px; box-sizing: border-box; border: 1px solid var(--vscode-input-border, transparent); border-radius: 8px; background: var(--vscode-input-background); color: var(--vscode-foreground); font: inherit; font-weight: 500; cursor: pointer; }
  button.action:hover { background: var(--vscode-list-hoverBackground); }
  button.action:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  button.action svg { flex: none; }
</style>
</head>
<body>
  <button class="action" data-command="launch"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><polyline points="7 9 11 12 7 15"/><line x1="13" y1="15" x2="17" y2="15"/></svg><span>Abrir Opencode</span></button>
  <button class="action" data-command="resume"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 4 3 9 8 9"/><polyline points="12 7 12 12 15.5 14"/></svg><span>Reanudar última sesión</span></button>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.querySelectorAll('button.action').forEach((button) => {
      button.addEventListener('click', () => {
        vscode.postMessage({ command: button.getAttribute('data-command') });
      });
    });
  </script>
</body>
</html>`;
  }
}

function randomNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let value = '';
  for (let index = 0; index < 32; index += 1) {
    value += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return value;
}

function showOpenCodeDefaults(store: SkillsModelStore): void {
  const model = store.current.defaultModel ?? 'no configurado';
  const agent = store.current.defaultAgent ?? 'no configurado';
  void vscode.window.showInformationMessage(
    `Modelo por defecto: ${model}. Agente por defecto: ${agent}.`,
  );
}

async function showMenu(store: SkillsModelStore): Promise<void> {
  const defaultModel = store.current.defaultModel ?? 'no configurado';
  const defaultAgent = store.current.defaultAgent ?? 'no configurado';
  const items: Array<vscode.QuickPickItem & { run: string }> = [
    {
      label: '$(info) Valores por defecto',
      description: `Modelo: ${defaultModel} · Agente: ${defaultAgent}`,
      run: 'opencodeVisualizer.showOpenCodeDefaults',
    },
    {
      label: '$(search) Filtrar',
      description: store.filter.length > 0 ? `Actual: ${store.filter}` : 'Sin filtro',
      run: 'opencodeVisualizer.filterView',
    },
    {
      label: '$(list-ordered) Ordenar skills',
      description: SORT_LABELS[store.sort],
      run: 'opencodeVisualizer.sortView',
    },
    {
      label: '$(clear-all) Limpiar filtro',
      description: 'Quita el filtro de las vistas de árbol',
      run: 'opencodeVisualizer.clearFilter',
    },
    { label: '$(refresh) Refrescar', run: 'opencodeVisualizer.refresh' },
    { label: '$(terminal) Abrir Opencode', run: 'opencodeVisualizer.launchOpenCode' },
    { label: '$(history) Reanudar última sesión', run: 'opencodeVisualizer.resumeOpenCode' },
    { label: '$(plug) Open MCP Config', run: 'opencodeVisualizer.openMcpConfig' },
    { label: '$(circle-slash) Deshabilitar todos los MCP', run: 'opencodeVisualizer.disableAllMcpServers' },
    { label: '$(check) Habilitar todos los MCP', run: 'opencodeVisualizer.enableAllMcpServers' },
    { label: '$(add) Crear skill', run: 'opencodeVisualizer.createSkill' },
    { label: '$(add) Crear AGENTS.md', run: 'opencodeVisualizer.createAgentsFile' },
    { label: '$(add) Crear spec', run: 'opencodeVisualizer.createSpec' },
  ];

  const choice = await vscode.window.showQuickPick(items, {
    title: 'Opencode Visualizer',
    placeHolder: 'Acción rápida',
  });
  if (choice) {
    await vscode.commands.executeCommand(choice.run);
  }
}

function createModelLoader(log: vscode.OutputChannel): () => Promise<SkillsModel> {
  return async () => {
    const workspaceFolders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
    const includeCompatibility = vscode.workspace
      .getConfiguration('opencodeVisualizer')
      .get<boolean>('includeCompatibilitySkills', true);
    const includeKiroSteering = vscode.workspace
      .getConfiguration('opencodeVisualizer')
      .get<boolean>('includeKiroSteering', true);
    const includeKiroSpecs = vscode.workspace
      .getConfiguration('opencodeVisualizer')
      .get<boolean>('includeKiroSpecs', true);

    const model = await discoverSkills({
      workspaceFolders,
      includeCompatibility,
      includeKiroSteering,
      log: (message) => log.appendLine(message),
    });
    const mcp = await discoverMcpServers(
      workspaceFolders,
      (message) => log.appendLine(message),
      model.problems,
    );
    const settings = await discoverProvidersAndPermissions(workspaceFolders, (message) =>
      log.appendLine(message),
    );
    const commands = await discoverCommands(workspaceFolders, (message) => log.appendLine(message));
    const agents = await discoverAgents(workspaceFolders, (message) => log.appendLine(message));
    const hooks = await discoverHooks(workspaceFolders, (message) => log.appendLine(message));
    const specs = await discoverSpecs(
      workspaceFolders,
      { includeKiroSpecs },
      (message) => log.appendLine(message),
    );

    return {
      ...model,
      coreSkills: CORE_SKILLS,
      mcpServers: mcp.servers,
      mcpIssues: mcp.issues,
      providers: settings.providers,
      providerIssues: settings.providerIssues,
      permissions: settings.permissions,
      permissionIssues: settings.permissionIssues,
      commands: commands.commands,
      coreCommands: CORE_COMMANDS,
      commandIssues: commands.commandIssues,
      agentsCatalog: agents.agents,
      coreAgents: CORE_AGENTS,
      agentIssues: agents.agentIssues,
      hooks: hooks.hooks,
      hookIssues: hooks.hookIssues,
      specs: specs.specs,
      specIssues: specs.specIssues,
      defaultModel: mcp.defaults.model,
      defaultAgent: mcp.defaults.agent,
    };
  };
}

interface McpTargetChoice extends vscode.QuickPickItem {
  target: string;
}

function pickExistingConfig(candidates: string[]): string {
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    if (fs.existsSync(candidates[index])) {
      return candidates[index];
    }
  }
  return candidates[0];
}

function getMcpTargets(): McpTargetChoice[] {
  const targets: McpTargetChoice[] = [];

  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const target = pickExistingConfig(getWorkspaceMcpConfigCandidates(folder.uri.fsPath));
    targets.push({ label: `Workspace: ${folder.name}`, description: homeRelative(target), target });
  }

  const globalTarget = pickExistingConfig(getGlobalMcpConfigCandidates());
  targets.push({ label: 'Global', description: homeRelative(globalTarget), target: globalTarget });

  return targets;
}

async function pickMcpConfigTarget(title: string, placeHolder: string): Promise<string | undefined> {
  const targets = getMcpTargets();
  if (targets.length === 1) {
    return targets[0].target;
  }
  const choice = await vscode.window.showQuickPick(targets, { title, placeHolder });
  return choice?.target;
}

async function openMcpConfig(log: vscode.OutputChannel): Promise<void> {
  const target = await pickMcpConfigTarget('Open MCP Config', 'Elige el archivo de configuración MCP');
  if (!target) {
    return;
  }

  try {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    if (!fs.existsSync(target)) {
      await fs.promises.writeFile(target, createMcpConfigSkeleton(), 'utf8');
      log.appendLine(`Configuración MCP creada: ${target}`);
    }
    await vscode.window.showTextDocument(vscode.Uri.file(target), { preview: false });
  } catch (error) {
    log.appendLine(`No se pudo abrir la configuración MCP ${target}: ${String(error)}`);
    void vscode.window.showErrorMessage('No se pudo abrir la configuración de MCP.');
  }
}

async function changeMcpServerDisabled(
  store: SkillsModelStore,
  log: vscode.OutputChannel,
  node: TreeNode | undefined,
  disabled: boolean,
): Promise<void> {
  if (!node || node.kind !== 'mcp') {
    void vscode.window.showInformationMessage('Selecciona un servidor MCP en la vista.');
    return;
  }

  const server = node.server;

  try {
    const raw = await fs.promises.readFile(server.filePath, 'utf8');
    const output = setMcpServerDisabled(raw, server.name, disabled);
    if (output === undefined) {
      log.appendLine(`No se pudo actualizar el servidor MCP ${server.name} en ${server.filePath}.`);
      void vscode.window.showErrorMessage(
        `No se pudo ${disabled ? 'deshabilitar' : 'habilitar'} "${server.name}" en ${homeRelative(server.filePath)}.`,
      );
      return;
    }

    if (output !== raw) {
      await fs.promises.writeFile(server.filePath, output, 'utf8');
    }
    log.appendLine(
      `Servidor MCP ${disabled ? 'deshabilitado' : 'habilitado'}: ${server.name} en ${server.filePath}`,
    );
    await store.refresh();
    void vscode.window.showInformationMessage(
      `Servidor MCP "${server.name}" ${disabled ? 'deshabilitado' : 'habilitado'}.`,
    );
  } catch (error) {
    log.appendLine(
      `No se pudo actualizar el servidor MCP ${server.name} en ${server.filePath}: ${String(error)}`,
    );
    void vscode.window.showErrorMessage('No se pudo actualizar el servidor MCP.');
  }
}

async function deleteMcpServer(
  store: SkillsModelStore,
  log: vscode.OutputChannel,
  node: TreeNode | undefined,
): Promise<void> {
  if (!node || node.kind !== 'mcp') {
    void vscode.window.showInformationMessage('Selecciona un servidor MCP en la vista.');
    return;
  }

  const server = node.server;
  const confirm = await vscode.window.showWarningMessage(
    `Se eliminará el servidor MCP "${server.name}" de ${homeRelative(server.filePath)}.`,
    { modal: true },
    'Eliminar',
  );
  if (confirm !== 'Eliminar') {
    return;
  }

  try {
    const raw = await fs.promises.readFile(server.filePath, 'utf8');
    const output = removeMcpServer(raw, server.name);
    if (output === undefined) {
      log.appendLine(`No se pudo eliminar el servidor MCP ${server.name} en ${server.filePath}.`);
      void vscode.window.showErrorMessage(
        `No se pudo eliminar "${server.name}" en ${homeRelative(server.filePath)}.`,
      );
      return;
    }

    await fs.promises.writeFile(server.filePath, output, 'utf8');
    log.appendLine(`Servidor MCP eliminado: ${server.name} en ${server.filePath}`);
    await store.refresh();
    void vscode.window.showInformationMessage(`Servidor MCP "${server.name}" eliminado.`);
  } catch (error) {
    log.appendLine(
      `No se pudo eliminar el servidor MCP ${server.name} en ${server.filePath}: ${String(error)}`,
    );
    void vscode.window.showErrorMessage('No se pudo eliminar el servidor MCP.');
  }
}

export function deactivate(): void {
  // Los recursos se liberan mediante context.subscriptions.
}
