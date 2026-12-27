const connectRoot = document.getElementById('t3-connect')
const titleEl = document.getElementById('t3c-title')
const descEl = document.getElementById('t3c-desc')
const alertEl = document.getElementById('t3c-alert')
const actionsEl = document.getElementById('t3c-actions')
const retryBtn = document.getElementById('t3c-retry')
const settingsBtn = document.getElementById('t3c-settings')
const footnoteEl = document.getElementById('t3c-footnote')

export function renderState(state) {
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

export function registerConnectionActions(emit) {
  retryBtn.addEventListener('click', () => emit({ type: 'retry' }))
  settingsBtn.addEventListener('click', () => emit({ type: 'openSettings' }))
}

export function hideConnection() {
  connectRoot.hidden = true
}
