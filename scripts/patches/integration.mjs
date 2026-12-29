export function integration(patch) {
  // Restrict native comparisons to Git headers whose upstream loader has full text.
  patch('gitDiffHeader', 'components/DiffPanel.tsx', '                    if (action?.type === "open") openDiffFile(action.filePath);', `                    if (action?.type === "open") {
                      const path = action.filePath;
                      const entries = shownFileEntries.filter(({ fileDiff }) => resolveFileDiffPath(fileDiff) === path);
                      const file = entries.length === 1 ? entries[0]?.fileDiff : undefined;
                      if (window.t3Host && currentLoadDiffFiles && file && preview && activeThread &&
                          !file.cacheKey?.endsWith(":pending") && file.hunks.length && !isSelectedPatchTruncated) {
                        void window.t3Host.openDiff(activeThread.environmentId, preview.cwd, () => currentLoadDiffFiles(file))
                          .then((handled: boolean) => { if (!handled) openDiffFile(path); });
                      } else {
                        openDiffFile(path);
                      }
                    }`)
  // Open local files in the current VS Code window when preferred editor is VS Code.
  patch('editorImport', 'editorPreferences.ts', 'import { readEnvironmentScope } from "./state/session";', `import { readEnvironmentScope } from "./state/session";
import { useIsClientHostEnvironment } from "./state/clientHostEnvironment";`)
  patch('editorPreference', 'editorPreferences.ts', '  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, {', `  const isClientHost = useIsClientHostEnvironment(environmentId);
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, {`)
  patch('editorLaunch', 'editorPreferences.ts', '    const editor = resolveAndPersistPreferredEditor(availableEditors);', `    const editor = resolveAndPersistPreferredEditor(availableEditors);
    if (editor === "vscode" && isClientHost && window.t3Host?.local && await window.t3Host.open(targetPath, projectRoot)) {
      return AsyncResult.success(editor);
    }`)

  // Sync upstream theme with VS Code body classes instead of system media queries.
  patch('themeInitial', 'hooks/useTheme.ts', 'window.matchMedia(MEDIA_QUERY).matches', 'document.body.matches(".vscode-dark, .vscode-high-contrast")')
  patch('themeSubscribe', 'hooks/useTheme.ts', 'mq?.addEventListener("change", handleSystemAppearanceChange);', 'const observer = new MutationObserver(handleSystemAppearanceChange); observer.observe(document.body, {attributes:true,attributeFilter:["class"]});')
  patch('themeCleanup', 'hooks/useTheme.ts', 'mq?.removeEventListener("change", handleSystemAppearanceChange);', 'observer.disconnect();')

  // Display extension, bundled T3 Web, commit, and channel info on the About settings page.
  patch('versionInfo', 'components/settings/AboutVersionTitle.tsx', '  const gt = useGT();', `  const gt = useGT();
  const info = import.meta.env.T3_BUILD;
  const details = [
    "Extension v" + info.extensionVersion,
    "T3 Web " + info.tag,
    "Commit " + info.commit,
    "Channel " + info.channel,
  ].join("\\n");`)
  patch('versionCopy', 'components/settings/AboutVersionTitle.tsx', 'copyToClipboard(APP_VERSION, undefined)', 'copyToClipboard(details, undefined)')
  patch('versionTitle', 'components/settings/AboutVersionTitle.tsx', '        <T>Version</T>', '        T3 Web')
  patch('versionDetails', 'components/settings/SettingsPanels.tsx', '              description={gt`Current version of the application.`}', `              description={
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  <span>Extension v{import.meta.env.T3_BUILD.extensionVersion}</span>
                  <span title={import.meta.env.T3_BUILD.commit}>Commit {import.meta.env.T3_BUILD.commit.slice(0, 8)}</span>
                  <span>Stable</span>
                </span>
              }`)

  // Project creation may outlast a change of draft or route. Check again before opening the thread.
  patch('workspaceNavigation', 'hooks/useOpenLocalWorkspace.ts', '        return openThread(projectRef);', `        if (window.t3Host && !window.t3Host.runtime.canOpenThread(request)) return Promise.resolve(null);
        return openThread(projectRef);`)
  // Mount workspace sync alongside upstream desktop app activation.
  patch('workspaceImport', 'components/desktop/DesktopAppActivationCoordinator.tsx', 'import { useOpenLocalWorkspace }', 'import { useWorkspaceSync } from "@vscode/useWorkspaceSync";\nimport { useOpenLocalWorkspace }')
  patch('workspaceActivation', 'components/desktop/DesktopAppActivationCoordinator.tsx', '  const processRequest = useEffectEvent(', '  useWorkspaceSync(ready);\n  const processRequest = useEffectEvent(')
  // Route local chat file links (excluding directories) through fileOpenMode, falling back to T3 preview.
  patch('chatFile', 'components/ChatMarkdown.tsx', '        onOpenInPanel={(path, isDirectory) => openFileInPanel(fileLinkMeta, path, isDirectory)}', `        onOpenInPanel={async (path, isDirectory) => {
          if (!isDirectory && isClientHost && await window.t3Host?.openChatFile(
            environmentId, async () => markdownFileEditorTarget(fileLinkMeta, await resolveHostPath()), cwd,
          )) return;
          openFileInPanel(fileLinkMeta, path, isDirectory);
        }}`)
  // Expose workspace revision and visible threads for sidebar scope filtering in workspace.mjs.
  patch('sidebarImport', 'components/Sidebar.tsx', 'import { useSearchQueryHistoryStore }', 'import { useWorkspaceRevision } from "@vscode/useWorkspaceSync";\nimport { useVisibleThreadShells } from "../state/entities";\nimport { useSearchQueryHistoryStore }')
}
