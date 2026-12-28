import type { Candidate, HostEvent, Methods, Settings } from '../shared/protocol'
import type { WorkspaceProjectGroupLike, WorkspaceProjectLike, WorkspaceThread } from './workspaceMatch'
import { setLanguage } from '../shared/i18n'
import { validHostEvent } from '../shared/protocol'
import { channel, client, post, sendHost } from './channel'
import { hideConnection, registerConnectionActions, renderState } from './connectionView'
import { keepEditorShortcut } from './editing'
import { createNativeDiff } from './nativeDiff'
import { createViewRequests } from './viewRequests'
import {
  matchPathScore,
  matchWorkspaceProjectGroups,
  pickWorkspaceProject,
} from './workspaceMatch'

declare global {
  interface Window {
    t3Host?: ReturnType<typeof createHost>
  }
}

setLanguage(document.documentElement?.lang || 'zh-CN')
document.addEventListener('keydown', keepEditorShortcut)
let settings: Settings
let workspaceRevision = 0
const requests = createViewRequests(channel, post, sendHost)

function markActive() {
  requests.runtime.update()
  sendHost({ type: 'activity' })
}
window.addEventListener('focus', markActive)
window.addEventListener('pointerdown', markActive, true)
document.addEventListener('focusin', markActive)

registerConnectionActions(sendHost)

window.addEventListener('message', async ({ data }: MessageEvent<unknown>) => {
  if (!validHostEvent(data, channel)) {
    if (!client.receive(data))
      requests.receive(data)
    return
  }
  if (data.type === 'settings') {
    const previous = settings
    settings = data.settings
    if (previous && (JSON.stringify(settings.folders) !== JSON.stringify(previous.folders)
      || settings.autoOpenWorkspace !== previous.autoOpenWorkspace)) {
      workspaceRevision++
      window.dispatchEvent(new Event('t3-workspace'))
    }
    return
  }
  if (data.type === 'status') {
    if (data.state)
      renderState(data.state)
    else hideConnection()
    return
  }
  if (data.type !== 'start' || window.t3Host)
    return
  settings = data.settings
  window.t3Host = createHost(data)
  hideConnection()
  try {
    await import('~/bootstrap')
  }
  catch (error) {
    renderState({
      mode: 'error',
      error: error instanceof Error ? error.message : String(error),
    })
  }
})

function createHost({ origin, token, environmentId, local }: Extract<HostEvent, { type: 'start' }>) {
  return {
    origin,
    token: token ?? null,
    local,
    ws: origin.replace(/^http/, 'ws'),
    environmentId,
    get folders() { return settings.folders },
    get revision() { return workspaceRevision },
    get autoOpenWorkspace() { return settings.autoOpenWorkspace },
    runtime: requests.runtime,
    chooseWorkspace: (folder: string, candidates: Candidate[]) => client.request('chooseWorkspace', { folder, candidates, navigation: requests.runtime.navigation }),
    matches: (path: string) => matchPathScore(path, settings.folders) > 0,
    matchScore: (path: string) => matchPathScore(path, settings.folders),
    pickProject: <T extends WorkspaceProjectLike>(projects: readonly T[], connectedIds: readonly string[]) => pickWorkspaceProject(projects, settings.folders, connectedIds),
    matchProjectGroups: (groups: readonly WorkspaceProjectGroupLike[], threads: readonly WorkspaceThread[]) => matchWorkspaceProjectGroups(groups, settings.folders, threads, local ? environmentId : undefined),
    pair: (raw: string) => client.request('pair', raw),
    reportLink: (connected: boolean) => sendHost({ type: 'link', connected }),
    reload: () => sendHost({ type: 'reload' }),
    openExternal: (url: string) => {
      sendHost({ type: 'openExternal', url: url.startsWith('//') ? `https:${url}` : url })
    },
    appActivation: local ? requests.appActivation : undefined,
    registerComposerInsert: requests.registerComposerInsert,
    openDiff: createNativeDiff(client, environmentId, local, () => settings.fileOpenMode),
    openQuote: (quote: Methods['openQuote'][0]) => local && settings.fileOpenMode !== 'preview' && quote.id.startsWith('vscode-')
      ? client.request('openQuote', quote).catch(() => false)
      : Promise.resolve(false),
    async openChatFile(targetId: string | null, resolve: () => Promise<string>, root?: string | null) {
      const mode = settings.fileOpenMode
      if (!local || targetId !== environmentId || !['workspace', 'vscode'].includes(mode))
        return false
      try {
        const path = await resolve()
        return await client.request('openFile', { path, root: root ?? null, workspaceOnly: mode === 'workspace' })
      }
      catch {
        return false
      }
    },
    open: (path: string, root?: string | null) => {
      if (!path || (!root && !/^(?:file:|[a-z]:[\\/]|\/)/i.test(path)))
        return false
      return client.request('openFile', { path, root: root ?? null }).catch(() => false)
    },
  }
}

sendHost({ type: 'ready' })
