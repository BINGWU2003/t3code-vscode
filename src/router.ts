import type { ViewColumn, Webview } from 'vscode'
import type { createEditor } from './editor'
import { commands, env, Uri, window } from 'vscode'
import { openExternalLink } from './externalLink'
import { parseMessage } from './protocol'
import { addProject, settings } from './workspace'

export function listen(view: Webview, state: { channel: string, ready: boolean, composerReady: boolean }, host: {
  local: () => boolean
  column: ViewColumn
  editor: ReturnType<typeof createEditor>
  sync: () => void
  retry: () => void
  reload: () => Promise<void>
  pair: (raw: string) => Promise<string>
  approve: (folder: string) => Promise<boolean>
}) {
  return view.onDidReceiveMessage(async (data) => {
    const channel = state.channel
    const m = parseMessage(data, channel)
    if (!m || (!state.ready && !(m.kind === 'event' && m.type === 'ready')))
      return
    if (m.kind === 'event') {
      switch (m.type) {
        case 'ready':
          state.ready = true
          host.sync()
          break
        case 'composerReady':
          state.composerReady = m.ready
          break
        case 'retry':
          host.retry()
          break
        case 'reload':
          await host.reload()
          break
        case 'openSettings':
          void commands.executeCommand('workbench.action.openSettings', 't3code.serverUrl')
          break
        case 'openExternal':
          if (!await openExternalLink(m.url, url => env.openExternal(Uri.parse(url, true))))
            void window.showErrorMessage('无法在外部浏览器打开链接，请检查网址或系统默认浏览器。')
          break
        case 'noComposer':
          void window.showInformationMessage('请先打开一个 T3 会话。')
          break
        case 'addProjectError':
          void window.showErrorMessage(`添加项目失败：${m.message}`)
          break
      }
      return
    }
    const reply = { channel, kind: 'response', id: m.id }
    try {
      const dispatch = async () => {
        if (m.method === 'pair')
          return host.pair(m.args)
        if (!host.local())
          return false
        if (m.method === 'openFile')
          return host.editor.openFile(m.args, host.column)
        if (m.method === 'openQuote')
          return host.editor.openQuote(m.args, host.column)
        const { folder, candidates } = m.args
        if (!settings().folders.includes(folder))
          return null
        if (candidates.length) {
          const picked = await window.showQuickPick(candidates.map(c => ({
            label: c.title,
            description: c.root,
            detail: c.id,
            id: c.id,
          })), { title: `选择与 ${folder} 对应的 T3 项目` })
          return picked?.id ?? null
        }
        if (await host.approve(folder) && state.channel === channel && host.local() && settings().folders.includes(folder))
          await view.postMessage(addProject(channel, folder))
        return null
      }
      const value = await dispatch()
      if (state.channel === channel)
        await view.postMessage({ ...reply, value })
    }
    catch (error) {
      if (state.channel === channel)
        await view.postMessage({ ...reply, error: error instanceof Error ? error.message : '操作失败' })
    }
  })
}
