import process from 'node:process'
import { afterEach, expect, it, vi } from 'vitest'
import { createConnection } from '../src/connection'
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
  ViewColumn: { Active: -1, Beside: -2 },
  window: { registerWebviewViewProvider: register, createWebviewPanel },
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
  expect(view.html).not.toBe(initial)
  await ready()
  expect(view.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'start', token: expired ? null : 'saved', origin: custom || `http://127.0.0.1:${port}` }))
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
