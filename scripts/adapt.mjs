import fs from 'node:fs'

function patch(file, from, to) {
  const path = `t3-web/src/${file}`
  const src = fs.readFileSync(path, 'utf8')
  if (src.includes(to))
    return
  if (!src.includes(from))
    throw new Error(`Review upstream change in ${file}`)
  fs.writeFileSync(
    path,
    src.replace(from, () => to),
  )
}
if (fs.existsSync('upstream/t3code/packages/terminal-ghostty/src'))
  patch('index.css', '../../../packages/terminal-ghostty/src', '../../packages/t3-sdk/src/terminal-ghostty/src')
patch(
  'localApi.ts',
  '    openExternal: async (url) => {',
  `    openExternal: async (url) => {
        if (window.t3Host) return window.t3Host.openExternal(url);`,
)
patch(
  'lib/openPullRequestLink.ts',
  '    if (!openInApp || shouldOpenPullRequestExternally(event)) return false;',
  `    if (window.t3Host && sourceControlClients.parseChangeRequestUrl(targetUrl)) {
      window.t3Host.openExternal(targetUrl, event);
      return true;
    }
    if (!openInApp || shouldOpenPullRequestExternally(event)) return false;`,
)
patch(
  'lib/openPullRequestLink.ts',
  `    event.stopPropagation();
    const openInBrowser = shouldOpenPullRequestExternally(event);`,
  `    if (window.t3Host) {
      window.t3Host.openExternal(prUrl, event);
      return false;
    }
    event.stopPropagation();
    const openInBrowser = shouldOpenPullRequestExternally(event);`,
)
patch(
  'browser/useOpenLink.ts',
  'import { recordVisitForThread }',
  `import { sourceControlClients } from "t3-sdk/client-runtime/source-control-clients";
import { recordVisitForThread }`,
)
patch(
  'browser/useOpenLink.ts',
  '    const targetThreadRef = options.threadRef ?? threadRef;',
  `    if (window.t3Host && sourceControlClients.parseChangeRequestUrl(url)) {
      return openInSystemBrowser(url);
    }
    const targetThreadRef = options.threadRef ?? threadRef;`,
)
patch(
  'components/ChatMarkdown.tsx',
  '              !((isElectron && isLocalEditorFileHref(href)) || loopbackWebPort(href) !== null)',
  `              !(
                (window.t3Host && faviconHost !== null) ||
                (isElectron && isLocalEditorFileHref(href)) ||
                loopbackWebPort(href) !== null
              )`,
)
patch(
  'components/ChatMarkdown.tsx',
  '                (isElectron && (event.altKey || isLocalEditorFileHref(href))) ||',
  `                (window.t3Host && faviconHost !== null) ||
                (isElectron && (event.altKey || isLocalEditorFileHref(href))) ||`,
)
patch(
  'components/desktop/DesktopAppActivationCoordinator.tsx',
  '  const activation = window.desktopBridge?.appActivation;',
  '  const activation = window.t3Host?.appActivation ?? window.desktopBridge?.appActivation;',
)
patch(
  'appInit.tsx',
  'getRouter(isElectron ? createHashHistory() : createBrowserHistory())',
  'getRouter(createHashHistory())',
)
patch(
  'environments/primary/desktopAuth.ts',
  'const bridge = window.desktopBridge;',
  'if (window.t3Host) return Promise.resolve(window.t3Host.token);\n  const bridge = window.desktopBridge;',
)
patch(
  'environments/primary/httpLayer.ts',
  'window.desktopBridge !== undefined ||',
  'window.t3Host || window.desktopBridge !== undefined ||',
)
patch(
  'environments/primary/auth.ts',
  `  resolvedAuthenticatedGateState = null;
  await exchangeBootstrapCredential(trimmedCredential);
  await waitForAuthenticatedSessionAfterBootstrap();`,
  `  resolvedAuthenticatedGateState = null;
  if (window.t3Host?.pair) {
    window.t3Host.token = await window.t3Host.pair(trimmedCredential);
  } else {
    await exchangeBootstrapCredential(trimmedCredential);
  }
  await waitForAuthenticatedSessionAfterBootstrap();`,
)
patch(
  'routes/pair.tsx',
  '        window.location.reload();',
  '        if (window.t3Host) window.t3Host.reload();\n        else window.location.reload();',
)
patch(
  'environments/primary/auth.ts',
  '  return getPairingTokenFromUrl(new URL(window.location.href));',
  '  if (window.t3Host) return null;\n  return getPairingTokenFromUrl(new URL(window.location.href));',
)
patch(
  'hostedPairing.ts',
  '  const host = url.searchParams.get("host")?.trim() ?? "";',
  '  if (window.t3Host) return null;\n  const host = url.searchParams.get("host")?.trim() ?? "";',
)
const pairingSurface = 'components/auth/PairingRouteSurface.tsx'
patch(
  pairingSurface,
  'onClick={() => window.location.reload()}',
  'onClick={() => (window.t3Host ? window.t3Host.reload() : window.location.reload())}',
)
patch(
  pairingSurface,
  'id="pairing-token"',
  'id="pairing-token"\n            type="password"',
)
patch(
  pairingSurface,
  'Paste a one-time token or pairing secret',
  'Paste a one-time pairing token',
)
patch(
  pairingSurface,
  'Validating the pairing link and preparing your session.',
  'Validating the pairing token and preparing your session.',
)
patch(
  pairingSurface,
  '{describeSupportedMethods(auth.bootstrapMethods, messages)}',
  '<T>Copy the one-time token from Settings → Sharing &amp; access on the server.</T>',
)
patch(
  'components/settings/ConnectionsSettings.logic.ts',
  '  const trimmed = input.trim();\n  if (!trimmed) return null;\n\n  try {\n    const urlLikeInput =',
  '  if (window.t3Host) return null;\n  const trimmed = input.trim();\n  if (!trimmed) return null;\n\n  try {\n    const urlLikeInput =',
)
patch(
  'components/settings/ConnectionsSettings.logic.ts',
  '  const pairingCode = input.pairingCode.trim();',
  '  const pairingCode = input.pairingCode.trim();\n  if (window.t3Host && (/[?#]/.test(host) || pairingCode.includes("://"))) {\n    throw new Error(resolve(msg("Enter the server address and one-time pairing token separately.")));\n  }',
)
patch(
  'components/settings/AddEnvironmentDialog.tsx',
  'Paste a full pairing URL here to fill both fields automatically.',
  'Enter the server address and one-time pairing token separately.',
)
const landing = 'routes/_chat.index.tsx'
const landingSource = fs.readFileSync(`t3-web/src/${landing}`, 'utf8')
// Older releases inline the sorted list. Preserve newer releases' startup gates.
if (!landingSource.includes('const recentProjects = sortScopedProjectsForSidebar(')) {
  patch(
    landing,
    `  const mostRecentProject =
    sortScopedProjectsForSidebar(
      projects.filter((project) => project.archivedAt == null),
      threads,
      "updated_at",
    )[0] ?? null;`,
    `  const recentProjects = sortScopedProjectsForSidebar(
    projects.filter((project) => project.archivedAt == null),
    threads,
    "updated_at",
  );
  const mostRecentProject = recentProjects[0] ?? null;`,
  )
}
patch(
  landing,
  'import { useNewThreadHandler } from "../hooks/useHandleNewThread";',
  `import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useWorkspaceLanding } from "../../useWorkspaceLanding";`,
)
patch(landing, '  const mostRecentProject =', '  const defaultProject =')
patch(
  landing,
  '  const attempt = startState.retryRequest;',
  `  const { mostRecentProject, latestWorkspaceThread } = useWorkspaceLanding(defaultProject, recentProjects, threads);
  const attempt = startState.retryRequest;`,
)
patch(
  landing,
  '    startedAttemptRef.current = attempt;',
  `    startedAttemptRef.current = attempt;
    if (latestWorkspaceThread) {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: latestWorkspaceThread.environmentId, threadId: latestWorkspaceThread.id },
        replace: true,
      });
      return;
    }`,
)
patch(
  landing,
  '  }, [attempt, handleNewThread, mostRecentProject]);',
  '  }, [attempt, handleNewThread, latestWorkspaceThread, mostRecentProject, router]);',
)
patch(
  'components/Sidebar.tsx',
  `  const persistedProjectScopeKeys = useUiStateStore((store) => store.sidebarProjectScopeKeys);
  const setPersistedProjectScopeKeys = useUiStateStore((store) => store.setSidebarProjectScopeKeys);`,
  `  const storeProjectScopeKeys = useUiStateStore((store) => store.sidebarProjectScopeKeys);
  const setStoreProjectScopeKeys = useUiStateStore((store) => store.setSidebarProjectScopeKeys);
  const [vscodeScopeKeys, setVscodeScopeKeys] = useState<readonly string[] | null>(null);
  const persistedProjectScopeKeys = window.t3Host
    ? (vscodeScopeKeys ?? window.t3Host.matchProjectGroups(pickableProjectGroups(projectGroups)))
    : storeProjectScopeKeys;
  const setPersistedProjectScopeKeys = window.t3Host ? setVscodeScopeKeys : setStoreProjectScopeKeys;`,
)
const composer = 'components/chat/ChatComposer.tsx'
patch(
  composer,
  'import type { ReviewCommentContext } from "../../reviewCommentContext";',
  `import type { ReviewCommentContext } from "../../reviewCommentContext";
import { useVscodeComposerInsert } from "../../../useVscodeComposerInsert";`,
)
patch(
  composer,
  '  const composerAttachmentMediaRow =',
  `  useVscodeComposerInsert({
    composerMountedRef, composerFormRef, gitCwd, isComposerCollapsedMobile,
    expandMobileComposer, focusComposer, insertComposerTextAtEndStable,
    addComment: (comment) => addComposerDraftReviewComment(composerDraftTarget, comment),
  });

  const composerAttachmentMediaRow =`,
)
// Only composer quotes inserted by this extension opt into editor navigation.
const registry = 't3-web/src/components/contextPresentationRegistry.ts'
if (!/kind:\s*"review-comment",\s*capabilities:\s*\{\s*details:\s*"popover"/.test(fs.readFileSync(registry, 'utf8')))
  throw new Error(`Review upstream quote preview in ${registry}`)
const presentation = 'components/composerContextPresentation.tsx'
patch(
  presentation,
  '  details: ReactNode;\n  detailsMode:',
  '  details: ReactNode;\n  editorQuoteId?: string | undefined;\n  detailsMode:',
)
patch(
  presentation,
  '        accessibleLabel={kindLabel + ", " + props.label}',
  '        editorQuoteId={props.editorQuoteId}\n        accessibleLabel={kindLabel + ", " + props.label}',
)
patch(
  presentation,
  '      details={<ComposerReviewCommentDetails comment={props.record} />}',
  `      editorQuoteId={
        isFileQuote && props.record.id.startsWith("vscode-") && window.t3Host?.local
          ? props.record.id
          : undefined
      }
      details={<ComposerReviewCommentDetails comment={props.record} />}`,
)
const chipParts = 'components/contextChipParts.tsx'
patch(chipParts, 'import { useGT } from "gt-react";', 'import { useState } from "react";\nimport { useGT } from "gt-react";')
patch(
  chipParts,
  'export function ContextChipPopover(props: {',
  'export function ContextChipPopover(props: {\n  editorQuoteId?: string | undefined;',
)
patch(
  chipParts,
  `  const gt = useGT();
  return (
    <Popover>
      <PopoverTrigger`,
  `  const gt = useGT();
  const [showPreview, setShowPreview] = useState(false);
  const quoteId = props.editorQuoteId;
  const navigation = quoteId ? {
    open: showPreview,
    onOpenChange: (open: boolean) => {
      if (!open) {
        setShowPreview(false);
        return;
      }
      void window.t3Host.openQuote(quoteId).then((opened: boolean) => setShowPreview(!opened));
    },
  } : {};
  return (
    <Popover {...navigation}>
      <PopoverTrigger`,
)
patch(
  'editorPreferences.ts',
  'const editor = resolveAndPersistPreferredEditor(availableEditors);',
  `if (window.t3Host.local && window.t3Host.open(targetPath,projectRoot)) {
      return AsyncResult.success("vscode" as EditorId);
    }
    const editor = resolveAndPersistPreferredEditor(availableEditors);`,
)
patch(
  'rightPanelStore.ts',
  `import {
  parseScopedThreadKey,
  scopedThreadKey,
  scopeThreadRef,
} from "t3-sdk/client-runtime/environment";`,
  `import {
  parseScopedThreadKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "t3-sdk/client-runtime/environment";
import { readProject, readThreadShell } from "./state/entities";`,
)
patch(
  'rightPanelStore.ts',
  `      openFile: (ref, requestedPath, line, tabMode = "kept") =>
        set((state) =>`,
  `      openFile: (ref, requestedPath, line, tabMode = "kept") => {
        if (
          window.t3Host?.local &&
          requestedPath !== "." &&
          !/\\.(?:png|jpe?g|gif|webp|avif|bmp|ico|heic|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|flac|pdf)$/i.test(
            requestedPath,
          )
        ) {
          const shell = readThreadShell(ref);
          const project = shell ? readProject(scopeProjectRef(ref.environmentId, shell.projectId)) : null;
          const root = shell?.worktreePath ?? project?.workspaceRoot ?? window.t3Host.primaryFolder;
          const target = line ? \`\${requestedPath}:\${line}\` : requestedPath;
          if (window.t3Host.open(target, root)) return;
        }
        set((state) =>`,
)
patch(
  'rightPanelStore.ts',
  `                  : withoutStandaloneExplorer.map((entry, index) =>
                      index === previewIndex ? surface : entry,
                    ),
            };
          }),
        ),
      keepFile:`,
  `                  : withoutStandaloneExplorer.map((entry, index) =>
                      index === previewIndex ? surface : entry,
                    ),
            };
          }),
        );
      },
      keepFile:`,
)
patch(
  'components/T3AppIcon.tsx',
  'import appIconUrl from "../../../../assets/prod/t3-black-web-apple-touch-180.png";',
  'const appIconUrl = new URL("../../public/apple-touch-icon.png",import.meta.url).href;',
)

patch(
  'hooks/useTheme.ts',
  'window.matchMedia(MEDIA_QUERY).matches',
  'document.body.matches(".vscode-dark, .vscode-high-contrast")',
)
patch(
  'hooks/useTheme.ts',
  'mq?.addEventListener("change", handleSystemAppearanceChange);',
  'const observer = new MutationObserver(handleSystemAppearanceChange); observer.observe(document.body, {attributes:true,attributeFilter:["class"]});',
)
patch(
  'hooks/useTheme.ts',
  'mq?.removeEventListener("change", handleSystemAppearanceChange);',
  'observer.disconnect();',
)

patch(
  'components/settings/AboutVersionTitle.tsx',
  '  const gt = useGT();',
  `  const gt = useGT();
  const info = import.meta.env.T3_BUILD;
  const details = [
    "Extension v" + info.extensionVersion,
    "T3 Web " + info.tag,
    "Commit " + info.commit,
    "Channel " + info.channel,
  ].join("\\n");`,
)
patch(
  'components/settings/AboutVersionTitle.tsx',
  'copyToClipboard(APP_VERSION, undefined)',
  'copyToClipboard(details, undefined)',
)
patch(
  'components/settings/AboutVersionTitle.tsx',
  '        <T>Version</T>',
  '        T3 Web',
)
patch(
  'components/settings/SettingsPanels.tsx',
  '              description={gt`Current version of the application.`}',
  `              description={
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  <span>Extension v{import.meta.env.T3_BUILD.extensionVersion}</span>
                  <span title={import.meta.env.T3_BUILD.commit}>Commit {import.meta.env.T3_BUILD.commit.slice(0, 8)}</span>
                  <span>Stable</span>
                </span>
              }`,
)
