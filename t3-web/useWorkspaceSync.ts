import { useEffect, useRef, useSyncExternalStore } from "react";
import { useRouter } from "@tanstack/react-router";
import { scopeProjectRef } from "t3-sdk/client-runtime/environment";
import { readProjects, readVisibleThreadShells } from "./.cache/src/state/entities";
import { useNewThreadHandler } from "./.cache/src/hooks/useHandleNewThread";
import { latestRoot } from "./useWorkspaceLanding";
import { workspaceChoices } from "./workspaceMatch.js";

function subscribe(listener: () => void) {
  window.addEventListener("t3-workspace", listener);
  return () => window.removeEventListener("t3-workspace", listener);
}

export function useWorkspaceRevision() {
  return useSyncExternalStore(subscribe, () => window.t3Host?.revision ?? 0);
}

// Wait for the primary host's snapshot, including the case where it has no projects.
export function useWorkspaceSync(ready: boolean) {
  const revision = useWorkspaceRevision();
  const router = useRouter();
  const newThread = useNewThreadHandler();
  const handled = useRef(-1);
  useEffect(() => {
    const host = window.t3Host;
    if (!host?.local || !ready || handled.current === revision) return;
    let disposed = false;
    queueMicrotask(async () => {
      if (disposed || handled.current === revision) return;
      handled.current = revision;
      const local = readProjects().filter(p => p.environmentId === host.environmentId);
      const threads = readVisibleThreadShells();
      const folders = host.folders as string[];
      for (const folder of folders) {
        if (host.revision !== revision) return;
        const options = workspaceChoices(local, threads, [folder]);
        if (options.length === 1 || (!options.length && host.autoOpenWorkspace === "never")) continue;
        const id = await host.chooseWorkspace(folder, options.map(({ project }) => ({
          id: project.id, title: project.title, root: project.workspaceRoot,
        }))).catch(() => null);
        if (!id || host.revision !== revision) continue;
        const choice = options.find(c => c.project.id === id);
        if (!choice) continue;
        const thread = latestRoot(choice.threads);
        const environmentId = choice.project.environmentId;
        if (thread) {
          await router.navigate({ to: "/$environmentId/$threadId", params: { environmentId, threadId: thread.id } });
        } else {
          await newThread(scopeProjectRef(environmentId, choice.project.id));
        }
      }
    });
    return () => { disposed = true };
  }, [ready, revision, router, newThread]);
}
