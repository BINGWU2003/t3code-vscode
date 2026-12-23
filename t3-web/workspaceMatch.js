export function normalizePath(value) {
  return String(value || '')
    .replaceAll('\\', '/')
    .replace(/\/+$/, '')
    .toLowerCase()
}

export function matchPathScore(projectPath, folders) {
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
    else if (folder.startsWith(`${project}/`))
      best = Math.max(best, project.length)
  }
  return best
}

export function pickWorkspaceProject(projects, folders, connectedEnvironmentIds = []) {
  const pickBest = (candidates) => {
    let best = null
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

export function matchWorkspaceProjectGroups(groups, folders, threads = [], localId) {
  const worktrees = new Map()
  for (const thread of threads) {
    if (!localId || thread.environmentId !== localId || !thread.worktreePath ||
        thread.archivedAt != null || thread.lineage?.parentThreadId != null) continue
    if (!worktrees.has(thread.projectId)) worktrees.set(thread.projectId, new Set())
    worktrees.get(thread.projectId).add(thread.worktreePath)
  }
  const keys = []
  const seen = new Set()
  const activeGroups = (groups || []).filter(group => !group?.archived)
  for (const rawFolder of folders || []) {
    const single = [rawFolder]
    let bestKey = null
    let bestScore = 0
    for (const group of activeGroups) {
      const roots = Array.isArray(group.memberProjects) && group.memberProjects.length > 0
        ? group.memberProjects.flatMap(member => localId && member.environmentId !== localId
          ? [] : [member.workspaceRoot, ...(worktrees.get(member.id) ?? [])])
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
export function workspaceChoices(projects, threads, folders) {
  const choices = []
  const byProject = new Map()
  for (const thread of threads) {
    if (thread.archivedAt != null || thread.lineage?.parentThreadId != null) continue
    if (!byProject.has(thread.projectId)) byProject.set(thread.projectId, [])
    byProject.get(thread.projectId).push(thread)
  }
  for (const project of projects) {
    if (project.archivedAt != null) continue
    const roots = new Map([[normalizePath(project.workspaceRoot), []]])
    for (const thread of byProject.get(project.id) ?? []) {
      if (thread.environmentId !== project.environmentId) continue
      const root = normalizePath(thread.worktreePath || project.workspaceRoot)
      if (!roots.has(root)) roots.set(root, [])
      roots.get(root).push(thread)
    }
    for (const [root, members] of roots) {
      const score = matchPathScore(root, folders)
      if (score) choices.push({ project, root, threads: members, score })
    }
  }
  const best = choices.reduce((score, c) => Math.max(score, c.score), 0)
  return choices.filter(c => c.score === best)
}
