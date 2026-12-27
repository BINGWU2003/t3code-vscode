import type { EnvironmentProject, EnvironmentThreadShell } from "t3-sdk/client-runtime/state/shell";
import { sortThreads } from "./hostSdk";
import { useConnectedEnvironmentIds } from "./.cache/src/state/environments";
import { workspaceChoices } from "./workspaceMatch.js";

export function latestRoot(threads: readonly EnvironmentThreadShell[]) {
  const active = threads.filter(
    (thread) => thread.settledOverride !== "settled" && thread.settledAt == null,
  );
  return sortThreads(active.length ? active : threads, "updated_at")[0] ?? null;
}

export function useWorkspaceLanding(
  defaultProject: EnvironmentProject | null,
  recentProjects: readonly EnvironmentProject[],
  threads: readonly EnvironmentThreadShell[],
) {
  const connected = useConnectedEnvironmentIds();
  const host = window.t3Host;
  const fallback = { mostRecentProject: defaultProject, latestWorkspaceThread: null };
  if (!defaultProject || !host) return fallback;
  if (host.local) {
    const projects = recentProjects.filter(p => p.environmentId === host.environmentId);
    for (const folder of host.folders) {
      const choices = workspaceChoices(projects, threads, [folder]);
      if (choices.length > 1) return { mostRecentProject: null, latestWorkspaceThread: null };
      if (choices.length === 1) {
        return { mostRecentProject: choices[0].project, latestWorkspaceThread: latestRoot(choices[0].threads) };
      }
    }
    return fallback;
  }
  const workspace = host.pickProject(recentProjects, connected);
  if (!workspace) return fallback;
  const candidates = threads.filter(
    (thread) =>
      thread.environmentId === workspace.environmentId &&
      thread.projectId === workspace.id &&
      thread.archivedAt == null &&
      thread.lineage?.parentThreadId == null,
  );
  return { mostRecentProject: workspace, latestWorkspaceThread: latestRoot(candidates) };
}
