import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../t3-web/src/bootstrap.ts', () => ({}))

afterEach(() => vi.unstubAllGlobals())

it('sends a single request on the current channel for a link routed externally', async () => {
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
  const url = 'https://github.com/org/repo/pull/12#issuecomment-1'
  view.t3Host.openExternal(url)
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'openExternal', channel, url })

  view.t3Host.openExternal('//example.com/help')
  expect(postMessage).toHaveBeenLastCalledWith({ type: 'openExternal', channel, url: 'https://example.com/help' })
})
