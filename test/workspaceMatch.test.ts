import { describe, expect, it } from 'vitest'
import {
  matchPathScore,
  matchWorkspaceProjectGroups,
  pickWorkspaceProject,
} from '../web/workspaceMatch'

describe('workspaceMatch', () => {
  it('matches exact and subdirectory paths without false prefix collisions', () => {
    expect(matchPathScore('D:\\code\\starter-vscode\\', ['d:/code/starter-vscode'])).toBeGreaterThan(1_000_000)
    expect(matchPathScore('D:\\code\\mono', ['D:\\code\\mono\\apps\\web'])).toBeGreaterThan(0)
    expect(matchPathScore('D:\\code\\starter-vscode', ['D:\\code\\starter-vscode-2'])).toBe(0)
  })

  it('prefers deepest matching parent and connected environments', () => {
    const projects = [
      { id: 'mono', environmentId: 'env-1', workspaceRoot: 'D:\\code\\mono' },
      { id: 'web-offline', environmentId: 'env-off', workspaceRoot: 'D:\\code\\mono\\apps\\web' },
      { id: 'web-online', environmentId: 'env-1', workspaceRoot: 'D:\\code\\mono\\apps\\web' },
    ]
    expect(pickWorkspaceProject(projects, ['D:\\code\\mono\\apps\\web\\src'], ['env-1'])?.id).toBe('web-online')
    expect(pickWorkspaceProject(projects, ['D:\\code\\unrelated'], ['env-1'])).toBeNull()
  })

  it('matches multi-root workspaces and ignores archived groups', () => {
    const groups = [
      {
        projectKey: 'k-mono',
        archived: false,
        workspaceRoot: 'D:\\code\\mono',
        memberProjects: [{ workspaceRoot: 'D:\\code\\mono' }],
      },
      {
        projectKey: 'k-web',
        archived: false,
        workspaceRoot: 'D:\\code\\mono\\apps\\web',
        memberProjects: [{ workspaceRoot: 'D:\\code\\mono\\apps\\web' }],
      },
      {
        projectKey: 'k-sdk',
        archived: false,
        workspaceRoot: 'D:\\code\\t3-sdk',
        memberProjects: [{ workspaceRoot: 'D:\\code\\t3-sdk' }],
      },
      {
        projectKey: 'k-archived',
        archived: true,
        workspaceRoot: 'D:\\code\\old',
        memberProjects: [{ workspaceRoot: 'D:\\code\\old' }],
      },
    ]
    expect(matchWorkspaceProjectGroups(groups, ['D:\\code\\mono\\apps\\web\\src', 'D:\\code\\t3-sdk'])).toEqual([
      'k-web',
      'k-sdk',
    ])
    expect(matchWorkspaceProjectGroups(groups, ['D:\\code\\old'])).toEqual([])
    expect(matchWorkspaceProjectGroups(groups, ['D:\\code\\unknown'])).toEqual([])
  })
})

it('selects the deepest worktree even outside the project, without mixing checkouts', async () => {
  const { workspaceChoices } = await import('../web/workspaceMatch')
  const project = { environmentId: 'local', id: 'main', workspaceRoot: 'D:/repo' }
  const thread = { environmentId: 'local', projectId: 'main', worktreePath: 'D:/work/feature' }
  const main = { ...thread, worktreePath: null }
  const choices = (path: string) => workspaceChoices([project], [thread, main, { ...thread, archivedAt: 'then' }, { ...thread, lineage: { parentThreadId: 'child' } }], [path])
  expect(choices('d:\\work\\feature\\src')).toMatchObject([{ project, threads: [thread] }])
  expect(choices('D:/repo')).toMatchObject([{ project, threads: [main] }])
  expect(choices('D:/work/feature2')).toEqual([])
  expect(workspaceChoices([project, { ...project, id: 'other' }], [], ['D:/repo'])).toHaveLength(2)
})

it('keeps matching worktree projects visible for each folder and excludes other hosts', () => {
  const groups = ['remote', 'local'].map(environmentId => ({
    projectKey: environmentId,
    memberProjects: [{ id: 'main', environmentId, workspaceRoot: 'D:/app' }],
  }))
  const threads = [{ environmentId: 'local', projectId: 'main', worktreePath: 'D:/work/feature' }]
  expect(matchWorkspaceProjectGroups(groups, ['D:/work/feature/src'], threads, 'local')).toEqual(['local'])
  expect(matchWorkspaceProjectGroups(groups, ['D:/app'], threads, 'local')).toEqual(['local'])
})

it('preserves POSIX case and roots while normalizing drive and UNC paths', () => {
  expect(matchPathScore('/src/Foo', ['/src/foo'])).toBe(0)
  expect(matchPathScore('/', ['/'])).toBeGreaterThan(0)
  expect(matchPathScore('/', ['/src'])).toBeGreaterThan(0)
  expect(matchPathScore('D:/', ['d:/code'])).toBeGreaterThan(0)
  expect(matchPathScore('//Host/Repo', ['//host/repo/sub'])).toBeGreaterThan(0)
  expect(matchPathScore('/repo', ['/repo/../elsewhere'])).toBe(0)
})
