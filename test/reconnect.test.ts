import process from 'node:process'
import { afterEach, expect, it, vi } from 'vitest'
import { setLanguage, t } from '../shared/i18n'
import { createConnection } from '../src/connection'
import { diagnostics } from '../src/diagnostics'
import { activate } from '../src/index'

const { register, registerCommand, createWebviewPanel, getConfig, runtime } = vi.hoisted(() => ({
  register: vi.fn(),
  registerCommand: vi.fn(),
  createWebviewPanel: vi.fn(),
  runtime: { port: 3773 },
  getConfig: vi.fn(() => 'https://server.example'),
}))

vi.mock('node:fs/promises', () => ({
  readFile: async () => JSON.stringify({ pid: process.pid, port: runtime.port }),
}))

vi.mock('vscode', () => ({
  env: { language: 'zh-cn' },
  StatusBarAlignment: { Right: 1 },
  ViewColumn: { Active: -1, Beside: -2 },
  window: {
    registerWebviewViewProvider: register,
    createWebviewPanel,
    createStatusBarItem: () => ({ show: vi.fn(), hide: vi.fn(), dispose: vi.fn() }),
  },
  workspace: {
    registerTextDocumentContentProvider: vi.fn(),
    onDidCloseTextDocument: vi.fn(),
    getConfiguration: () => ({ get: getConfig }),
    onDidChangeWorkspaceFolders: vi.fn(),
    onDidChangeConfiguration: vi.fn(),
  },
  commands: { registerCommand },
  Uri: { joinPath: () => ({ fsPath: '.', toString: () => 'asset' }) },
}))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('refreshes both T3 views immediately and reuses the saved session', async () => {
  vi.useFakeTimers()
  getConfig.mockReturnValue('https://server.example')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => Response.json(url.endsWith('/session')
    ? { authenticated: new Headers(init.headers).get('Authorization') === 'Bearer saved' }
    : { environmentId: 'env' }))
  const get = vi.fn(async () => 'saved')
  activate({ workspaceState: { get: () => [] }, secrets: { get }, subscriptions: [] } as any)
  const commands = Object.fromEntries(registerCommand.mock.calls)
  expect(commands).not.toHaveProperty(['t3code.pair'])
  const makeView = () => ({ html: '', onDidReceiveMessage: vi.fn(), postMessage: vi.fn(), asWebviewUri: String })
  const sidebar = makeView()
  const editor = makeView()
  register.mock.calls[0][1].resolveWebviewView({ webview: sidebar, onDidDispose: vi.fn() })
  createWebviewPanel.mockReturnValueOnce({ webview: editor, onDidDispose: vi.fn(), onDidChangeViewState: vi.fn() })
  commands['t3code.editor']()
  await vi.advanceTimersByTimeAsync(0)
  const views = [sidebar, editor]
  const before = views.map(view => view.html)
  get.mockClear()
  await commands['t3code.refresh']()
  expect(get).toHaveBeenCalledWith('t3code:https://server.example:env')
  for (const [index, view] of views.entries()) {
    expect(view.html).not.toBe(before[index])
    const channel = view.html.match(/t3-channel" content="([^"]+)/)?.[1]
    await view.onDidReceiveMessage.mock.calls[0][0]({ kind: 'event', type: 'ready', channel })
    expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'start', token: 'saved' }))
  }
})

it.each([
  { custom: 'https://server.example', port: 3773, status: 200 },
  { custom: '', port: 3773, status: 200 },
  { custom: '', port: 3774, status: 200 },
  { custom: '', port: 3773, status: 401 },
])('recovers once with custom=$custom, port=$port, session=$status', async ({ custom, port, status }) => {
  runtime.port = 3773
  getConfig.mockReturnValue(custom)
  let expired = false
  vi.useFakeTimers()
  let online = true
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!online)
      throw new TypeError('offline')
    if (expired && url.endsWith('/session') && init.headers)
      return new Response(null, { status: 401 })
    return Response.json(url.endsWith('/session')
      ? { authenticated: new Headers(init.headers).get('Authorization') === 'Bearer saved' }
      : { environmentId: 'env' })
  })
  const get = vi.fn(async () => 'saved')
  activate({ workspaceState: { get: () => [] }, secrets: { get }, subscriptions: [] } as any)
  const receive = vi.fn()
  const view = { html: '', onDidReceiveMessage: receive, postMessage: vi.fn(), asWebviewUri: String }
  register.mock.calls[0][1].resolveWebviewView({ webview: view, onDidDispose: vi.fn() })
  const ready = () => receive.mock.calls[0][0]({ kind: 'event', type: 'ready', channel: view.html.match(/t3-channel" content="([^"]+)/)?.[1] })
  await vi.advanceTimersByTimeAsync(0)
  await ready()
  expect(get).toHaveBeenCalledWith(`t3code:${custom || 'desktop'}:env`)
  expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'start', token: 'saved' }))
  const initial = view.html
  online = false
  await vi.advanceTimersByTimeAsync(6000)
  expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'status', state: expect.objectContaining({ mode: 'offline' }) }))
  online = true
  runtime.port = port
  expired = status === 401
  await vi.advanceTimersByTimeAsync(6000)
  if (port !== 3773 || expired) {
    expect(view.html).not.toBe(initial)
    await ready()
    expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'start', token: expired ? null : 'saved', origin: custom || `http://127.0.0.1:${port}` }))
  }
  else {
    expect(view.html).toBe(initial)
    expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'status', state: null }))
  }
  const recovered = view.html
  await vi.advanceTimersByTimeAsync(6000)
  expect(view.html).toBe(recovered)
  if (!expired) {
    expired = true
    await vi.advanceTimersByTimeAsync(6000)
    expect(view.html).not.toBe(recovered)
    await ready()
    expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'start', token: null }))
  }
})

it('distinguishes expired authorization from credential store errors without exposing credentials', async () => {
  getConfig.mockReturnValue('https://server.example')
  const get = vi.fn().mockResolvedValueOnce('saved-token').mockRejectedValueOnce(new Error('private-error'))
  const connection = createConnection({ secrets: { get } } as any, () => true, vi.fn(), vi.fn())
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('/session') ? { authenticated: false } : { environmentId: 'one' }))
  await connection.refresh()
  expect(connection.diagnostic).toContain('已失效')
  expect(connection.diagnostic).not.toContain('saved-token')
  await connection.refresh()
  expect(connection.diagnostic).toContain('凭据存储')
  expect(connection.diagnostic).not.toContain('private-error')
})

it('does not echo an invalid server address into Webview diagnostics', async () => {
  getConfig.mockReturnValue('https://server.example/?secret=private-value')
  const connection = createConnection({} as any, () => true, vi.fn(), vi.fn())
  await connection.refresh()
  expect(connection.diagnostic).toContain('地址格式')
  expect(JSON.stringify(connection.state)).not.toContain('private-value')
})

it('shares a live probe but immediately switches servers even when the old fetch ignores abort', async () => {
  getConfig.mockReturnValue('https://a.example')
  const waiting = Promise.withResolvers<Response>()
  const started = Promise.withResolvers<AbortSignal>()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.startsWith('https://a.')) {
      started.resolve(init.signal!)
      return waiting.promise
    }
    return Response.json(url.endsWith('/session') ? { authenticated: false } : { environmentId: 'b' })
  })
  const sync = vi.fn()
  const c = createConnection({ secrets: { get: vi.fn() } } as any, () => true, sync, vi.fn())
  const first = c.refresh()
  expect(c.refresh()).toBe(first)
  const signal = await started.promise
  getConfig.mockReturnValue('https://b.example')
  await c.reset()
  expect(signal.aborted).toBe(true)
  expect(c.endpoint?.environmentId).toBe('b')
  waiting.resolve(Response.json({ environmentId: 'a' }))
  await first
  expect(sync).toHaveBeenCalledOnce()
  expect(c.endpoint?.environmentId).toBe('b')
  c.dispose()
})

it('does not restore a stale endpoint when pairing finishes after reset', async () => {
  getConfig.mockReturnValue('https://a.example')
  const started = Promise.withResolvers<void>()
  const stored = Promise.withResolvers<void>()
  const store = vi.fn(() => {
    started.resolve()
    return stored.promise
  })
  vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith('/token')
    ? { access_token: 'fixture' }
    : { environmentId: new URL(url).hostname, authenticated: false }))
  const c = createConnection({ secrets: { get: vi.fn(), store } } as any, () => true, vi.fn(), vi.fn())
  await c.refresh()
  const rejected = expect(c.exchangeAndStore('fixture')).rejects.toThrow()
  await started.promise
  getConfig.mockReturnValue('https://b.example')
  const next = c.reset()
  stored.resolve()
  await Promise.all([next, rejected])
  expect(c.endpoint?.environmentId).toBe('b.example')
  expect(c.endpoint?.token).toBeUndefined()
  c.dispose()
})

it('reduces online probes, backs off offline and stops when disposed', async () => {
  vi.useFakeTimers()
  getConfig.mockReturnValue('https://a.example')
  const fetch = vi.fn(async () => Response.json({ environmentId: 'one', authenticated: true }))
  vi.stubGlobal('fetch', fetch)
  const c = createConnection({ secrets: { get: vi.fn() } } as any, () => true, vi.fn(), vi.fn())
  await c.refresh()
  c.linkChanged(true)
  await vi.advanceTimersByTimeAsync(59999)
  expect(fetch).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1)
  expect(fetch).toHaveBeenCalledTimes(4)
  fetch.mockRejectedValue(new Error('offline'))
  c.linkChanged(false)
  await vi.advanceTimersByTimeAsync(0)
  fetch.mockClear()
  for (const delay of [2, 4, 8, 16, 30, 30]) {
    await vi.advanceTimersByTimeAsync(delay * 1000 - 1)
    expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledOnce()
    fetch.mockClear()
  }
  c.dispose()
  await vi.advanceTimersByTimeAsync(90000)
  expect(fetch).not.toHaveBeenCalled()
})

it('localizes host messages and copies only allowlisted diagnostic fields', async () => {
  getConfig.mockReturnValue('https://private.example')
  const c = createConnection({ secrets: { get: () => 'private-credential' } } as any, () => true, vi.fn(), vi.fn())
  vi.stubGlobal('fetch', async () => Response.json({ authenticated: true, environmentId: 'private-id' }))
  try {
    setLanguage('en-US')
    await c.refresh()
    expect(c.diagnostic).toContain('Paired')
    const report = diagnostics(c, '1.0.0', 'v0.1.18', 2)
    expect(report).toContain('Service: remote')
    expect(report).toContain('Session: paired')
    expect(report).not.toMatch(/private|https/)
    setLanguage('zh-CN')
    expect(t.paired).toBe('已配对')
  }
  finally {
    c.dispose()
    setLanguage('zh-cn')
  }
})
