const api = acquireVsCodeApi()
const status = document.getElementById('status')
const normalize = (s) => s.replaceAll('\\', '/').replace(/\/$/, '').toLowerCase()
function show(text) {
  status.hidden = false
  status.textContent = text
}
function insert(text) {
  const input = document.querySelector(
    '[data-testid=composer-editor][contenteditable=true],.ProseMirror[contenteditable=true]',
  )
  if (!input) {
    api.postMessage({ type: 'noComposer' })
    return
  }
  input.focus()
  document.execCommand('insertText', false, text)
}
window.addEventListener('message', async (e) => {
  if (e.data?.channel !== document.querySelector('meta[name=t3-channel]').content) return
  const data = e.data
  if (data.type === 'status') {
    if (data.text) show(data.text)
    else status.hidden = true
  }
  if (data.type === 'insert') insert(data.text)
  if (data.type !== 'start' || window.t3Host) return
  const { origin, token, folders, local } = data
  window.t3Host = {
    origin,
    token,
    local,
    ws: origin.replace(/^http/, 'ws'),
    matches: (path) => folders.some((folder) => normalize(folder) === normalize(path)),
    open: (path, root) => {
      if (!path || (!root && !/^(file:|[a-z]:[\\/]|\/)/i.test(path))) return false
      api.postMessage({ type: 'file', path, root })
      return true
    },
  }
  status.hidden = true
  try {
    await import('./src/bootstrap.ts')
  } catch (error) {
    show('T3 启动失败 · ' + error.message)
  }
})
document.getElementById('pair').onclick = () => api.postMessage({ type: 'pair' })
api.postMessage({ type: 'ready' })
