export interface WorkspaceProjectLike {
  readonly id?: string
  readonly environmentId: string
  readonly workspaceRoot?: string
}

export interface WorkspaceProjectGroupLike {
  readonly projectKey: string
  readonly archived?: boolean
  readonly workspaceRoot?: string
  readonly memberProjects?: ReadonlyArray<WorkspaceProjectLike | { readonly workspaceRoot?: string }>
}

export function normalizePath(value: string | undefined | null): string
export function matchPathScore(projectPath: string | undefined | null, folders: readonly string[]): number
export function pickWorkspaceProject<T extends WorkspaceProjectLike>(
  projects: readonly T[],
  folders: readonly string[],
  connectedEnvironmentIds?: readonly string[],
): T | null
export function matchWorkspaceProjectGroups(
  groups: readonly WorkspaceProjectGroupLike[],
  folders: readonly string[],
  threads?: readonly { environmentId: string, projectId: string, worktreePath?: string | null, archivedAt?: string | null, lineage?: { parentThreadId?: string | null } | null }[],
  localId?: string,
): string[]

export function workspaceChoices<P extends WorkspaceProjectLike, T extends {
  environmentId: string
  projectId: string
  worktreePath?: string | null
  archivedAt?: string | null
  lineage?: { parentThreadId?: string | null } | null
}>(projects: readonly P[], threads: readonly T[], folders: readonly string[]): Array<{
  project: P
  root: string
  threads: T[]
  score: number
}>
