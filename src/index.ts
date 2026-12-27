import type { HostEvent } from '../shared/protocol'
import type { HostClient } from '../shared/rpc'
import type { Endpoint } from './connection'
import type { ComposerReferencePayload, InsertReferenceOptions } from './editorReference'
import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import * as vscode from 'vscode'
import { createHostClient } from '../shared/rpc'
import { createConnection } from './connection'
import { renderConnectPage } from './connectPage'
import { createEditor } from './editor'
import { buildEditorReferencePayload, buildFileUriPayload } from './editorReference'
import { resolveInsertTarget } from './insertTarget'
import { listen } from './router'
import { addProject, settings } from './workspace'
import { workspaceDecision } from './workspaceDecision'

const { window, workspace, commands, Uri } = vscode

export function activate(ctx: vscode.ExtensionContext) {
  const web = Uri.joinPath(ctx.extensionUri, 'dist', 'web')
  const editor = createEditor(ctx)
  const views = new Map<
    vscode.Webview,
    { server?: Endpoint, client: HostClient, channel: string, ready: boolean, composerReady: boolean, visible: () => boolean }
  >()
  const connection = createConnection(ctx, () => views.size > 0, syncAll, () => {
    for (const view of views.keys()) render(view)
  })
  const { refresh, reloadViews, exchangeAndStore } = connection
  const approvals = new Map<string, ReturnType<typeof workspaceDecision>>()
  function approve(folder: string) {
    if (!connection.endpoint?.local || !connection.endpoint.token)
      return Promise.resolve(false)
    const key = connection.endpoint.key
    if (!approvals.has(key)) {
      approvals.set(key, workspaceDecision(async path =>
        await window.showInformationMessage(`将当前工作区添加到 T3 Code？ ${path}`, '添加', '跳过') === '添加'))
    }
    return approvals.get(key)!(settings(), folder)
  }
  const assets = Uri.joinPath(web, 'assets')
  const css = readdirSync(assets.fsPath).filter(name => name.startsWith('main-') && name.endsWith('.css'))
  let panel: vscode.WebviewPanel | undefined
  let sidebar: vscode.Webview | undefined
  let active: vscode.Webview | undefined
  const command = (id: string, fn: (...args: any[]) => unknown) =>
    ctx.subscriptions.push(commands.registerCommand(`t3code.${id}`, fn))

  function render(view: vscode.Webview, initial = false) {
    const asset = (name: string) => view.asWebviewUri(Uri.joinPath(assets, name)).toString()
    const state = views.get(view)!
    state.ready = false
    state.composerReady = false
    state.server = connection.endpoint
    if (!initial) {
      state.client.dispose()
      state.channel = randomUUID()
      state.client = createHostClient(state.channel, message => view.postMessage(message))
    }
    view.html = renderConnectPage({
      cspSource: view.cspSource,
      origin: connection.endpoint?.origin ?? '',
      channel: state.channel,
      cssLinks: css.map(asset),
      mainScript: asset('main.js'),
    })
  }

  function sync(view: vscode.Webview) {
    const state = views.get(view)!
    // A running Webview only handles its first start message.
    const previous = state.server
    if (connection.endpoint && (
      previous?.origin !== connection.endpoint.origin
      || previous.key !== connection.endpoint.key
      || previous.token !== connection.endpoint.token
    )) {
      render(view)
      return
    }
    if (!connection.endpoint) {
      state.server = undefined
      state.composerReady = false
    }
    if (!state.ready)
      return
    if (connection.endpoint) {
      // Boot T3 Web as soon as an origin is discovered so T3's native /pair page handles authentication.
      void view.postMessage({
        channel: state.channel,
        type: 'start',
        kind: 'event',
        environmentId: connection.endpoint.environmentId,
        origin: connection.endpoint.origin,
        token: connection.endpoint.token ?? null,
        local: connection.endpoint.local,
        settings: settings(),
      } satisfies HostEvent)
      return
    }
    void view.postMessage({ channel: state.channel, kind: 'event', type: 'status', state: connection.state } satisfies HostEvent)
  }

  function syncAll() {
    for (const view of views.keys()) sync(view)
  }

  function attach(owner: vscode.WebviewPanel | vscode.WebviewView) {
    const v = owner.webview
    if (owner !== panel)
      sidebar = v
    v.options = { enableScripts: true, localResourceRoots: [web] }
    const channel = randomUUID()
    views.set(v, { channel, client: createHostClient(channel, message => v.postMessage(message)), ready: false, composerReady: false, visible: () => owner.visible })
    const state = views.get(v)!
    const sub = listen(v, state, {
      editor,
      approve,
      local: () => !!connection.endpoint?.local && state.server?.key === connection.endpoint.key && views.has(v),
      column: owner === panel ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
      activity: () => { active = v },
      sync: () => sync(v),
      reload: reloadViews,
      pair: exchangeAndStore,
      retry: connection.retry,
    })
    owner.onDidDispose(() => {
      state.client.dispose()
      state.channel = ''
      sub.dispose()
      views.delete(v)
      if (sidebar === v)
        sidebar = undefined
      if (active === v)
        active = undefined
    })
    render(v, true)
    void refresh()
  }
  ctx.subscriptions.push(
    window.registerWebviewViewProvider(
      't3code.chat',
      { resolveWebviewView: attach },
      { webviewOptions: { retainContextWhenHidden: true } },
    ),
  )
  const open = () => commands.executeCommand('t3code.chat.focus')
  command('open', open)
  command('addProject', async () => {
    if (!sidebar || !views.get(sidebar)?.visible())
      await open()
    const target = sidebar
    const state = target && views.get(target)
    const server = connection.endpoint
    if (!target || !state?.ready || !server?.token) {
      void window.showInformationMessage('请等待 T3 侧边栏连接并完成配对后重试。')
      return
    }
    if (!server.local) {
      void window.showInformationMessage('远程服务请在 T3 的「添加项目」中选择服务器目录。')
      return
    }
    const channel = state.channel
    const [folder] = await window.showOpenDialog({
      title: '添加项目到 T3 Code',
      openLabel: '添加项目',
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
    }) ?? []
    if (!folder)
      return
    if (folder.scheme !== 'file') {
      void window.showWarningMessage('请选择本机文件夹。')
      return
    }
    if (views.get(target)?.channel !== channel || connection.endpoint?.key !== server.key || !connection.endpoint.token) {
      void window.showWarningMessage('T3 连接已变化，请重新选择项目。')
      return
    }
    await addProject(state.client, folder.fsPath)
  })
  command('editor', () => {
    if (panel) {
      panel.reveal()
      return
    }
    panel = window.createWebviewPanel('t3code.editor', 'T3 Code', vscode.ViewColumn.Active, {
      retainContextWhenHidden: true,
    })
    panel.iconPath = Uri.joinPath(ctx.extensionUri, 'res', 'tab.svg')
    active = panel.webview
    panel.onDidChangeViewState((e) => {
      if (e.webviewPanel.active)
        active = e.webviewPanel.webview
    })
    panel.onDidDispose(() => {
      panel = undefined
    })
    attach(panel)
  })
  command('status', async () => {
    if (!views.size)
      await open()
    await refresh()
    const action = await window.showInformationMessage(connection.diagnostic, '重新检测', '服务设置')
    if (action === '重新检测')
      connection.retry()
    if (action === '服务设置')
      await commands.executeCommand('workbench.action.openSettings', 't3code.serverUrl')
  })
  command('refresh', async () => {
    if (!views.size)
      return open()
    await reloadViews()
  })
  command('disconnect', () => connection.reset(true))
  command('insert', async (arg?: unknown, selectedUris?: unknown[]) => {
    let payload: ComposerReferencePayload
    try {
      const uris = Array.isArray(selectedUris) && selectedUris.length > 0
        ? selectedUris.filter((item): item is vscode.Uri => item instanceof Uri && item.scheme === 'file')
        : arg instanceof Uri && arg.scheme === 'file'
          ? [arg]
          : []
      if (uris.length > 0) {
        payload = buildFileUriPayload(uris, uri => workspace.getWorkspaceFolder(uri as vscode.Uri)?.uri.fsPath)
      }
      else {
        const editor = window.activeTextEditor
        if (!editor || editor.document.uri.scheme !== 'file') {
          void window.showInformationMessage('请先选择本地文件。')
          return
        }
        const options: InsertReferenceOptions | undefined = typeof arg === 'object' && arg !== null
          ? arg as InsertReferenceOptions
          : undefined
        const root = workspace.getWorkspaceFolder(editor.document.uri)?.uri.fsPath
        payload = buildEditorReferencePayload(editor, root, options)
      }
    }
    catch (error) {
      void window.showInformationMessage(error instanceof Error ? error.message : '请先选择本地文件。')
      return
    }
    const target = await resolveInsertTarget(views, active, open, () => sidebar, () => {
      if (connection.endpoint)
        return connection.endpoint.token ? 'paired' : 'unpaired'
      return !connection.busy && connection.state.mode === 'offline' ? 'offline' : 'connecting'
    })
    const state = target && views.get(target)
    if (!connection.endpoint?.token) {
      void window.showInformationMessage(connection.endpoint ? '请先完成 T3 配对。' : '无法连接到 T3 服务，请检查连接后重试。')
      return
    }
    if (!target || !state?.visible() || !state.composerReady) {
      void window.showInformationMessage('请等待 T3 输入框加载完成或打开一个会话后重试。')
      return
    }
    let id: string | undefined
    if (payload.kind === 'quote' && connection.endpoint.local) {
      id = `vscode-${randomUUID()}`
    }
    try {
      const inserted = await state.client.request('insert', { ...payload, id })
      if (!inserted)
        void window.showInformationMessage('请先打开一个 T3 会话。')
      else if (id && payload.kind === 'quote')
        editor.remember(id, payload)
    }
    catch {
      void window.showWarningMessage('无法插入引用，请重新打开 T3 会话后重试。')
    }
  })
  function updateSettings() {
    for (const [view, state] of views) {
      if (state.ready)
        void view.postMessage({ channel: state.channel, kind: 'event', type: 'settings', settings: settings() } satisfies HostEvent)
    }
  }
  const timer = setInterval(refresh, 6000)
  ctx.subscriptions.push(
    { dispose: () => clearInterval(timer) },
    workspace.onDidChangeWorkspaceFolders(() => {
      approvals.clear()
      updateSettings()
    }),
    workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('t3code.autoOpenWorkspace'))
        approvals.clear()
      if (e.affectsConfiguration('t3code.autoOpenWorkspace') || e.affectsConfiguration('t3code.fileOpenMode'))
        updateSettings()
      if (e.affectsConfiguration('t3code.serverUrl')) {
        void connection.reset()
      }
    }),
  )
}
