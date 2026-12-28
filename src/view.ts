import type { HostEvent, Methods } from '../shared/protocol'
import type { HostClient } from '../shared/rpc'
import type { Connection, Endpoint } from './connection'
import type { createEditor } from './editor'
import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import * as vscode from 'vscode'
import { createHostClient } from '../shared/rpc'
import { renderConnectPage } from './connectPage'
import { listen } from './router'
import { settings } from './settings'

const { Uri, window, commands } = vscode

export interface ManagedView {
  server?: Endpoint
  client: HostClient
  channel: string
  ready: boolean
  started?: boolean
  offline?: boolean
  connected?: boolean
  targetId: string | null
  visible: () => boolean
}

export type Views = Map<vscode.Webview, ManagedView>

export function createViewManager(ctx: vscode.ExtensionContext, views: Views, connection: Connection, editor: ReturnType<typeof createEditor>, choose: (view: ManagedView, args: Methods['chooseWorkspace'][0]) => Promise<string | null>) {
  const web = Uri.joinPath(ctx.extensionUri, 'dist', 'web')
  const { refresh, reloadViews, exchangeAndStore } = connection
  const assets = Uri.joinPath(web, 'assets')
  const css = readdirSync(assets.fsPath).filter(name => name.startsWith('main-') && name.endsWith('.css'))
  let panel: vscode.WebviewPanel | undefined
  let sidebar: vscode.Webview | undefined
  let active: vscode.Webview | undefined

  const listeners = new Set<() => void>()
  function changed() {
    for (const listener of listeners) listener()
  }

  function render(view: vscode.Webview, initial = false) {
    const asset = (name: string) => view.asWebviewUri(Uri.joinPath(assets, name)).toString()
    const state = views.get(view)!
    state.started = false
    state.connected = false
    state.offline = false
    state.ready = false
    state.targetId = null
    state.server = connection.endpoint
    if (!initial) {
      state.client.dispose()
      state.channel = randomUUID()
      state.client = createHostClient(state.channel, message => view.postMessage(message))
    }
    changed()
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
    if (!state.ready)
      return
    if (connection.endpoint) {
      if (state.started) {
        if (state.offline)
          void view.postMessage({ channel: state.channel, kind: 'event', type: 'status', state: null } satisfies HostEvent)
        state.offline = false
        return
      }
      state.started = true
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
    state.offline = true
    void view.postMessage({ channel: state.channel, kind: 'event', type: 'status', state: connection.state } satisfies HostEvent)
  }

  function syncAll() {
    for (const view of views.keys()) sync(view)
    changed()
  }

  function attach(owner: vscode.WebviewPanel | vscode.WebviewView) {
    const v = owner.webview
    if (owner !== panel)
      sidebar = v
    v.options = { enableScripts: true, localResourceRoots: [web] }
    const channel = randomUUID()
    views.set(v, { channel, client: createHostClient(channel, message => v.postMessage(message)), ready: false, targetId: null, visible: () => owner.visible })
    const state = views.get(v)!
    const sub = listen(v, state, {
      editor,
      choose: args => choose(state, args),
      local: () => !!connection.endpoint?.local && state.server?.key === connection.endpoint.key && views.has(v),
      column: owner === panel ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
      changed,
      activity() {
        active = v
        changed()
      },
      sync: () => sync(v),
      reload: reloadViews,
      pair(raw) {
        const channel = state.channel
        return exchangeAndStore(raw, () => state.channel === channel)
      },
      link(online) {
        state.connected = online
        connection.linkChanged([...views.values()].some(view => view.connected))
      },
      retry: connection.retry,
    })
    const visibility = 'onDidChangeVisibility' in owner ? owner.onDidChangeVisibility(changed) : undefined
    owner.onDidDispose(() => {
      visibility?.dispose()
      state.client.dispose()
      state.channel = ''
      sub.dispose()
      views.delete(v)
      if (views.size)
        connection.linkChanged([...views.values()].some(view => view.connected))
      else
        connection.pause()
      if (sidebar === v)
        sidebar = undefined
      if (active === v)
        active = undefined
      changed()
    })
    render(v, true)
    void refresh()
  }

  const open = () => commands.executeCommand('t3code.chat.focus')
  function openEditor() {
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
      changed()
    })
    panel.onDidDispose(() => {
      panel = undefined
    })
    attach(panel)
  }
  function updateSettings() {
    for (const [view, state] of views) {
      if (state.ready)
        void view.postMessage({ channel: state.channel, kind: 'event', type: 'settings', settings: settings() } satisfies HostEvent)
    }
  }

  return {
    listeners,
    attach,
    open,
    openEditor,
    updateSettings,
    syncAll,
    renderAll() {
      for (const view of views.keys()) render(view)
    },
    get active() { return active },
    get sidebar() { return sidebar },
  }
}
export type ViewManager = ReturnType<typeof createViewManager>
