import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { discoverSkills } from './discovery';
import {
  McpServerInput,
  buildMcpServerConfig,
  createMcpConfigSkeleton,
  createMcpConfigWithServer,
  discoverMcpServers,
  getGlobalMcpConfigCandidates,
  getGlobalMcpConfigDirectory,
  getWorkspaceMcpConfigCandidates,
  parseJsonc,
  readConfiguredServerNames,
  removeMcpServer,
  setMcpServerDisabled,
  upsertMcpServer,
} from './mcp';
import { SectionTreeDataProvider, SkillsModelStore, SortMode, TreeNode } from './tree';
import { McpServer, ProblemSeverity, SkillsModel } from './types';

const SKILLS_VIEW_ID = 'opencodeVisualizer.skills';
const AGENTS_VIEW_ID = 'opencodeVisualizer.agents';
const MCP_VIEW_ID = 'opencodeVisualizer.mcp';
const OPENCODE_VIEW_ID = 'opencodeVisualizer.opencode';
const CONFIGURATION_KEY = 'opencodeVisualizer.includeCompatibilitySkills';
const OPENCODE_TERMINAL_NAME = 'opencode';
const OPENCODE_TERMINAL_COMMAND = 'opencode';
const OPENCODE_RESUME_COMMAND = 'opencode --continue';

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('OpenCode Visualizer');
  context.subscriptions.push(log);

  const store = new SkillsModelStore(createModelLoader(log), log, context.globalState);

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
    treeDataProvider: new SectionTreeDataProvider('skills', store, context.extensionUri),
    showCollapseAll: true,
  });
  const agentsView = vscode.window.createTreeView(AGENTS_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('agents', store, context.extensionUri),
    showCollapseAll: true,
  });
  const mcpView = vscode.window.createTreeView(MCP_VIEW_ID, {
    treeDataProvider: new SectionTreeDataProvider('mcp', store, context.extensionUri),
    showCollapseAll: true,
  });
  context.subscriptions.push(...(opencodeView ? [opencodeView] : []), skillsView, agentsView, mcpView);

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = 'opencodeVisualizer.showMenu';
  context.subscriptions.push(statusBar);

  const diagnostics = vscode.languages.createDiagnosticCollection('opencodeVisualizer');
  context.subscriptions.push(diagnostics);

  const updateMessages = (): void => {
    const { localSkills, globalSkills, agentsFiles, mcpServers } = store.current;
    const filtering = store.filter.length > 0;

    const totalSkills = localSkills.length + globalSkills.length;
    const visibleSkills = store.getSkills('local').length + store.getSkills('global').length;
    skillsView.message =
      totalSkills === 0
        ? 'No se encontraron skills de OpenCode.'
        : filtering && visibleSkills === 0
          ? 'Ninguna skill coincide con el filtro.'
          : undefined;

    const visibleAgents = store.getAgents('project').length + store.getAgents('global').length;
    agentsView.message =
      agentsFiles.length === 0
        ? 'No se encontraron AGENTS.md con contenido.'
        : filtering && visibleAgents === 0
          ? 'Ningún AGENTS.md coincide con el filtro.'
          : undefined;

    const visibleMcp = store.getMcp('workspace').length + store.getMcp('global').length;
    mcpView.message =
      mcpServers.length === 0
        ? 'No se encontraron servidores MCP. Usa Open MCP Config para darlos de alta.'
        : filtering && visibleMcp === 0
          ? 'Ningún servidor MCP coincide con el filtro.'
          : undefined;
  };

  const updateStatusBar = (): void => {
    const { localSkills, globalSkills, agentsFiles, mcpServers, defaultModel, defaultAgent } =
      store.current;
    const totalSkills = localSkills.length + globalSkills.length;

    statusBar.text = `$(symbol-method) ${totalSkills}  $(file) ${agentsFiles.length}  $(server-environment) ${mcpServers.length}`;

    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown('**OpenCode Visualizer**\n\n');
    tooltip.appendMarkdown(
      `- Skills: ${totalSkills} (Workspace ${localSkills.length} / Global ${globalSkills.length})\n`,
    );
    tooltip.appendMarkdown(`- AGENTS.md: ${agentsFiles.length}\n`);
    tooltip.appendMarkdown(`- MCP: ${mcpServers.length}\n`);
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
      diagnostic.source = 'OpenCode Visualizer';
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
    vscode.commands.registerCommand('opencodeVisualizer.addMcpServer', () => addMcpServer(store, log)),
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

    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const base = folder.uri.fsPath;
      for (const directoryName of ['.opencode', '.claude', '.agents']) {
        addWatcher(base, `${directoryName}/skills/**`);
      }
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
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(CONFIGURATION_KEY)) {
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
  void store.refresh();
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
      'Abre OpenCode con el botón Abrir OpenCode para insertar la referencia.',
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
    'Instrucciones para los agentes de OpenCode.',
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

  try {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, buildAgentsTemplateFromId(template.id), 'utf8');
    log.appendLine(`AGENTS.md creado: ${target}`);
    await vscode.window.showTextDocument(vscode.Uri.file(target));
    await store.refresh();
  } catch (error) {
    log.appendLine(`No se pudo crear ${target}: ${String(error)}`);
    void vscode.window.showErrorMessage('No se pudo crear el AGENTS.md.');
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
  return undefined;
}

function getNodeId(node: TreeNode): string | undefined {
  if (node.kind === 'skill') {
    return node.skill.id;
  }
  if (node.kind === 'mcp') {
    return node.server.name;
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
    title: 'Filtrar OpenCode Visualizer',
    prompt: 'Texto para filtrar skills, AGENTS.md y servidores MCP',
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
  button.action { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; padding: 10px 12px; margin-bottom: 10px; border: 1px solid var(--vscode-button-border, transparent); border-radius: 8px; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); font: inherit; cursor: pointer; }
  button.action:hover { background: var(--vscode-button-secondaryHoverBackground); }
  button.action:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  button.action svg { flex: none; }
</style>
</head>
<body>
  <button class="action" data-command="launch"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><polyline points="7 9 11 12 7 15"/><line x1="13" y1="15" x2="17" y2="15"/></svg><span>Abrir OpenCode</span></button>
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
      description: 'Quita el filtro de las tres vistas',
      run: 'opencodeVisualizer.clearFilter',
    },
    { label: '$(refresh) Refrescar', run: 'opencodeVisualizer.refresh' },
    { label: '$(terminal) Abrir OpenCode', run: 'opencodeVisualizer.launchOpenCode' },
    { label: '$(history) Reanudar última sesión', run: 'opencodeVisualizer.resumeOpenCode' },
    { label: '$(plug) Open MCP Config', run: 'opencodeVisualizer.openMcpConfig' },
    { label: '$(add) Añadir servidor MCP', run: 'opencodeVisualizer.addMcpServer' },
    { label: '$(circle-slash) Deshabilitar todos los MCP', run: 'opencodeVisualizer.disableAllMcpServers' },
    { label: '$(check) Habilitar todos los MCP', run: 'opencodeVisualizer.enableAllMcpServers' },
    { label: '$(add) Crear skill', run: 'opencodeVisualizer.createSkill' },
    { label: '$(add) Crear AGENTS.md', run: 'opencodeVisualizer.createAgentsFile' },
  ];

  const choice = await vscode.window.showQuickPick(items, {
    title: 'OpenCode Visualizer',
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

    const model = await discoverSkills({
      workspaceFolders,
      includeCompatibility,
      log: (message) => log.appendLine(message),
    });
    const mcp = await discoverMcpServers(
      workspaceFolders,
      (message) => log.appendLine(message),
      model.problems,
    );

    return {
      ...model,
      mcpServers: mcp.servers,
      mcpIssues: mcp.issues,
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseCommandLine(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | undefined;
  let started = false;

  const push = (): void => {
    if (started) {
      tokens.push(current);
      current = '';
      started = false;
    }
  };

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];

    if (quote) {
      if (char === quote) {
        quote = undefined;
      } else if (char === '\\' && quote === '"' && index + 1 < input.length) {
        current += input[index + 1];
        index += 1;
      } else {
        current += char;
      }
      started = true;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      started = true;
      continue;
    }

    if (/\s/.test(char)) {
      push();
      continue;
    }

    current += char;
    started = true;
  }

  push();
  return tokens;
}

function parsePairs(input: string, separator: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of input.split(',').map((item) => item.trim()).filter(Boolean)) {
    const index = part.indexOf(separator);
    if (index <= 0) {
      continue;
    }
    const key = part.slice(0, index).trim();
    if (key.length > 0) {
      result[key] = part.slice(index + 1).trim();
    }
  }
  return result;
}

function validatePairs(input: string, separator: string, item: string): string | undefined {
  if (input.trim().length === 0) {
    return undefined;
  }
  for (const part of input.split(',').map((value) => value.trim()).filter(Boolean)) {
    const index = part.indexOf(separator);
    if (index <= 0 || part.slice(index + 1).trim().length === 0) {
      return `Cada ${item} debe tener la forma CLAVE${separator}valor.`;
    }
  }
  return undefined;
}

function validateMcpName(value: string, existing: Set<string>): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return 'Indica un nombre.';
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed)) {
    return 'Usa letras, números, punto, guion o guion bajo; no puede empezar por punto.';
  }
  if (existing.has(trimmed)) {
    return 'Ya existe un servidor con ese nombre en este archivo.';
  }
  return undefined;
}

function validateMcpUrl(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return 'Indica una URL.';
  }
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    return 'Usa una URL absoluta con http o https, por ejemplo https://mcp.example.com/mcp.';
  }
  return undefined;
}

async function addMcpServer(store: SkillsModelStore, log: vscode.OutputChannel): Promise<void> {
  const target = await pickMcpConfigTarget('Añadir servidor MCP', '¿Dónde registro el servidor?');
  if (!target) {
    return;
  }

  if (fs.existsSync(target)) {
    const raw = await fs.promises.readFile(target, 'utf8');
    try {
      const parsed: unknown = parseJsonc(raw);
      if (!isRecord(parsed)) {
        throw new Error('La configuración no es un objeto JSON.');
      }
      const mcp = parsed.mcp;
      if (mcp !== undefined && !isRecord(mcp)) {
        throw new Error('La sección mcp no es un objeto.');
      }
      const servers = isRecord(mcp) ? mcp.servers : undefined;
      if (servers !== undefined && !isRecord(servers)) {
        throw new Error('La sección mcp.servers no es un objeto.');
      }
    } catch (error) {
      log.appendLine(`Configuración MCP inválida ${target}: ${String(error)}`);
      const action = await vscode.window.showErrorMessage(
        'El archivo de configuración tiene JSON inválido. Corrígelo antes de añadir el servidor.',
        'Abrir archivo',
      );
      if (action) {
        await vscode.window.showTextDocument(vscode.Uri.file(target), { preview: false });
      }
      return;
    }
  }

  const typeChoices: Array<vscode.QuickPickItem & { value: 'local' | 'remote' }> = [
    { label: 'Local', description: 'Comando que OpenCode ejecuta por stdio', value: 'local' },
    { label: 'Remoto', description: 'URL HTTP de un servidor MCP', value: 'remote' },
  ];
  const typeChoice = await vscode.window.showQuickPick(typeChoices, {
    title: 'Añadir servidor MCP',
    placeHolder: 'Tipo de servidor',
  });
  if (!typeChoice) {
    return;
  }

  const existingNames = new Set(await readConfiguredServerNames(target));
  const name = await vscode.window.showInputBox({
    title: 'Añadir servidor MCP',
    prompt: 'Nombre único del servidor',
    placeHolder: 'mi-servidor',
    ignoreFocusOut: true,
    validateInput: (value) => validateMcpName(value, existingNames),
  });
  if (!name) {
    return;
  }
  const serverName = name.trim();
  const input: McpServerInput = { type: typeChoice.value };

  if (typeChoice.value === 'local') {
    const commandLine = await vscode.window.showInputBox({
      title: 'Añadir servidor MCP',
      prompt: 'Comando que inicia el servidor local',
      placeHolder: 'npx -y @modelcontextprotocol/server-filesystem .',
      ignoreFocusOut: true,
      validateInput: (value) => (value.trim().length === 0 ? 'Indica un comando.' : undefined),
    });
    if (commandLine === undefined) {
      return;
    }

    const command = parseCommandLine(commandLine);
    if (command.length === 0) {
      void vscode.window.showErrorMessage('El comando no es válido.');
      return;
    }
    input.command = command;

    const environmentRaw = await vscode.window.showInputBox({
      title: 'Añadir servidor MCP',
      prompt: 'Variables de entorno (CLAVE=valor, separadas por coma). Opcional.',
      placeHolder: 'LOG_LEVEL=info, API_KEY={env:API_KEY}',
      ignoreFocusOut: true,
      validateInput: (value) => validatePairs(value, '=', 'variable'),
    });
    if (environmentRaw === undefined) {
      return;
    }
    const environment = parsePairs(environmentRaw, '=');
    if (Object.keys(environment).length > 0) {
      input.environment = environment;
    }
  } else {
    const url = await vscode.window.showInputBox({
      title: 'Añadir servidor MCP',
      prompt: 'URL absoluta del servidor remoto',
      placeHolder: 'https://mcp.example.com/mcp',
      ignoreFocusOut: true,
      validateInput: validateMcpUrl,
    });
    if (!url) {
      return;
    }
    input.url = url.trim();

    const headersRaw = await vscode.window.showInputBox({
      title: 'Añadir servidor MCP',
      prompt: 'Headers HTTP (Clave: valor, separados por coma). Opcional.',
      placeHolder: 'Authorization: Bearer {env:API_KEY}',
      ignoreFocusOut: true,
      validateInput: (value) => validatePairs(value, ':', 'header'),
    });
    if (headersRaw === undefined) {
      return;
    }
    const headers = parsePairs(headersRaw, ':');
    if (Object.keys(headers).length > 0) {
      input.headers = headers;
    }
  }

  const value = buildMcpServerConfig(input);

  try {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    const raw = fs.existsSync(target) ? await fs.promises.readFile(target, 'utf8') : undefined;

    let output: string;
    let lostComments = false;

    if (raw === undefined) {
      output = createMcpConfigWithServer(serverName, value);
    } else {
      const inserted = upsertMcpServer(raw, serverName, value);
      if (inserted !== undefined) {
        output = inserted;
      } else {
        const parsed = parseJsonc(raw);
        if (!isRecord(parsed)) {
          throw new Error('La configuración no es un objeto JSON.');
        }
        const mcp = isRecord(parsed.mcp) ? parsed.mcp : {};
        const servers = isRecord(mcp.servers) ? mcp.servers : {};
        mcp.servers = { ...servers, [serverName]: value };
        parsed.mcp = mcp;
        output = `${JSON.stringify(parsed, null, 2)}\n`;
        lostComments = true;
      }
    }

    await fs.promises.writeFile(target, output, 'utf8');
    log.appendLine(`Servidor MCP añadido: ${serverName} en ${target}`);
    await store.refresh();
    await vscode.window.showTextDocument(vscode.Uri.file(target), { preview: false });
    void vscode.window.showInformationMessage(
      `Servidor MCP "${serverName}" añadido en ${homeRelative(target)}.`,
    );
    if (lostComments) {
      void vscode.window.showWarningMessage(
        'La configuración se reescribió y se perdieron los comentarios del archivo.',
      );
    }
  } catch (error) {
    log.appendLine(`No se pudo añadir el servidor MCP ${serverName} en ${target}: ${String(error)}`);
    void vscode.window.showErrorMessage('No se pudo añadir el servidor MCP.');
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
