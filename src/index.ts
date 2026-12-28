import type { ViewManager, Views } from './view'
import * as vscode from 'vscode'
import { setLanguage } from '../shared/i18n'
import { createConnection } from './connection'
import { createEditor } from './editor'
import { createReferenceCommand } from './referenceCommand'
import { createStatusBar } from './statusBar'
import { createViewManager } from './view'
import { createWorkspaceController } from './workspaceController'

const { window, workspace, commands } = vscode

export function activate(ctx: vscode.ExtensionContext) {
  setLanguage(vscode.env.language)
  const editor = createEditor(ctx)
  const views: Views = new Map()
  let manager: ViewManager
  const connection = createConnection(ctx, () => views.size > 0, () => manager.syncAll(), () => manager.renderAll())
  const projects = createWorkspaceController(connection, views, () => manager.sidebar, () => manager.open())
  manager = createViewManager(ctx, views, connection, editor, projects.choose)
  const { attach, open, openEditor, updateSettings } = manager
  const status = createStatusBar(ctx, connection, () => views.size, open)
  manager.listeners.add(status.update)
  const { reloadViews } = connection
  const command = (id: string, fn: (...args: any[]) => unknown) =>
    ctx.subscriptions.push(commands.registerCommand(`t3code.${id}`, fn))

  ctx.subscriptions.push(
    window.registerWebviewViewProvider(
      't3code.chat',
      { resolveWebviewView: attach },
      { webviewOptions: { retainContextWhenHidden: true } },
    ),
  )

  command('open', open)
  command('editor', openEditor)
  command('addProject', projects.handleAddProject)
  command('insert', createReferenceCommand(views, manager, connection, editor))
  command('status', status.show)
  command('copyDiagnostics', status.copy)
  command('refresh', async () => {
    if (!views.size)
      return open()
    await reloadViews()
  })
  command('disconnect', () => {
    projects.reset()
    return connection.reset(true)
  })
  ctx.subscriptions.push(
    connection,
    workspace.onDidChangeWorkspaceFolders(() => {
      projects.reset()
      updateSettings()
    }),
    workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('t3code.autoOpenWorkspace'))
        projects.reset()
      if (e.affectsConfiguration('t3code.autoOpenWorkspace') || e.affectsConfiguration('t3code.fileOpenMode'))
        updateSettings()
      if (e.affectsConfiguration('t3code.serverUrl')) {
        projects.reset()
        void connection.reset()
      }
    }),
  )
}
