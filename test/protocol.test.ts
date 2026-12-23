import { expect, it, vi } from 'vitest'
import { createClient, parseMessage } from '../src/protocol'

it('correlates requests on the active view and rejects expired or disposed requests', async () => {
  vi.useFakeTimers()
  try {
    const send = vi.fn()
    const client = createClient('one', send)
    const pair = client.request('pair', 'once')
    const { id } = send.mock.calls[0][0]
    expect(parseMessage(send.mock.calls[0][0], 'one')).toMatchObject({ kind: 'request', method: 'pair', args: 'once' })
    expect(parseMessage({ kind: 'request', channel: 'one', id, method: 'openFile', args: {} }, 'one')).toBeNull()
    const response = { kind: 'response', channel: 'one', id, value: 'token' }
    client.receive({ ...response, channel: 'two' })
    client.receive(response)
    await expect(pair).resolves.toBe('token')
    const timeout = expect(client.request('openQuote', 'vscode-1')).rejects.toThrow(/超时/)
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
