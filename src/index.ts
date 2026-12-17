import type { ConnectState } from './connectPage'
import type { ComposerReferencePayload, InsertReferenceOptions } from './editorReference'
import { createHash, randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import process from 'node:process'
import * as vscode from 'vscode'
import { renderConnectPage } from './connectPage'
import { buildEditorReferencePayload, buildFileUriPayload } from './editorReference'
import { openExternalLink } from './externalLink'
import { resolveInsertTarget } from './insertTarget'
import { desktopLink, discover, pair, request } from './server'

const { window, workspace, commands, Uri } = vscode

type Quote = Extract<ComposerReferencePayload, { kind: 'quote' }>
interface QuoteTarget {
  id: string
  path: string
  range: Quote['range']
  hash: string
}

function quoteHash(code: string) {
  return createHash('sha256').update(code.replaceAll('\r\n', '\n')).digest('hex')
}

interface Endpoint {
  origin: string
  key: string
  token?: string
  local: boolean
  canDesktopCli: boolean
}

async function confirmFile(file: vscode.Uri) {
  return !!workspace.getWorkspaceFolder(file)
    || (await window.showWarningMessage(`打开工作区外文件 ${file.fsPath}？`, '打开')) === '打开'
}

export function activate(ctx: vscode.ExtensionContext) {
  const web = Uri.joinPath(ctx.extensionUri, 'dist', 'web')
  const quotes = ctx.workspaceState.get<QuoteTarget[]>('quoteTargets', [])
  const assets = Uri.joinPath(web, 'assets')
  const css = readdirSync(assets.fsPath).filter(name => name.startsWith('main-') && name.endsWith('.css'))
  const views = new Map<
    vscode.Webview,
    { id: string, channel: string, ready: boolean, composerReady: boolean, visible: () => boolean }
  >()
  let panel: vscode.WebviewPanel | undefined
  let sidebar: vscode.Webview | undefined
  let active: vscode.Webview | undefined
  let endpoint: Endpoint | undefined
  let busy = false
  let pairing = false
  let connectState: ConnectState = { mode: 'searching' }

  const command = (id: string, fn: (...args: any[]) => unknown) =>
    ctx.subscriptions.push(commands.registerCommand(`t3code.${id}`, fn))

  function render(view: vscode.Webview, origin: string) {
    const asset = (name: string) => view.asWebviewUri(Uri.joinPath(assets, name)).toString()
    const state = views.get(view)!
    state.ready = false
    state.composerReady = false
    state.id = origin
    state.channel = randomUUID()
    view.html = renderConnectPage({
      cspSource: view.cspSource,
      origin,
      channel: state.channel,
      cssLinks: css.map(asset),
      mainScript: asset('main.js'),
    })
  }

  function sync(view: vscode.Webview) {
    const state = views.get(view)!
    const origin = endpoint?.origin
    if (origin && state.id !== origin) {
      render(view, origin)
      return
    }
    if (!state.ready)
      return
    if (endpoint) {
      // Boot T3 Web as soon as an origin is discovered so T3's native /pair page handles authentication.
      void view.postMessage({
        channel: state.channel,
        type: 'start',
        origin: endpoint.origin,
        token: endpoint.token ?? null,
        local: endpoint.local,
        canDesktopCli: endpoint.canDesktopCli,
        folders: workspace.workspaceFolders?.map(f => f.uri.fsPath) ?? [],
      })
      return
    }
    void view.postMessage({ channel: state.channel, type: 'status', state: connectState })
  }

  function syncAll() {
    for (const view of views.keys()) sync(view)
  }

  function setConnectState(next: ConnectState) {
    connectState = next
    syncAll()
  }

  async function refresh() {
    if (busy || pairing || !views.size)
      return
    busy = true
    const custom = workspace.getConfiguration('t3code').get('serverUrl', '').trim()
    try {
      const origin = await discover(custom)
      const descriptor = await request(origin, '/.well-known/t3/environment')
      if (typeof descriptor.environmentId !== 'string')
        throw new Error('Missing environmentId')
      const key = `t3code:${custom ? origin : 'desktop'}:${descriptor.environmentId}`
      const token = await ctx.secrets.get(key)
      const info = await request(
        origin,
        '/api/auth/session',
        token ? { headers: { Authorization: `Bearer ${token}` } } : {},
      )
      const local = !custom || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)
      endpoint = {
        origin,
        key,
        local,
        canDesktopCli: process.platform === 'win32' && key.startsWith('t3code:desktop:'),
        token: info.authenticated ? token : undefined,
      }
      connectState = { mode: 'searching', customUrl: custom || undefined }
    }
    catch {
      endpoint = undefined
      connectState = {
        mode: 'offline',
        customUrl: custom || undefined,
      }
    }
    finally {
      busy = false
      syncAll()
    }
  }

  async function exchangeAndStore(raw: string): Promise<string> {
    const server = endpoint
    if (!server)
      throw new Error('T3 服务不可用，请启动桌面端或检查 t3code.serverUrl。')
    if (pairing)
      throw new Error('正在配对中，请稍候。')
    pairing = true
    try {
      const token = await pair(server.origin, raw)
      if (server.origin !== endpoint?.origin || server.key !== endpoint?.key)
        throw new Error('服务地址已变更，请重新配对。')
      await ctx.secrets.store(server.key, token)
      endpoint = { ...server, token }
      return token
    }
    finally {
      pairing = false
    }
  }

  async function reloadViews() {
    for (const view of views.keys()) render(view, endpoint?.origin ?? '')
    await refresh()
  }

  async function connect() {
    await refresh()
    const server = endpoint
    if (!server) {
      void window.showWarningMessage('T3 服务不可用，请启动桌面端或检查 t3code.serverUrl。')
      return
    }
    if (pairing)
      return
    try {
      let raw: string | undefined
      if (server.canDesktopCli) {
        const mode = await window.showQuickPick(['使用本机 T3 CLI 配对', '粘贴一次性链接'], {
          title: `配对 ${server.origin} · CLI 将授予 T3 默认客户端权限`,
        })
        if (!mode)
          return
        if (mode.startsWith('使用')) {
          try {
            raw = await desktopLink()
          }
          catch {
            void window.showWarningMessage('本机 CLI 不可用，请用 t3 pair 生成链接。')
          }
        }
      }
      raw ??= await window.showInputBox({
        password: true,
        title: `配对 ${server.origin}`,
        prompt: '输入该服务器的一次性配对链接或令牌',
        ignoreFocusOut: true,
      })
      if (!raw)
        return
      await exchangeAndStore(raw)
      await reloadViews()
    }
    catch (error) {
      void window.showErrorMessage(
        error instanceof Error && error.message
          ? `配对失败：${error.message}`
          : '配对失败，请检查服务器及链接是否有效或已过期。',
      )
    }
  }

  function attach(owner: vscode.WebviewPanel | vscode.WebviewView) {
    const v = owner.webview
    if (owner !== panel)
      sidebar = v
    v.options = { enableScripts: true, localResourceRoots: [web] }
    views.set(v, { id: '', channel: '', ready: false, composerReady: false, visible: () => owner.visible })
    const sub = v.onDidReceiveMessage(async (m) => {
      const state = views.get(v)
      if (m?.type === 'openExternal') {
        if (!state?.ready || m.channel !== state.channel)
          return
        const opened = await openExternalLink(m.url, url => vscode.env.openExternal(Uri.parse(url, true)))
        if (!opened)
          void window.showErrorMessage('无法在外部浏览器打开链接，请检查网址或系统默认浏览器。')
        return
      }
      if (m?.type === 'composerReady' && state && m.channel === state.channel)
        state.composerReady = m.ready === true
      if (m?.type === 'ready' && state && m.channel === state.channel) {
        state.ready = true
        sync(v)
      }
      if (m?.type === 'pair')
        await connect()
      if (m?.type === 'pairRequest' && typeof m.id === 'string') {
        const channel = views.get(v)?.channel
        try {
          const raw = m.cli === true ? await desktopLink() : String(m.raw ?? '')
          const token = await exchangeAndStore(raw)
          void v.postMessage({ channel, type: 'pairResult', id: m.id, token })
        }
        catch (error) {
          void v.postMessage({
            channel,
            type: 'pairResult',
            id: m.id,
            error: error instanceof Error && error.message ? error.message : '配对失败，请检查凭据后重试。',
          })
        }
      }
      if (m?.type === 'reload')
        await reloadViews()
      if (m?.type === 'retry') {
        setConnectState({ mode: 'searching', customUrl: connectState.customUrl })
        await refresh()
      }
      if (m?.type === 'openSettings')
        void commands.executeCommand('workbench.action.openSettings', 't3code.serverUrl')
      if (m?.type === 'noComposer')
        void window.showInformationMessage('请先打开一个 T3 会话。')
      if (m?.type === 'addProjectError' && typeof m.message === 'string')
        void window.showErrorMessage(`添加项目失败：${m.message}`)
      if (m?.type === 'openQuote' && typeof m.id === 'string') {
        const channel = views.get(v)?.channel
        const target = quotes.find(item => item.id === m.id)
        let opened = false
        try {
          if (!endpoint?.local || !target)
            return
          const file = Uri.file(target.path)
          if (!await confirmFile(file))
            return
          const document = await workspace.openTextDocument(file)
          const { start, end } = target.range
          const selection = new vscode.Range(start.line, start.character, end.line, end.character)
          if (!document.validateRange(selection).isEqual(selection) || quoteHash(document.getText(selection)) !== target.hash)
            return
          const existing = window.visibleTextEditors.find(editor => editor.document === document)
          const viewColumn = existing?.viewColumn ?? (owner === panel ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active)
          await window.showTextDocument(document, { selection, viewColumn })
          opened = true
        }
        catch {
          // The composer can still show the captured excerpt.
        }
        finally {
          void v.postMessage({ channel, type: 'quoteResult', id: m.id, opened })
        }
        return
      }
      if (m?.type === 'file' && endpoint?.local && typeof m.path === 'string') {
        try {
          const uri = m.path.startsWith('file://') ? Uri.parse(m.path) : null
          const raw = uri ? uri.fsPath + (uri.fragment ? `#${uri.fragment}` : '') : m.path
          const [, name, line, col] = raw.match(/^(.*?)(?:[:#]L?(\d+)(?::(\d+))?)?$/)!
          if (!isAbsolute(name) && typeof m.root !== 'string')
            return
          const file = Uri.file(isAbsolute(name) ? name : resolve(m.root, name))
          if (!await confirmFile(file)) {
            return
          }
          const viewColumn = owner === panel ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active
          const pos = new vscode.Position(
            Math.max(0, Number(line || 1) - 1),
            Math.max(0, Number(col || 1) - 1),
          )
          try {
            await window.showTextDocument(file, {
              selection: new vscode.Range(pos, pos),
              viewColumn,
            })
          }
          catch {
            await commands.executeCommand('vscode.open', file, { viewColumn })
          }
        }
        catch {
          void window.showWarningMessage('无法打开该文件。')
        }
      }
    })
    owner.onDidDispose(() => {
      sub.dispose()
      views.delete(v)
      if (sidebar === v)
        sidebar = undefined
      if (active === v)
        active = undefined
    })
    render(v, endpoint?.origin ?? '')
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
    const server = endpoint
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
    if (views.get(target)?.channel !== channel || endpoint?.key !== server.key || !endpoint.token
      || !await target.postMessage({
        channel,
        type: 'addProject',
        request: { version: 1, requestId: randomUUID(), type: 'open-workspace', platform: process.platform, workspaceRoot: folder.fsPath },
      })) {
      void window.showWarningMessage('T3 连接已变化，请重新选择项目。')
    }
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
  command('pair', async () => {
    if (!views.size)
      await open()
    await connect()
  })
  command('disconnect', async () => {
    if (endpoint)
      await ctx.secrets.delete(endpoint.key)
    endpoint = undefined
    connectState = { mode: 'searching' }
    await reloadViews()
  })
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
      if (endpoint)
        return endpoint.token ? 'paired' : 'unpaired'
      return !busy && connectState.mode === 'offline' ? 'offline' : 'connecting'
    })
    const state = target && views.get(target)
    if (!endpoint?.token) {
      void window.showInformationMessage(endpoint ? '请先完成 T3 配对。' : '无法连接到 T3 服务，请检查连接后重试。')
      return
    }
    if (!target || !state?.visible() || !state.composerReady) {
      void window.showInformationMessage('请等待 T3 输入框加载完成或打开一个会话后重试。')
      return
    }
    let id: string | undefined
    if (payload.kind === 'quote' && endpoint.local) {
      id = `vscode-${randomUUID()}`
      quotes.unshift({ id, path: payload.fsPath, range: payload.range, hash: quoteHash(payload.code) })
      quotes.splice(256)
      void ctx.workspaceState.update('quoteTargets', quotes)
    }
    if (!await target.postMessage({ channel: state.channel, type: 'insert', payload: { ...payload, id } }))
      void window.showWarningMessage('无法插入引用，请重新打开 T3 会话后重试。')
  })
  const timer = setInterval(refresh, 6000)
  ctx.subscriptions.push(
    { dispose: () => clearInterval(timer) },
    workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('t3code.serverUrl')) {
        endpoint = undefined
        connectState = { mode: 'searching' }
        void reloadViews()
      }
    }),
  )
}
