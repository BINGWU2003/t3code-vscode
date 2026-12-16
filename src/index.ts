import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import process from 'node:process'
import * as vscode from 'vscode'
import { desktopLink, discover, pair, request } from './server'

const { window, workspace, commands, Uri } = vscode

interface Endpoint {
  origin: string
  key: string
  token?: string
  local: boolean
}
export function activate(ctx: vscode.ExtensionContext) {
  const web = Uri.joinPath(ctx.extensionUri, 'dist', 'web')
  const assets = Uri.joinPath(web, 'assets')
  const css = readdirSync(assets.fsPath).filter(name => name.startsWith('main-') && name.endsWith('.css'))
  const views = new Map<
    vscode.Webview,
    { id: string, channel: string, ready: boolean, visible: () => boolean }
  >()
  let panel: vscode.WebviewPanel | undefined
  let active: vscode.Webview | undefined
  let endpoint: Endpoint | undefined
  let busy = false
  let pairing = false
  const command = (id: string, fn: () => unknown) =>
    ctx.subscriptions.push(commands.registerCommand(`t3code.${id}`, fn))
  function render(view: vscode.Webview, origin: string) {
    const src = view.cspSource
    const asset = (name: string) => view.asWebviewUri(Uri.joinPath(assets, name)).toString()
    const state = views.get(view)!
    state.ready = false
    state.id = origin
    state.channel = randomUUID()
    view.html = `<!doctype html><html><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${src} 'wasm-unsafe-eval'; style-src ${src} 'unsafe-inline'; font-src ${src} data:; img-src ${src} blob: data: https: ${origin}; connect-src ${src} blob: data: ${origin} ${origin.replace(/^http/, 'ws')}; worker-src ${src} blob:; media-src ${src} blob: data: ${origin}; frame-src blob:;">
    <meta name="t3-channel" content="${state.channel}"><meta name="viewport" content="width=device-width,initial-scale=1">
    ${css.map(f => `<link rel="stylesheet" href="${asset(f)}">`).join('')}
    <style>body{padding:0;margin:0}#notice{position:fixed;z-index:2147483646;top:0;left:0;right:0;background:var(--vscode-sideBar-background);color:var(--vscode-foreground);padding:18px;font:13px/1.6 var(--vscode-font-family)}
    #notice:has([hidden]){display:none}#pair{display:block;margin-top:12px;border:0;padding:5px 14px;color:var(--vscode-button-foreground);background:var(--vscode-button-background);cursor:pointer}</style></head>
    <body><div id="root"></div><div id="notice"><strong>T3 Code</strong><div id="status">正在连接…</div><button id="pair">配对服务器</button></div>
    <script type="module" src="${asset('main.js')}"></script></body></html>`
  }
  let message = '正在查找 T3 服务…'
  function sync(view: vscode.Webview) {
    const state = views.get(view)!
    const origin = endpoint?.origin
    if (origin && state.id !== origin) {
      render(view, origin)
      return
    }
    if (!state.ready)
      return
    if (endpoint?.token) {
      void view.postMessage({
        channel: state.channel,
        type: 'start',
        origin,
        token: endpoint.token,
        local: endpoint.local,
        folders: workspace.workspaceFolders?.map(f => f.uri.fsPath) ?? [],
      })
    }
    void view.postMessage({ channel: state.channel, type: 'status', text: message })
  }
  async function refresh() {
    if (busy || !views.size)
      return
    busy = true
    try {
      const custom = workspace.getConfiguration('t3code').get('serverUrl', '')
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
      endpoint = {
        origin,
        key,
        local: !custom || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname),
        token: info.authenticated ? token : undefined,
      }
      message = endpoint.token
        ? ''
        : info.auth?.bootstrapMethods?.includes('one-time-token')
          ? `已发现 ${origin}。请使用 T3 的一次性配对链接。`
          : `已发现 ${origin}。点击配对，使用本机 T3 CLI 授权或粘贴一次性链接。`
    }
    catch {
      endpoint = undefined
      message = 'T3 服务不可用，正在自动重连。请启动桌面端或检查 t3code.serverUrl。'
    }
    finally {
      busy = false
      for (const view of views.keys()) sync(view)
    }
  }
  async function connect() {
    await refresh()
    const server = endpoint
    if (!server) {
      void window.showWarningMessage(message)
      return
    }
    if (pairing)
      return
    pairing = true
    try {
      let raw: string | undefined
      if (process.platform === 'win32' && server.key.startsWith('t3code:desktop:')) {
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
      if (server.origin !== endpoint?.origin || server.key !== endpoint?.key)
        throw new Error('Server endpoint changed during pairing')
      const token = await pair(server.origin, raw)
      await ctx.secrets.store(server.key, token)
      for (const view of views.keys()) render(view, server.origin)
      await refresh()
    }
    catch {
      void window.showErrorMessage('配对失败，请检查服务器及链接是否有效或已过期。')
    }
    finally {
      pairing = false
    }
  }
  function attach(owner: vscode.WebviewPanel | vscode.WebviewView) {
    const v = owner.webview
    v.options = { enableScripts: true, localResourceRoots: [web] }
    views.set(v, { id: '', channel: '', ready: false, visible: () => owner.visible })
    const sub = v.onDidReceiveMessage(async (m) => {
      if (m?.type === 'ready' && views.has(v)) {
        views.get(v)!.ready = true
        sync(v)
      }
      if (m?.type === 'pair')
        await connect()
      if (m?.type === 'noComposer')
        void window.showInformationMessage('请先打开一个 T3 会话。')
      if (m?.type === 'file' && endpoint?.local && typeof m.path === 'string') {
        try {
          const uri = m.path.startsWith('file://') ? Uri.parse(m.path) : null
          const raw = uri ? uri.fsPath + (uri.fragment ? `#${uri.fragment}` : '') : m.path
          const [, name, line, col] = raw.match(/^(.*?)(?:[:#]L?(\d+)(?::(\d+))?)?$/)!
          const file = Uri.file(isAbsolute(name) ? name : resolve(m.root, name))
          if (
            !workspace.getWorkspaceFolder(file)
            && (await window.showWarningMessage(`打开工作区外文件 ${file.fsPath}？`, '打开')) !== '打开'
          ) {
            return
          }
          const pos = new vscode.Position(
            Math.max(0, Number(line || 1) - 1),
            Math.max(0, Number(col || 1) - 1),
          )
          await window.showTextDocument(file, {
            selection: new vscode.Range(pos, pos),
            viewColumn: owner === panel ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
          })
        }
        catch {
          void window.showWarningMessage('无法打开该文件。')
        }
      }
    })
    owner.onDidDispose(() => {
      sub.dispose()
      views.delete(v)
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
  command('editor', () => {
    if (panel) {
      panel.reveal()
      return
    }
    panel = window.createWebviewPanel('t3code.editor', 'T3 Code', vscode.ViewColumn.Active, {
      retainContextWhenHidden: true,
    })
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
    for (const view of views.keys()) render(view, '')
    await refresh()
  })
  command('insert', async () => {
    const editor = window.activeTextEditor
    if (!editor || editor.document.uri.scheme !== 'file') {
      void window.showInformationMessage('请先选择本地文件。')
      return
    }
    const selection = editor.document.getText(editor.selection)
    const text
      = `@${
        editor.document.fileName
      }${selection ? `#L${editor.selection.start.line + 1}\n${selection}\n` : ' '}`
    if (!views.size)
      await open()
    const target
      = active && views.get(active)?.visible() ? active : [...views].find(([, s]) => s.visible())?.[0]
    if (target && endpoint?.token)
      await target.postMessage({ channel: views.get(target)?.channel, type: 'insert', text })
    else void window.showInformationMessage('请先打开已配对的 T3 会话。')
  })
  const timer = setInterval(refresh, 6000)
  ctx.subscriptions.push(
    { dispose: () => clearInterval(timer) },
    workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('t3code.serverUrl')) {
        endpoint = undefined
        for (const v of views.keys()) render(v, '')
        void refresh()
      }
    }),
  )
}
