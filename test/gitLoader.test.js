import { expect, it, vi } from 'vitest'
import { createGitDiffFileContentsLoader } from '../t3-web/.cache/src/lib/diffFileContents'
import { getRenderablePatch } from '../t3-web/.cache/src/lib/diffRendering'
import { createNativeDiff } from '../t3-web/nativeDiff'

vi.mock('t3-sdk/client-runtime/state/runtime', () => ({ squashAtomCommandFailure: error => error }))
vi.mock('../t3-web/.cache/src/themePalette', () => ({}))

it('hydrates a partial Git hunk with the pinned upstream loader before opening a native diff', async () => {
  const patch = [
    'diff --git a/sample.ts b/sample.ts',
    '--- a/sample.ts',
    '+++ b/sample.ts',
    '@@ -2,3 +2,3 @@',
    ' unchanged',
    '-old',
    '+new',
    ' tail',
    '',
  ].join('\n')
  const files = getRenderablePatch(patch, 'diff-panel:light', { compactPartialHunkOffsets: true })
  expect(files.kind).toBe('files')
  const oldContents = 'start\nunchanged\nold\ntail\nend\n'
  const newContents = 'start\nunchanged\nnew\ntail\nend\n'
  const load = createGitDiffFileContentsLoader(
    async () => ({ _tag: 'Success', value: { oldContents, newContents } }),
    { environmentId: 'local', cwd: '/app', sourceKind: 'working-tree', baseRef: null, headRef: null, cacheKey: 'hash' },
  )
  const client = { request: vi.fn(async () => true) }
  const open = createNativeDiff(client, 'local', true, () => 'workspace')
  expect(await open('local', '/app', () => load(files.files[0]))).toBe(true)
  expect(client.request).toHaveBeenCalledWith('openDiff', { root: '/app', oldPath: 'sample.ts', path: 'sample.ts', before: oldContents, after: newContents })
})
