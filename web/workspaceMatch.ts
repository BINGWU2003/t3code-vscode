import { isPathEqualOrInside, normalizePathKey as normalizePath } from '../shared/paths'

export interface WorkspaceProjectLike {
  readonly id: string
  readonly archivedAt?: string | null | undefined
  readonly environmentId: string
  readonly workspaceRoot?: string
}

export interface WorkspaceProjectGroupLike {
  readonly projectKey: string
  readonly archived?: boolean
  readonly workspaceRoot?: string
  readonly memberProjects?: ReadonlyArray<Partial<WorkspaceProjectLike>>
}

export interface WorkspaceThread {
  readonly environmentId: string
  readonly projectId: string
  readonly worktreePath?: string | null | undefined
  readonly archivedAt?: string | null | undefined
  readonly lineage?: { readonly parentThreadId?: string | null | undefined } | null | undefined
}

export function matchPathScore(projectPath: string | undefined | null, folders: readonly string[]) {
  const project = normalizePath(projectPath)
  if (!project)
    return 0
  let best = 0
  for (const raw of folders || []) {
    const folder = normalizePath(raw)
    if (!folder)
      continue
    if (folder === project)
      best = Math.max(best, 1_000_000 + project.length)
    else if (isPathEqualOrInside(folder, project))
      best = Math.max(best, project.length)
  }
  return best
}

export function pickWorkspaceProject<T extends WorkspaceProjectLike>(
  projects: readonly T[],
  folders: readonly string[],
  connectedEnvironmentIds: readonly string[] = [],
) {
  const pickBest = (candidates: readonly T[]) => {
    let best: T | null = null
    let bestScore = 0
    for (const project of candidates) {
      const score = matchPathScore(project?.workspaceRoot, folders)
      if (score > bestScore) {
        best = project
        bestScore = score
      }
    }
    return best
  }
  const connectedSet = new Set(connectedEnvironmentIds)
  const connectedProjects = (projects || []).filter(p => connectedSet.has(p.environmentId))
  return pickBest(connectedProjects) ?? pickBest(projects || [])
}

export function matchWorkspaceProjectGroups(
  groups: readonly WorkspaceProjectGroupLike[],
  folders: readonly string[],
  threads: readonly WorkspaceThread[] = [],
  localId?: string,
) {
  const worktrees = new Map<string, Set<string>>()
  for (const thread of threads) {
    if (!localId || thread.environmentId !== localId || !thread.worktreePath
      || thread.archivedAt != null || thread.lineage?.parentThreadId != null) {
      continue
    }
    const paths = worktrees.get(thread.projectId) ?? new Set<string>()
    paths.add(thread.worktreePath)
    worktrees.set(thread.projectId, paths)
  }
  const keys: string[] = []
  const seen = new Set<string>()
  const activeGroups = (groups || []).filter(group => !group?.archived)
  for (const rawFolder of folders || []) {
    const single = [rawFolder]
    let bestKey = null
    let bestScore = 0
    for (const group of activeGroups) {
      const roots = group.memberProjects?.length
        ? group.memberProjects.flatMap(member => localId && member.environmentId !== localId
            ? []
            : [member.workspaceRoot, ...(worktrees.get(member.id ?? '') ?? [])])
        : [group.workspaceRoot]
      let groupScore = 0
      for (const root of roots)
        groupScore = Math.max(groupScore, matchPathScore(root, single))
      if (groupScore > bestScore) {
        bestScore = groupScore
        bestKey = group.projectKey
      }
    }
    if (bestKey && !seen.has(bestKey)) {
      seen.add(bestKey)
      keys.push(bestKey)
    }
  }
  return keys
}

// One entry per checkout. Never resume another checkout just because it is newer.
export function workspaceChoices<P extends WorkspaceProjectLike, T extends WorkspaceThread>(
  projects: readonly P[],
  threads: readonly T[],
  folders: readonly string[],
) {
  const choices: { project: P, root: string, threads: T[], score: number }[] = []
  const byProject = new Map<string, T[]>()
  for (const thread of threads) {
    if (thread.archivedAt != null || thread.lineage?.parentThreadId != null)
      continue
    const members = byProject.get(thread.projectId) ?? []
    members.push(thread)
    byProject.set(thread.projectId, members)
  }
  for (const project of projects) {
    if (project.archivedAt != null)
      continue
    const roots = new Map<string, T[]>([[normalizePath(project.workspaceRoot), []]])
    for (const thread of byProject.get(project.id) ?? []) {
      if (thread.environmentId !== project.environmentId)
        continue
      const root = normalizePath(thread.worktreePath || project.workspaceRoot)
      const members = roots.get(root) ?? []
      members.push(thread)
      roots.set(root, members)
    }
    for (const [root, members] of roots) {
      const score = matchPathScore(root, folders)
      if (score)
        choices.push({ project, root, threads: members, score })
    }
  }
  const best = choices.reduce((score, c) => Math.max(score, c.score), 0)
  return choices.filter(c => c.score === best)
}
