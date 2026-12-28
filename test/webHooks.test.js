import { afterEach, expect, it, vi } from 'vitest'
import { useVscodeComposerInsert } from '../web/useVscodeComposerInsert'
import { useWorkspaceLanding } from '../web/useWorkspaceLanding'

vi.mock('~/state/environments', () => ({ useConnectedEnvironmentIds: () => ['local'] }))
vi.mock('@t3tools/shared/composerTrigger', () => ({
  serializeComposerFileLink: path => `@${path}`,
}))
vi.mock('@t3tools/client-runtime/state/thread-sort', () => ({
  sortThreads: threads => threads.toSorted((a, b) => b.updatedAt - a.updatedAt),
}))
vi.mock('react', () => ({ useEffectEvent: fn => fn, useEffect: fn => fn() }))
vi.mock('~/reviewCommentContext', () => ({ buildFileReviewComment: input => input }))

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

it('restores the selected checkout and never a more recent sibling or a linked server', () => {
  const app = { ...project, workspaceRoot: 'D:/repo' }
  const worktree = { environmentId: 'local', projectId: 'app', worktreePath: 'D:/wt', updatedAt: 2 }
  const threads = [worktree, { ...worktree, updatedAt: 4, worktreePath: 'D:/other' }]
  const host = { local: true, environmentId: 'local', folders: ['D:/wt/src'] }
  vi.stubGlobal('window', { t3Host: host })
  expect(useWorkspaceLanding(fallback, [app, fallback], threads).latestWorkspaceThread).toBe(worktree)
  host.folders = ['D:/repo']
  expect(useWorkspaceLanding(fallback, [app, fallback], threads)).toEqual({ mostRecentProject: app, latestWorkspaceThread: null })
})

it('prefers the first matching workspace folder and does not guess between tied projects', () => {
  const app = { ...project, workspaceRoot: 'D:/first' }
  const other = { ...project, id: 'other', workspaceRoot: 'D:/second-long' }
  const host = { local: true, environmentId: 'local', folders: [app.workspaceRoot, other.workspaceRoot] }
  vi.stubGlobal('window', { t3Host: host })
  expect(useWorkspaceLanding(fallback, [app, other], []).mostRecentProject).toBe(app)
  expect(useWorkspaceLanding(fallback, [app, { ...other, workspaceRoot: app.workspaceRoot }], []).mostRecentProject).toBeNull()
})

it('leaves dropped file URIs to the native composer without inserting references', () => {
  const form = new EventTarget()
  Object.assign(form, { closest: () => null, ownerDocument: { defaultView: form } })
  vi.stubGlobal('window', { t3Host: { local: true, environmentId: 'local', registerComposerInsert: vi.fn() } })
  const insert = vi.fn(() => true)
  useVscodeComposerInsert({
    environmentId: 'local',
    composerMountedRef: { current: true },
    composerFormRef: { current: form },
    gitCwd: 'C:/project',
    insertComposerTextAtEndStable: insert,
  })
  const first = 'file:///c%3A/project/a.ts'
  const data = { 'text/uri-list': first, 'application/vnd.code.uri-list': `${first}\r\nfile:///c%3A/project/b.ts` }
  const drop = Object.assign(new Event('drop', { cancelable: true }), {
    dataTransfer: { types: Object.keys(data), getData: type => data[type] },
  })
  form.dispatchEvent(drop)
  expect(insert).not.toHaveBeenCalled()
  expect(drop.defaultPrevented).toBe(false)
})
