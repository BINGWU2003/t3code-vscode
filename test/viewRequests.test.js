import { expect, it, vi } from 'vitest'
import { normalizeFileMode, parseViewRequest } from '../shared/protocol'
import { createHostClient } from '../shared/rpc'
import { createViewRequests } from '../t3-web/viewRequests.js'

const project = { version: 1, type: 'open-workspace', platform: 'linux', workspaceRoot: '/root' }
const files = { kind: 'file', files: [{ fsPath: '/root/a', relativePath: 'a' }] }

function pair() {
  let view
  const host = createHostClient('view', message => view.receive(message))
  view = createViewRequests('view', message => host.receive(message), vi.fn())
  return { host, view }
}

it('acknowledges only references accepted by a mounted composer', async () => {
  const { host, view } = pair()
  await expect(host.request('insert', files)).resolves.toBe(false)
  const remove = view.registerComposerInsert(() => true)
  view.registerComposerInsert(() => false)
  await expect(host.request('insert', files)).resolves.toBe(true)
  remove()
  await expect(host.request('insert', files)).resolves.toBe(false)
})

it('waits for upstream activation and correlates concurrent project replies', async () => {
  const { host, view } = pair()
  await expect(host.request('addProject', project)).rejects.toThrow(/列表/)
  const activate = vi.fn()
  view.appActivation.onRequest(activate)
  await view.appActivation.setReady(true)
  const first = host.request('addProject', project)
  const second = host.request('addProject', project)
  const [a, b] = activate.mock.calls.map(([request]) => request.requestId)
  await view.appActivation.complete({ requestId: b, ok: true })
  await expect(second).resolves.toBe(true)
  await view.appActivation.complete({ requestId: a, ok: false, message: 'failed' })
  await expect(first).rejects.toThrow('failed')
})

it('rejects wrong channels, malformed inserts and unsolicited responses', async () => {
  const request = { channel: 'view', kind: 'request', method: 'insert', id: 'test' }
  expect(parseViewRequest({ ...request, args: files }, 'old')).toBeNull()
  expect(parseViewRequest({ ...request, args: { kind: 'file', files: [{}] } }, 'view')).toBeNull()
  const send = vi.fn()
  const host = createHostClient('view', send)
  const result = host.request('insert', files)
  const reply = { ...send.mock.calls[0][0], kind: 'response', value: 'true' }
  expect(host.receive({ ...reply, method: 'addProject' })).toBe(false)
  expect(host.receive({ ...reply, channel: 'old' })).toBe(false)
  expect(host.receive(reply)).toBe(true)
  await expect(result).rejects.toThrow(/无效/)
  expect(host.receive(reply)).toBe(false)
})

it('rejects unavailable and expired pages without leaking timers', async () => {
  vi.useFakeTimers()
  try {
    const host = createHostClient('view', () => false)
    await expect(host.request('insert', files)).rejects.toThrow(/不可用/)
    const live = createHostClient('view', vi.fn())
    const call = live.request('insert', files)
    live.dispose()
    await expect(call).rejects.toThrow(/关闭/)
    await expect(live.request('insert', files)).rejects.toThrow(/关闭/)
    expect(vi.getTimerCount()).toBe(0)
  }
  finally {
    vi.useRealTimers()
  }
})

it('defaults to workspace and respects saved file preferences', () => {
  expect(normalizeFileMode(undefined)).toBe('workspace')
  expect(normalizeFileMode('preview')).toBe('preview')
  expect(normalizeFileMode('auto')).toBe('workspace')
  expect(normalizeFileMode('vscode')).toBe('vscode')
})
