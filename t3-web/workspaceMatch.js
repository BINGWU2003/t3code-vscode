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

export function matchWorkspaceProjectGroups(groups, folders) {
  const keys = []
  const seen = new Set()
  const activeGroups = (groups || []).filter(group => !group?.archived)
  for (const rawFolder of folders || []) {
    const single = [rawFolder]
    let bestKey = null
    let bestScore = 0
    for (const group of activeGroups) {
      const roots = Array.isArray(group.memberProjects) && group.memberProjects.length > 0
        ? group.memberProjects.map(member => member.workspaceRoot)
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
