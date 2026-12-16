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
  'routes/_chat.index.tsx',
  'availableProject ?? recentProjects[0]',
  'recentProjects.find(p => window.t3Host.matches(p.workspaceRoot) && connected.includes(p.environmentId)) ?? availableProject ?? recentProjects[0]',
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
