import type { EnvironmentProject, EnvironmentThreadShell } from "t3-sdk/client-runtime/state/shell";
import { sortThreads } from "./hostSdk";
import { useConnectedEnvironmentIds } from "./src/state/environments";

export function useWorkspaceLanding(
  defaultProject: EnvironmentProject | null,
  recentProjects: readonly EnvironmentProject[],
  threads: readonly EnvironmentThreadShell[],
) {
  const connected = useConnectedEnvironmentIds();
  // A null default also means the upstream route may still be waiting for discovery.
  const workspace = defaultProject && window.t3Host?.pickProject(recentProjects, connected);
  if (!workspace) {
    return { mostRecentProject: defaultProject, latestWorkspaceThread: null };
  }

  const candidates = threads.filter(
    (thread) =>
      thread.environmentId === workspace.environmentId &&
      thread.projectId === workspace.id &&
      thread.archivedAt == null &&
      thread.lineage?.parentThreadId == null,
  );
  const active = candidates.filter(
    (thread) => thread.settledOverride !== "settled" && thread.settledAt == null,
  );
  return {
    mostRecentProject: workspace,
    latestWorkspaceThread: sortThreads(active.length ? active : candidates, "updated_at")[0] ?? null,
  };
}
