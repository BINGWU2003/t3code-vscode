import type { Webview } from 'vscode'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { defineExtension } from 'reactive-vscode'
import { commands, env, ExtensionMode, Uri, window, workspace } from 'vscode'
import { controller } from '../shared/controller'
import { mock } from './agent/mock'

const { activate, deactivate } = defineExtension((ctx) => {
  let signalReady!: () => void
  const ready = new Promise<void>((resolve) => {
    signalReady = resolve
  })
  let panel: Webview | undefined
  const handle = controller(mock, {
    locale: env.language,
    load: () => ctx.workspaceState.get('sessions'),
    save: (data) => {
      void ctx.workspaceState.update('sessions', data)
    },
    emit: (r) => {
      void panel?.postMessage(r)
    },
    files: async q =>
      (await workspace.findFiles('**/*', '**/{.git,node_modules,dist}/**', 3000))
        .map(u => workspace.asRelativePath(u))
        .filter(p => p.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 12),
  })
  const root = Uri.joinPath(ctx.extensionUri, 'dist', 'webview')
  const dev = ctx.extensionMode !== ExtensionMode.Production && process.env.AGENT_HMR === '1'
  const origin = 'http://127.0.0.1:5174'
  ctx.subscriptions.push(
    commands.registerCommand('agent-starter.open', () => commands.executeCommand('agent-starter.chat.focus')),
    window.registerWebviewViewProvider(
      'agent-starter.chat',
      {
        resolveWebviewView(view) {
          const w = view.webview
          panel = w
          view.onDidDispose(() => {
            if (panel === w)
              panel = undefined
          })
          w.options = { enableScripts: true, localResourceRoots: [root] }
          w.onDidReceiveMessage((message) => {
            if (message?.type === 'ready')
              signalReady()
            void handle(message)
          })
          const source = w.asWebviewUri(root).toString()
          const policy = `default-src 'none'; style-src ${w.cspSource} 'unsafe-inline'; img-src ${w.cspSource} data:; script-src ${w.cspSource} ${dev ? origin : ''}; connect-src ${dev ? `${origin} ws://127.0.0.1:5174` : '\'none\''};`
          const html = dev
            ? `<html><head></head><body><div id="root"></div><script type="module" src="${origin}/src/dev.ts"></script></body></html>`
            : readFileSync(Uri.joinPath(root, 'index.html').fsPath, 'utf8').replaceAll(
                './assets/',
                `${source}/assets/`,
              )
          w.html = html.replace(
            '<head>',
            `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`,
          )
        },
      },
      { webviewOptions: { retainContextWhenHidden: true } },
    ),
  )
  return { ready, dev }
})
export { activate, deactivate }
