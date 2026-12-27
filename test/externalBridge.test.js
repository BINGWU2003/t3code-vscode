import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../t3-web/.cache/src/bootstrap.ts', () => ({}))

afterEach(() => vi.unstubAllGlobals())

it('sends a single request on the current channel for a link routed externally', async () => {
  const postMessage = vi.fn()
  const channel = 'test-view'
  const view = new EventTarget()
  vi.stubGlobal('window', view)
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage }))
  vi.stubGlobal('document', {
    addEventListener: vi.fn(),
    querySelector: () => ({ content: channel }),
    getElementById: () => new EventTarget(),
  })
  await import('../t3-web/bridge.js')
  view.dispatchEvent(new MessageEvent('message', {
    data: { channel, kind: 'event', type: 'start', origin: 'https://server.example', settings: { folders: [], autoOpenWorkspace: 'prompt', fileOpenMode: 'preview' }, local: false, environmentId: 'remote', token: null },
  }))
  postMessage.mockClear()
  const url = 'https://github.com/org/repo/pull/12#issuecomment-1'
  view.t3Host.openExternal(url)
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ kind: 'event', type: 'openExternal', channel, url })

  view.t3Host.openExternal('//example.com/help')
  expect(postMessage).toHaveBeenLastCalledWith({ kind: 'event', type: 'openExternal', channel, url: 'https://example.com/help' })
})

it('opens only local chat targets and falls back to preview when the host fails', async () => {
  vi.resetModules()
  const view = new EventTarget()
  const channel = 'local'
  const postMessage = vi.fn()
  vi.stubGlobal('window', view)
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage }))
  vi.stubGlobal('document', { addEventListener: vi.fn(), querySelector: () => ({ content: channel }), getElementById: () => new EventTarget() })
  await import('../t3-web/bridge.js')
  const send = data => view.dispatchEvent(new MessageEvent('message', { data: { channel, kind: 'event', ...data } }))
  const settings = { folders: ['D:/repo'], fileOpenMode: 'preview', autoOpenWorkspace: 'never' }
  send({ type: 'start', local: true, token: null, origin: 'http://localhost', settings, environmentId: 'one' })
  const resolve = async () => 'D:/repo/a.ts:2:3'
  expect(await view.t3Host.openChatFile('one', resolve, 'D:/repo')).toBe(false)
  send({ type: 'settings', settings: { ...settings, fileOpenMode: 'workspace' } })
  expect(await view.t3Host.openChatFile('two', resolve, 'D:/repo')).toBe(false)
  const opened = view.t3Host.openChatFile('one', resolve, 'D:/repo')
  await Promise.resolve()
  const request = postMessage.mock.lastCall[0]
  expect(request).toMatchObject({ method: 'openFile', args: { path: 'D:/repo/a.ts:2:3', workspaceOnly: true } })
  send({ kind: 'response', method: request.method, id: request.id, error: 'missing' })
  expect(await opened).toBe(false)
})
