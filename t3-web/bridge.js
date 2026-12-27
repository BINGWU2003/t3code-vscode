import { keepEditorShortcut } from './editing'
import { createClient } from '../src/protocol'
import {
  matchPathScore,
  matchWorkspaceProjectGroups,
  pickWorkspaceProject,
} from './workspaceMatch.js'

const api = acquireVsCodeApi()
document.addEventListener('keydown', keepEditorShortcut)
const channel = document.querySelector('meta[name=t3-channel]').content
const connectRoot = document.getElementById('t3-connect')
const titleEl = document.getElementById('t3c-title')
const descEl = document.getElementById('t3c-desc')
const alertEl = document.getElementById('t3c-alert')
const actionsEl = document.getElementById('t3c-actions')
const retryBtn = document.getElementById('t3c-retry')
const settingsBtn = document.getElementById('t3c-settings')
const footnoteEl = document.getElementById('t3c-footnote')

const composerInsertHandlers = new Set()
let openWorkspace
let workspaceReady = false
const client = createClient(channel, message => api.postMessage(message))
const emit = event => client.event({ ...event, kind: 'event' })
window.addEventListener('pagehide', () => client.dispose(), { once: true })
let settings
let workspaceRevision = 0

function renderState(state) {
  const mode = state?.mode || 'searching'
  connectRoot.hidden = false
  if (state?.error) {
    alertEl.textContent = state.error
    alertEl.hidden = false
  } else {
    alertEl.textContent = ''
    alertEl.hidden = true
  }

  actionsEl.hidden = mode === 'searching'

  if (mode === 'searching') {
    titleEl.textContent = '正在连接 T3 Code'
    descEl.textContent = state?.customUrl
      ? `正在连接到已配置的服务器 ${state.customUrl}…`
      : '正在查找本机 T3 桌面端或已配置的服务地址…'
    footnoteEl.innerHTML = '请启动本机 <code>T3 Code</code> 桌面端，或在设置中配置 <code>t3code.serverUrl</code>。'
    return
  }

  if (mode === 'offline') {
    titleEl.textContent = '无法连接到 T3 服务'
    descEl.textContent = state?.customUrl
      ? `无法连接到 ${state.customUrl}，请确认服务已启动且地址可访问。`
      : '未检测到运行中的 T3 桌面端服务，扩展正在后台自动重连。'
    footnoteEl.innerHTML = '请先启动本机 <code>T3 Code</code> 桌面端，或在 VS Code 设置中将 <code>t3code.serverUrl</code> 指向远程 HTTPS 服务地址。'
    return
  }

  titleEl.textContent = 'T3 启动失败'
  descEl.textContent = '前端运行时初始化发生异常，请尝试重新连接。'
  footnoteEl.innerHTML = '如果问题持续出现，请检查服务版本是否兼容，或重新加载窗口。'
}

function insert(payload) {
  if (!payload) return
  for (const handler of [...composerInsertHandlers].reverse()) {
    try {
      if (handler(payload)) return
    } catch {
      // Try next mounted composer if one rejects.
    }
  }
  emit({ type: 'noComposer' })
}

retryBtn.addEventListener('click', () => emit({ type: 'retry' }))
settingsBtn.addEventListener('click', () => emit({ type: 'openSettings' }))

window.addEventListener('message', async (e) => {
  if (e.data?.channel !== channel) return
  const data = e.data
  if (data.kind === 'response') return client.receive(data)
  if (data.kind !== 'event') return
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
  if (data.type === 'addProject') {
    if (workspaceReady && openWorkspace) openWorkspace(data.request)
    else emit({ type: 'addProjectError', message: '请等待本机 T3 项目列表加载完成后重试。' })
    return
  }
  if (data.type === 'status') {
    if (data.state) renderState(data.state)
    else connectRoot.hidden = true
    return
  }
  if (data.type === 'insert') {
    insert(data.payload)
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
    appActivation: local ? {
      onRequest(handler) {
        openWorkspace = handler
        return () => { openWorkspace = undefined }
      },
      async setReady(ready) {
        workspaceReady = ready
      },
      async complete(result) {
        if (!result.ok) emit({ type: 'addProjectError', message: result.message })
      },
    } : undefined,
    registerComposerInsert: (handler) => {
      composerInsertHandlers.add(handler)
      emit({ type: 'composerReady', ready: true })
      return () => {
        composerInsertHandlers.delete(handler)
        if (!composerInsertHandlers.size)
          emit({ type: 'composerReady', ready: false })
      }
    },
    openQuote: id => local && id.startsWith('vscode-')
      ? client.request('openQuote', id).catch(() => false) : Promise.resolve(false),
    async openChatFile(targetId, resolve, root) {
      const mode = settings.fileOpenMode
      if (!local || targetId !== environmentId || !['auto', 'vscode'].includes(mode)) return false
      try {
        const path = await resolve()
        return await client.request('openFile', { path, root, workspaceOnly: mode === 'auto' })
      } catch {
        return false
      }
    },
    open: (path, root) => {
      if (!path || (!root && !/^(file:|[a-z]:[\\/]|\/)/i.test(path))) return false
      return client.request('openFile', { path, root }).catch(() => false)
    },
  }
  connectRoot.hidden = true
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
