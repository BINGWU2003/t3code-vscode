import { expect, it, vi } from 'vitest'
import { normalizeFileMode, parseViewRequest } from '../shared/protocol'
import { createHostClient } from '../shared/rpc'
import { createViewRequests } from '../web/viewRequests'

const project = { version: 1, type: 'open-workspace', platform: 'linux', workspaceRoot: '/root' }
const files = { targetId: 'old', kind: 'file', files: [{ fsPath: '/root/a', relativePath: 'a' }] }

function pair() {
  let view
  const host = createHostClient('view', message => view.receive(message))
  const emit = vi.fn()
  view = createViewRequests('view', message => host.receive(message), emit)
  return { host, view, emit }
}

it('never delivers an old insert to another draft in the same view', async () => {
  const { host, view, emit } = pair()
  const inspect = () => ({ available: true, focused: false, hasDraft: false })
  const remove = view.registerComposerInsert(() => true, inspect)
  const args = { ...files, targetId: emit.mock.lastCall[0].targetId }
  await expect(host.request('insert', args)).resolves.toBe(true)
  remove()
  const next = vi.fn(() => true)
  view.registerComposerInsert(next, inspect)
  await expect(host.request('insert', args)).resolves.toBe(false)
  expect(next).not.toHaveBeenCalled()
  expect(parseViewRequest({ kind: 'request', channel: 'view', method: 'insert', id: '1', args: { ...args, targetId: undefined } }, 'view')).toBeNull()
})

it('protects drafts and cancels automatic work after navigation', async () => {
  const { host, view } = pair()
  const activate = vi.fn()
  view.appActivation.onRequest(activate)
  await view.appActivation.setReady(true)
  view.runtime.navigated()
  await expect(host.request('addProject', { ...project, navigation: 0 })).resolves.toBe(false)
  view.registerComposerInsert(vi.fn(), () => ({ available: true, focused: true, hasDraft: true }))
  await expect(host.request('addProject', { ...project, navigation: view.runtime.navigation })).resolves.toBe(false)
  expect(activate).not.toHaveBeenCalled()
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

it('rechecks navigation after the upstream project creation resolves', async () => {
  const { host, view } = pair()
  const activate = vi.fn()
  view.appActivation.onRequest(activate)
  await view.appActivation.setReady(true)
  const pending = host.request('addProject', { ...project, navigation: view.runtime.navigation })
  const request = activate.mock.calls[0][0]
  expect(view.runtime.canOpenThread(request)).toBe(true)
  view.runtime.navigated()
  expect(view.runtime.canOpenThread(request)).toBe(false)
  expect(view.runtime.canOpenThread(project)).toBe(true)
  await view.appActivation.complete({ requestId: request.requestId, ok: false, message: 'changed' })
  await expect(pending).rejects.toThrow('changed')
})
