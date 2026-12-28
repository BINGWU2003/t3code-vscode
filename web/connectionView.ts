import type { HostEvent, ViewEventPayload } from '../shared/protocol'
import { t } from '../shared/i18n'

type ConnectState = Extract<HostEvent, { type: 'status' }>['state']

const connectRoot = document.getElementById('t3-connect')!
const titleEl = document.getElementById('t3c-title')!
const descEl = document.getElementById('t3c-desc')!
const alertEl = document.getElementById('t3c-alert')!
const actionsEl = document.getElementById('t3c-actions')!
const retryBtn = document.getElementById('t3c-retry')!
const settingsBtn = document.getElementById('t3c-settings')!
const footnoteEl = document.getElementById('t3c-footnote')!

export function renderState(state: ConnectState) {
  const mode = state?.mode || 'searching'
  connectRoot.hidden = false
  if (state?.error) {
    alertEl.textContent = state.error
    alertEl.hidden = false
  }
  else {
    alertEl.textContent = ''
    alertEl.hidden = true
  }

  actionsEl.hidden = mode === 'searching'

  if (mode === 'searching') {
    titleEl.textContent = t.connecting
    descEl.textContent = state?.customUrl
      ? t.connectingTo(state.customUrl)
      : t.looking
    footnoteEl.innerHTML = t.hint
    return
  }

  if (mode === 'offline') {
    titleEl.textContent = t.cannotConnect
    descEl.textContent = state?.customUrl
      ? t.checkUrl(state.customUrl)
      : t.retrying
    footnoteEl.innerHTML = t.offlineHint
    return
  }

  titleEl.textContent = t.bootFailed
  descEl.textContent = t.bootError
  footnoteEl.innerHTML = t.bootHint
}

export function registerConnectionActions(emit: (event: ViewEventPayload) => void) {
  retryBtn.addEventListener('click', () => emit({ type: 'retry' }))
  settingsBtn.addEventListener('click', () => emit({ type: 'openSettings' }))
}

export function hideConnection() {
  connectRoot.hidden = true
}
