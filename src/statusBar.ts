import type { ExtensionContext } from 'vscode'
import type { Connection } from './connection'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { commands, env, StatusBarAlignment, window } from 'vscode'
import { t } from '../shared/i18n'
import { diagnostics } from './diagnostics'

export function createStatusBar(context: ExtensionContext, connection: Connection, count: () => number, open: () => PromiseLike<unknown>) {
  const item = window.createStatusBarItem('t3code.status', StatusBarAlignment.Right, 30)
  item.name = 'T3 Code'
  item.command = 't3code.status'
  context.subscriptions.push(item)
  function update() {
    if (!count()) {
      item.hide()
      return
    }
    const icon = connection.endpoint ? connection.endpoint.token ? 'plug' : 'key' : connection.state.mode === 'offline' ? 'debug-disconnect' : 'sync~spin'
    item.text = `$(${icon}) T3 Code`
    item.tooltip = connection.diagnostic
    item.show()
  }
  function versions() {
    const info = JSON.parse(readFileSync(join(context.extensionPath, 'dist/web/upstream.json'), 'utf8'))
    return { version: context.extension.packageJSON.version as string, tag: String(info.tag) }
  }
  async function copy() {
    const { version, tag } = versions()
    await env.clipboard.writeText(diagnostics(connection, version, tag, count()))
    void window.showInformationMessage(t.copied)
  }
  async function show() {
    if (!count())
      await open()
    await connection.refresh()
    const { version, tag } = versions()
    const message = `${connection.diagnostic}\nT3 Code VS Code ${version} · T3 Web ${tag}`
    const action = await window.showInformationMessage(message, t.retry, t.settings, t.copy)
    if (action === t.retry)
      connection.retry()
    if (action === t.settings)
      await commands.executeCommand('workbench.action.openSettings', 't3code.serverUrl')
    if (action === t.copy)
      await copy()
  }
  return { update, show, copy }
}
