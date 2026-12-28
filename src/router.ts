import type { ViewColumn, Webview } from 'vscode'
import type { Methods } from '../shared/protocol'
import type { createEditor } from './editor'
import type { ManagedView } from './view'
import { commands, env, Uri, window } from 'vscode'
import { t } from '../shared/i18n'
import { parseMessage } from '../shared/protocol'
import { response } from '../shared/rpc'
import { openExternalLink } from './externalLink'

export function listen(view: Webview, state: ManagedView, host: {
  local: () => boolean
  column: ViewColumn
  editor: ReturnType<typeof createEditor>
  changed: () => void
  activity: () => void
  sync: () => void
  link: (online: boolean) => void
  retry: () => void
  reload: () => Promise<void>
  pair: (raw: string) => Promise<string>
  choose: (args: Methods['chooseWorkspace'][0]) => Promise<string | null>
}) {
  return view.onDidReceiveMessage(async (data) => {
    const channel = state.channel
    if (state.client.receive(data))
      return
    const m = parseMessage(data, channel)
    if (!m || (!state.ready && !(m.kind === 'event' && m.type === 'ready')))
      return
    if (m.kind === 'event') {
      switch (m.type) {
        case 'ready':
          state.ready = true
          host.sync()
          break
        case 'link':
          host.link(m.connected)
          break
        case 'activity':
          host.activity()
          break
        case 'composerReady':
          state.targetId = m.targetId
          host.changed()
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
            void window.showErrorMessage(t.external)
          break
      }
      return
    }
    try {
      const dispatch = async () => {
        if (m.method === 'pair')
          return host.pair(m.args)
        if (!host.local())
          return m.method === 'chooseWorkspace' ? null : false
        if (m.method === 'openDiff')
          return host.editor.openDiff(m.args, host.column)
        if (m.method === 'openFile')
          return host.editor.openFile(m.args, host.column)
        if (m.method === 'openQuote')
          return host.editor.openQuote(m.args, host.column)
        return host.choose(m.args)
      }
      const value = await dispatch()
      if (state.channel === channel)
        await view.postMessage(response(channel, m.method, m.id, value))
    }
    catch (error) {
      if (state.channel === channel)
        await view.postMessage(response(channel, m.method, m.id, null, error instanceof Error ? error.message : t.failed))
    }
  })
}
