import { expect, it, vi } from 'vitest'
import { parseMessage, validDiff } from '../shared/protocol'
import { createNativeDiff } from '../t3-web/nativeDiff.js'

const oldFile = { name: 'before.ts', contents: 'const a = 1\n' }
const newFile = { name: 'after.ts', contents: 'const a = 2\n' }

it('passes both full snapshots through the validated local channel', async () => {
  const client = { request: vi.fn(async () => true) }
  const open = createNativeDiff(client, 'one', true, () => 'workspace')
  expect(await open('one', '/repo', async () => ({ oldFile, newFile }))).toBe(true)
  const [method, args] = client.request.mock.calls[0]
  expect(method).toBe('openDiff')
  expect(args).toEqual({ root: '/repo', oldPath: 'before.ts', path: 'after.ts', before: oldFile.contents, after: newFile.contents })
  const message = { kind: 'request', method, args, channel: 'a', id: 'call' }
  expect(parseMessage(message, 'a')).toEqual(message)
  expect(parseMessage({ ...message, args: { ...args, before: null } }, 'a')).toBeNull()
  expect(validDiff({ ...args, before: '' })).toBe(true)
  expect(validDiff({ ...args, after: '' })).toBe(true)
})

it('never requests remote or preview-only contents', async () => {
  const load = vi.fn()
  const client = { request: vi.fn() }
  for (const [local, mode, target] of [[false, 'workspace', 'one'], [true, 'preview', 'one'], [true, 'vscode', 'other']]) {
    const open = createNativeDiff(client, 'one', local, () => mode)
    expect(await open(target, '/repo', load)).toBe(false)
  }
  expect(load).not.toHaveBeenCalled()
  expect(client.request).not.toHaveBeenCalled()
})

it('falls back for binary, stale, oversized or missing sides without manufacturing contents', async () => {
  const client = { request: vi.fn() }
  const open = createNativeDiff(client, 'one', true, () => 'workspace')
  for (const contents of [undefined, '\0abc', 'a'.repeat(2_000_001)]) {
    expect(await open('one', '/repo', async () => ({ oldFile, newFile: { ...newFile, contents } }))).toBe(false)
  }
  expect(await open('one', '/repo', async () => Promise.reject(new Error('stale')))).toBe(false)
  expect(client.request).not.toHaveBeenCalled()
  client.request.mockRejectedValueOnce(new Error('disposed'))
  expect(await open('one', '/repo', async () => ({ oldFile, newFile }))).toBe(false)
})
