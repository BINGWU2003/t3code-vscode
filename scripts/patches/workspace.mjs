import fs from 'node:fs'

export function workspace(patch, web) {
  // Prioritize resuming an unsettled top-level thread for the active VS Code workspace on landing.
  const landing = 'routes/_chat.index.tsx'
  const landingSource = fs.readFileSync(`${web}/src/${landing}`, 'utf8')
  // Older releases inline the sorted list; v0.1.18+ delegates to pickHomeProject. Preserve startup gates.
  const needsSidebarSort = !landingSource.includes('const recentProjects = sortScopedProjectsForSidebar(')
  if (needsSidebarSort && landingSource.includes('const homeProject = pickHomeProject(')) {
    patch('homeImports', landing, 'import { useNewThreadHandler } from "../hooks/useHandleNewThread";', `import { sortScopedProjectsForSidebar } from "../components/Sidebar.logic";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useWorkspaceLanding } from "@vscode/useWorkspaceLanding";`)
    patch('homeSelection', landing, '  const mostRecentProject =', `  const recentProjects = sortScopedProjectsForSidebar(
    projects.filter((project) => project.archivedAt == null),
    threads,
    "updated_at",
  );
  const defaultProject =`)
  }
  else {
    if (needsSidebarSort) {
      patch('sidebarSort', landing, `  const mostRecentProject =
    sortScopedProjectsForSidebar(
      projects.filter((project) => project.archivedAt == null),
      threads,
      "updated_at",
    )[0] ?? null;`, `  const recentProjects = sortScopedProjectsForSidebar(
    projects.filter((project) => project.archivedAt == null),
    threads,
    "updated_at",
  );
  const mostRecentProject = recentProjects[0] ?? null;`)
    }
    patch('legacyImports', landing, 'import { useNewThreadHandler } from "../hooks/useHandleNewThread";', `import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useWorkspaceLanding } from "@vscode/useWorkspaceLanding";`)
    patch('legacySelection', landing, '  const mostRecentProject =', '  const defaultProject =')
  }
  patch('workspaceLanding', landing, '  const attempt = startState.retryRequest;', `  const { mostRecentProject, latestWorkspaceThread } = useWorkspaceLanding(defaultProject, recentProjects, threads);
  const attempt = startState.retryRequest;`)
  patch('workspaceThread', landing, '    startedAttemptRef.current = attempt;', `    startedAttemptRef.current = attempt;
    if (latestWorkspaceThread) {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: latestWorkspaceThread.environmentId, threadId: latestWorkspaceThread.id },
        replace: true,
      });
      return;
    }`)
  patch('workspaceDependencies', landing, '  }, [attempt, handleNewThread, mostRecentProject]);', '  }, [attempt, handleNewThread, latestWorkspaceThread, mostRecentProject, router]);')
  // Sync sidebar project scope to VS Code workspace folders unless manually overridden.
  patch('scopeKeys', 'components/Sidebar.tsx', `  const persistedProjectScopeKeys = useUiStateStore((store) => store.sidebarProjectScopeKeys);
  const setPersistedProjectScopeKeys = useUiStateStore((store) => store.setSidebarProjectScopeKeys);`, `  const storeProjectScopeKeys = useUiStateStore((store) => store.sidebarProjectScopeKeys);
  const setStoreProjectScopeKeys = useUiStateStore((store) => store.setSidebarProjectScopeKeys);
  const [vscodeScopeKeys, setVscodeScopeKeys] = useState<readonly string[] | null>(null);
  const workspaceRevision = useWorkspaceRevision();
  useEffect(() => { setVscodeScopeKeys(null); }, [workspaceRevision]);
  const workspaceThreads = useVisibleThreadShells();
  const persistedProjectScopeKeys = window.t3Host
    ? (vscodeScopeKeys ?? window.t3Host.matchProjectGroups(pickableProjectGroups(projectGroups), workspaceThreads))
    : storeProjectScopeKeys;
  const setPersistedProjectScopeKeys = window.t3Host ? setVscodeScopeKeys : setStoreProjectScopeKeys;`)
}
