import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { buildFileUriPayload } from '../src/editorReference'
import { fileBoundary } from '../src/fileAccess'
import { locateQuote, quoteHash } from '../src/quoteLocation'

it('deduplicates Explorer selections in order', () => {
  const file = { scheme: 'file', fsPath: '/app/b' }
  const files = buildFileUriPayload([file, file, { ...file, fsPath: '/app/a' }], () => '/app')
  expect(files).toMatchObject({ files: [{ relativePath: 'b' }, { relativePath: 'a' }] })
})

it('finds a unique moved selection with CRLF and a trailing selected newline', () => {
  const source = 'intro\r\n  one\r\ntwo\r\nlast'
  const match = locateQuote(source, 'one\ntwo', quoteHash('one\ntwo\n'))
  expect(source.slice(match!.start, match!.end)).toBe('one\r\ntwo\r\n')
})

it('refuses stale, ambiguous, overlapping and substituted draft snippets', () => {
  const hash = quoteHash('aa')
  expect(locateQuote('changed', 'aa', hash)).toBeNull()
  expect(locateQuote('aaa', 'aa', hash)).toBeNull()
  expect(locateQuote('changed', 'changed', hash)).toBeNull()
})

it('checks symlinks even when showing a deleted Git path', async () => {
  const dir = await mkdtemp(join(tmpdir(), 't3-boundary-'))
  try {
    const root = join(dir, 'project')
    const other = join(dir, 'project-2')
    await mkdir(root)
    await mkdir(other)
    await symlink(other, join(root, 'link'), 'junction')
    expect(await fileBoundary(join(root, 'gone'), [root])).toBe('invalid')
    expect(await fileBoundary(join(root, 'gone'), [root], true)).toBe('workspace')
    expect(await fileBoundary(join(root, 'link', 'gone'), [root], true)).toBe('outside')
    expect(await fileBoundary(other, [root])).toBe('outside')
  }
  finally {
    await rm(dir, { recursive: true, force: true })
  }
})
