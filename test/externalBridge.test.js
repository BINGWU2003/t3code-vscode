import { afterEach, expect, it, vi } from 'vitest'

vi.mock('~/bootstrap', () => ({}))

afterEach(() => vi.unstubAllGlobals())

async function createPage(channel) {
  vi.resetModules()
  const postMessage = vi.fn()
  const view = new EventTarget()
  vi.stubGlobal('window', view)
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage }))
  vi.stubGlobal('document', {
    addEventListener: vi.fn(),
    querySelector: () => ({ content: channel }),
    getElementById: () => new EventTarget(),
  })
  await import('../web/bridge')
  const send = data => view.dispatchEvent(new MessageEvent('message', { data: { channel, kind: 'event', ...data } }))
  return { view, postMessage, send }
}

it('sends a single request on the current channel for a link routed externally', async () => {
  const channel = 'test-view'
  const { view, postMessage, send } = await createPage(channel)
  send({ type: 'start', origin: 'https://server.example', settings: { folders: [], autoOpenWorkspace: 'prompt', fileOpenMode: 'preview' }, local: false, environmentId: 'remote', token: null })
  postMessage.mockClear()
  const url = 'https://github.com/org/repo/pull/12#issuecomment-1'
  view.t3Host.openExternal(url)
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ kind: 'event', type: 'openExternal', channel, url })

  view.t3Host.openExternal('//example.com/help')
  expect(postMessage).toHaveBeenLastCalledWith({ kind: 'event', type: 'openExternal', channel, url: 'https://example.com/help' })
})

it('opens only local chat targets and falls back to preview when the host fails', async () => {
  const { view, postMessage, send } = await createPage('local')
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

it('ignores stale page events and disposes the page client on pagehide', async () => {
  const { view, postMessage, send } = await createPage('current')
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ channel: 'current', kind: 'event', type: 'ready' })
  const start = channel => send({
    channel,
    type: 'start',
    origin: 'http://localhost',
    environmentId: 'one',
    local: true,
    token: null,
    settings: { folders: [], fileOpenMode: 'workspace', autoOpenWorkspace: 'never' },
  })
  start('old')
  expect(view.t3Host).toBeUndefined()
  start('current')
  const pending = view.t3Host.chooseWorkspace('/work', [])
  view.dispatchEvent(new Event('pagehide'))
  await expect(pending).rejects.toThrow(/关闭/)
  await expect(view.t3Host.chooseWorkspace('/work', [])).rejects.toThrow(/关闭/)
  expect(postMessage).toHaveBeenCalledTimes(2)
})
