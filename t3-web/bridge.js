import {
  matchPathScore,
  matchWorkspaceProjectGroups,
  pickWorkspaceProject,
} from './workspaceMatch.js'

const api = acquireVsCodeApi()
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
const pendingPairs = new Map()
const pendingQuotes = new Map()
let pairSeq = 0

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

function requestPair(payload) {
  const id = String(++pairSeq)
  return new Promise((resolve, reject) => {
    pendingPairs.set(id, { resolve, reject })
    api.postMessage({ type: 'pairRequest', id, ...payload })
  })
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
  api.postMessage({ type: 'noComposer' })
}

retryBtn.addEventListener('click', () => api.postMessage({ type: 'retry' }))
settingsBtn.addEventListener('click', () => api.postMessage({ type: 'openSettings' }))

window.addEventListener('message', async (e) => {
  if (e.data?.channel !== channel) return
  const data = e.data
  if (data.type === 'addProject') {
    if (workspaceReady && openWorkspace) openWorkspace(data.request)
    else api.postMessage({ type: 'addProjectError', message: '请等待本机 T3 项目列表加载完成后重试。' })
    return
  }
  if (data.type === 'quoteResult') {
    pendingQuotes.get(data.id)?.(data.opened === true)
    return
  }
  if (data.type === 'pairResult' && typeof data.id === 'string') {
    const entry = pendingPairs.get(data.id)
    if (entry) {
      pendingPairs.delete(data.id)
      if (data.token) entry.resolve(data.token)
      else entry.reject(new Error(data.error || '配对失败，请检查凭据后重试。'))
    }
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
  const { origin, token, folders, local, canDesktopCli } = data
  window.t3Host = {
    origin,
    token: token ?? null,
    local,
    canDesktopCli: Boolean(canDesktopCli),
    primaryFolder: folders[0] ?? '',
    ws: origin.replace(/^http/, 'ws'),
    matches: (path) => matchPathScore(path, folders) > 0,
    matchScore: (path) => matchPathScore(path, folders),
    pickProject: (projects, connectedIds) => pickWorkspaceProject(projects, folders, connectedIds),
    matchProjectGroups: (groups) => matchWorkspaceProjectGroups(groups, folders),
    pair: (raw) => requestPair({ raw }),
    pairWithCli: () => requestPair({ cli: true }),
    reload: () => api.postMessage({ type: 'reload' }),
    openExternal: (url, event) => {
      event?.preventDefault()
      event?.stopPropagation()
      api.postMessage({ type: 'openExternal', channel, url: url.startsWith('//') ? `https:${url}` : url })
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
        if (!result.ok) api.postMessage({ type: 'addProjectError', message: result.message })
      },
    } : undefined,
    registerComposerInsert: (handler) => {
      composerInsertHandlers.add(handler)
      api.postMessage({ type: 'composerReady', channel, ready: true })
      return () => {
        composerInsertHandlers.delete(handler)
        if (!composerInsertHandlers.size)
          api.postMessage({ type: 'composerReady', channel, ready: false })
      }
    },
    openQuote: (id) => {
      if (!local || !id.startsWith('vscode-')) return Promise.resolve(false)
      if (pendingQuotes.has(id)) return Promise.resolve(true)
      return new Promise((resolve) => {
        const finish = (opened) => {
          clearTimeout(timer)
          pendingQuotes.delete(id)
          resolve(opened)
        }
        const timer = setTimeout(() => finish(false), 60000)
        pendingQuotes.set(id, finish)
        api.postMessage({ type: 'openQuote', id })
      })
    },
    open: (path, root) => {
      if (!path || (!root && !/^(file:|[a-z]:[\\/]|\/)/i.test(path))) return false
      api.postMessage({ type: 'file', path, root })
      return true
    },
  }
  connectRoot.hidden = true
  try {
    await import('./src/bootstrap.ts')
  } catch (error) {
    renderState({
      mode: 'error',
      error: error instanceof Error ? error.message : String(error),
    })
  }
})

api.postMessage({ type: 'ready', channel })
