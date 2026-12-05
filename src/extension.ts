import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { discoverSkills } from './discovery';
import { SkillsTreeDataProvider } from './tree';
import { SkillsModel } from './types';

const VIEW_ID = 'opencodeSkillVisualizer.skills';
const CONFIGURATION_KEY = 'opencodeSkillVisualizer.includeCompatibilitySkills';

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('OpenCode Skill Visualizer');
  context.subscriptions.push(log);

  const provider = new SkillsTreeDataProvider(createModelLoader(log), log);
  const treeView = vscode.window.createTreeView(VIEW_ID, {
    treeDataProvider: provider,
    showCollapseAll: true,
  });
  context.subscriptions.push(treeView);

  context.subscriptions.push(
    vscode.commands.registerCommand('opencodeSkillVisualizer.refresh', () => provider.refresh()),
    vscode.commands.registerCommand('opencodeSkillVisualizer.openFile', async (uri: unknown) => {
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
      void provider.refresh();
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

    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const base = folder.uri.fsPath;
      for (const directoryName of ['.opencode', '.claude', '.agents']) {
        addWatcher(base, `${directoryName}/skills/**`);
      }
      addWatcher(base, 'AGENTS.md');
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
  void provider.refresh();
}

function createModelLoader(log: vscode.OutputChannel): () => Promise<SkillsModel> {
  return () => {
    const workspaceFolders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
    const includeCompatibility = vscode.workspace
      .getConfiguration('opencodeSkillVisualizer')
      .get<boolean>('includeCompatibilitySkills', true);

    return discoverSkills({
      workspaceFolders,
      includeCompatibility,
      log: (message) => log.appendLine(message),
    });
  };
}

export function deactivate(): void {
  // Los recursos se liberan mediante context.subscriptions.
}
