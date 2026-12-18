import { afterEach, expect, it, vi } from 'vitest'
import { useVscodeComposerInsert } from '../t3-web/useVscodeComposerInsert'
import { useWorkspaceLanding } from '../t3-web/useWorkspaceLanding'

vi.mock('../t3-web/src/state/environments', () => ({ useConnectedEnvironmentIds: () => ['local'] }))
vi.mock('../t3-web/hostSdk', () => ({
  serializeComposerFileLink: path => `@${path}`,
  sortThreads: threads => threads.toSorted((a, b) => b.updatedAt - a.updatedAt),
}))
vi.mock('react', () => ({ useEffectEvent: fn => fn, useEffect: fn => fn() }))
vi.mock('../t3-web/src/reviewCommentContext', () => ({ buildFileReviewComment: input => input }))

afterEach(() => vi.unstubAllGlobals())

const project = { environmentId: 'local', id: 'app' }
const fallback = { environmentId: 'remote', id: 'app' }
const projects = [fallback, project]

it('respects upstream startup gates and keeps the default when no workspace matches', () => {
  const pickProject = vi.fn(() => null)
  vi.stubGlobal('window', { t3Host: { pickProject } })
  expect(useWorkspaceLanding(null, projects, []).mostRecentProject).toBeNull()
  expect(pickProject).not.toHaveBeenCalled()
  expect(useWorkspaceLanding(fallback, projects, [])).toEqual({ mostRecentProject: fallback, latestWorkspaceThread: null })
  expect(pickProject).toHaveBeenCalledWith(projects, ['local'])
})

it('resumes an active root thread before settled ones in the matching workspace', () => {
  vi.stubGlobal('window', { t3Host: { pickProject: () => project } })
  const thread = { environmentId: 'local', projectId: 'app', updatedAt: 5 }
  const settled = { ...thread, settledAt: 4 }
  const active = { ...thread, updatedAt: 2 }
  const excluded = [
    { ...thread, environmentId: 'remote' },
    { ...thread, projectId: 'other' },
    { ...thread, archivedAt: 1 },
    { ...thread, lineage: { parentThreadId: 'parent' } },
  ]
  expect(useWorkspaceLanding(fallback, projects, [...excluded, settled, active])).toEqual({
    mostRecentProject: project,
    latestWorkspaceThread: active,
  })
  expect(useWorkspaceLanding(fallback, projects, [settled]).latestWorkspaceThread).toBe(settled)
  expect(useWorkspaceLanding(fallback, projects, excluded).latestWorkspaceThread).toBeNull()
})

it('rejects inactive composers and inserts relative links and navigable quotes', () => {
  const registerComposerInsert = vi.fn()
  vi.stubGlobal('window', { t3Host: { registerComposerInsert } })
  const actions = {
    composerMountedRef: { current: false },
    composerFormRef: { current: { closest: () => true } },
    gitCwd: 'D:/repo/',
    isComposerCollapsedMobile: true,
    expandMobileComposer: vi.fn(),
    focusComposer: vi.fn(),
    insertComposerTextAtEndStable: vi.fn(() => true),
    addComment: vi.fn(),
  }
  useVscodeComposerInsert(actions)
  const insert = registerComposerInsert.mock.calls[0][0]
  const file = { fsPath: 'd:\\Repo\\src\\file.ts', relativePath: 'file.ts' }
  const files = { kind: 'file', files: [file, { fsPath: 'D:/repo2/foo', relativePath: 'foo' }] }
  expect(insert(files)).toBe(false)
  actions.composerMountedRef.current = true
  expect(insert(files)).toBe(false)
  expect(actions.insertComposerTextAtEndStable).not.toHaveBeenCalled()
  actions.composerFormRef.current = null
  expect(insert(files)).toBe(true)
  expect(actions.insertComposerTextAtEndStable).toHaveBeenCalledWith('@src/file.ts @foo ', { ensureLeadingBoundary: true })
  expect(insert({ ...file, kind: 'quote', id: 'vscode-1', startLine: 3, endLine: 3, code: 'text' })).toBe(true)
  expect(actions.addComment).toHaveBeenCalledWith({
    id: 'vscode-1',
    filePath: 'src/file.ts',
    startLine: 3,
    endLine: 3,
    text: '',
    contents: '\n\ntext',
  })
  expect(actions.expandMobileComposer).toHaveBeenCalledOnce()
  expect(actions.focusComposer).toHaveBeenCalledOnce()
})
