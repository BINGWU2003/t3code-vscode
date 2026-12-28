import { expect, it, vi } from 'vitest'
import { parseMessage, validHostEvent } from '../shared/protocol'
import { createClient } from '../shared/rpc'

it('correlates requests on the active view and rejects expired or disposed requests', async () => {
  vi.useFakeTimers()
  try {
    const send = vi.fn()
    const client = createClient('one', send)
    const pair = client.request('pair', 'once')
    const { id } = send.mock.calls[0][0]
    expect(parseMessage(send.mock.calls[0][0], 'one')).toMatchObject({ kind: 'request', method: 'pair', args: 'once' })
    expect(parseMessage({ kind: 'request', channel: 'one', id, method: 'openFile', args: {} }, 'one')).toBeNull()
    const response = { kind: 'response', channel: 'one', method: 'pair', id, value: 'token' }
    client.receive({ ...response, channel: 'two' })
    client.receive(response)
    await expect(pair).resolves.toBe('token')
    const timeout = expect(client.request('openQuote', { id: 'vscode-1', snippet: 'example' })).rejects.toThrow(/超时/)
    await vi.runAllTimersAsync()
    await timeout
    const pending = client.request('pair', 'next')
    client.dispose()
    await expect(pending).rejects.toThrow(/关闭/)
  }
  finally {
    vi.useRealTimers()
  }
})

it('validates settings before replacing the active page configuration', () => {
  const settings = { folders: ['/src'], fileOpenMode: 'workspace', autoOpenWorkspace: 'prompt' }
  const msg = { channel: 'v', kind: 'event', type: 'settings', settings }
  expect(validHostEvent(msg, 'v')).toBe(true)
  expect(validHostEvent(msg, 'old')).toBe(false)
  expect(validHostEvent({ ...msg, settings: { ...settings, folders: [1] } }, 'v')).toBe(false)
  expect(validHostEvent({ ...msg, type: 'start' }, 'v')).toBe(false)
})

it('ignores unbound legacy composer events and validates recovery signals', () => {
  const event = { kind: 'event', channel: 'one', type: 'composerReady' }
  expect(parseMessage({ ...event, ready: true }, 'one')).toBeNull()
  expect(parseMessage({ ...event, targetId: 'draft' }, 'old')).toBeNull()
  expect(parseMessage({ ...event, targetId: 'draft' }, 'one')).toMatchObject({ targetId: 'draft' })
  expect(parseMessage({ ...event, type: 'link', connected: 'yes' }, 'one')).toBeNull()
  expect(validHostEvent({ ...event, type: 'status', state: null }, 'one')).toBe(true)
})

it('keeps a workspace pick alive while a file RPC times out', async () => {
  vi.useFakeTimers()
  try {
    const client = createClient('one', vi.fn())
    const pick = client.request('chooseWorkspace', { folder: '/repo', candidates: [] })
    const file = expect(client.request('openFile', { path: '/x' })).rejects.toThrow(/超时/)
    await vi.advanceTimersByTimeAsync(10000)
    await file
    expect(vi.getTimerCount()).toBe(1)
    client.dispose()
    await expect(pick).rejects.toThrow(/关闭/)
  }
  finally {
    vi.useRealTimers()
  }
})
