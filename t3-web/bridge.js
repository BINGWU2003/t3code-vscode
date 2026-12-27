import { keepEditorShortcut } from './editing'
import { validHostEvent } from '../shared/protocol'
import { createClient } from '../shared/rpc'
import { createNativeDiff } from './nativeDiff.js'
import { createViewRequests } from './viewRequests.js'
import { hideConnection, registerConnectionActions, renderState } from './connectionView.js'
import {
  matchPathScore,
  matchWorkspaceProjectGroups,
  pickWorkspaceProject,
} from './workspaceMatch.js'

const api = acquireVsCodeApi()
document.addEventListener('keydown', keepEditorShortcut)
const channel = document.querySelector('meta[name=t3-channel]').content
const client = createClient(channel, message => api.postMessage(message))
const emit = event => client.event({ ...event, kind: 'event' })
window.addEventListener('pagehide', () => client.dispose(), { once: true })
let settings
let workspaceRevision = 0

function markActive() {
  emit({ type: 'activity' })
}
window.addEventListener('focus', markActive)
window.addEventListener('pointerdown', markActive, true)
document.addEventListener('focusin', markActive)

registerConnectionActions(emit)
const requests = createViewRequests(channel, message => api.postMessage(message), emit)

window.addEventListener('message', async (e) => {
  if (e.data?.channel !== channel) return
  const data = e.data
  if (data.kind === 'response') return client.receive(data)
  if (data.kind === 'request') return requests.receive(data)
  if (!validHostEvent(data, channel)) return
  if (data.type === 'settings') {
    const previous = settings
    settings = data.settings
    if (previous && (JSON.stringify(settings.folders) !== JSON.stringify(previous.folders) ||
        settings.autoOpenWorkspace !== previous.autoOpenWorkspace)) {
      workspaceRevision++
      window.dispatchEvent(new Event('t3-workspace'))
    }
    return
  }
  if (data.type === 'status') {
    if (data.state) renderState(data.state)
    else hideConnection()
    return
  }
  if (data.type !== 'start' || window.t3Host) return
  const { origin, token, environmentId, local } = data
  settings = data.settings
  window.t3Host = {
    origin,
    token: token ?? null,
    local,
    ws: origin.replace(/^http/, 'ws'),
    environmentId,
    get folders() { return settings.folders },
    get revision() { return workspaceRevision },
    get autoOpenWorkspace() { return settings.autoOpenWorkspace },
    chooseWorkspace: (folder, candidates) => client.request('chooseWorkspace', { folder, candidates }),
    matches: (path) => matchPathScore(path, settings.folders) > 0,
    matchScore: (path) => matchPathScore(path, settings.folders),
    pickProject: (projects, connectedIds) => pickWorkspaceProject(projects, settings.folders, connectedIds),
    matchProjectGroups: (groups, threads) => matchWorkspaceProjectGroups(groups, settings.folders, threads, local ? environmentId : undefined),
    pair: raw => client.request('pair', raw),
    reload: () => emit({ type: 'reload' }),
    openExternal: (url) => {
      emit({ type: 'openExternal', url: url.startsWith('//') ? `https:${url}` : url })
    },
    appActivation: local ? requests.appActivation : undefined,
    registerComposerInsert: requests.registerComposerInsert,
    openDiff: createNativeDiff(client, environmentId, local, () => settings.fileOpenMode),
    openQuote: quote => local && settings.fileOpenMode !== 'preview' && quote.id.startsWith('vscode-')
      ? client.request('openQuote', quote).catch(() => false) : Promise.resolve(false),
    async openChatFile(targetId, resolve, root) {
      const mode = settings.fileOpenMode
      if (!local || targetId !== environmentId || !['workspace', 'vscode'].includes(mode)) return false
      try {
        const path = await resolve()
        return await client.request('openFile', { path, root, workspaceOnly: mode === 'workspace' })
      } catch {
        return false
      }
    },
    open: (path, root) => {
      if (!path || (!root && !/^(file:|[a-z]:[\\/]|\/)/i.test(path))) return false
      return client.request('openFile', { path, root }).catch(() => false)
    },
  }
  hideConnection()
  try {
    await import('./.cache/src/bootstrap.ts')
  } catch (error) {
    renderState({
      mode: 'error',
      error: error instanceof Error ? error.message : String(error),
    })
  }
})

emit({ type: 'ready' })
