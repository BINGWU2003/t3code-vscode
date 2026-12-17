import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../t3-web/src/bootstrap.ts', () => ({}))

afterEach(() => vi.unstubAllGlobals())

it('cancels native PR clicks and sends a single external request on the current channel', async () => {
  const postMessage = vi.fn()
  const channel = 'test-view'
  const view = new EventTarget()
  vi.stubGlobal('window', view)
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage }))
  vi.stubGlobal('document', {
    querySelector: () => ({ content: channel }),
    getElementById: () => new EventTarget(),
  })
  await import('../t3-web/bridge.js')
  view.dispatchEvent(new MessageEvent('message', {
    data: { channel, type: 'start', origin: 'https://server.example', folders: [], local: false },
  }))
  postMessage.mockClear()
  const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() }
  const url = 'https://github.com/org/repo/pull/12#issuecomment-1'
  view.t3Host.openExternal(url, event)
  expect(event.preventDefault).toHaveBeenCalledOnce()
  expect(event.stopPropagation).toHaveBeenCalledOnce()
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'openExternal', channel, url })

  view.t3Host.openExternal('//example.com/help')
  expect(postMessage).toHaveBeenLastCalledWith({ type: 'openExternal', channel, url: 'https://example.com/help' })
})
