import { describe, expect, it } from 'vitest'
import {
  matchPathScore,
  matchWorkspaceProjectGroups,
  pickWorkspaceProject,
} from '../t3-web/workspaceMatch.js'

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
