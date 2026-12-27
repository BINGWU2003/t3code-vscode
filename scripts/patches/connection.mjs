import fs from 'node:fs'

export function connection(patch) {
  patch('translations', 'i18n/locales.ts', '"../../gt.config.json"', '"../../../gt.config.json"')
  // Tailwind skips ignored directories during automatic class detection.
  patch('tailwind', 'index.css', '@import "tailwindcss";', '@import "tailwindcss";\n@source "./";')
  if (fs.existsSync('upstream/t3code/packages/terminal-ghostty/src'))
    patch('ghostty', 'index.css', '../../../packages/terminal-ghostty/src', '../../../packages/t3-sdk/src/terminal-ghostty/src')
  patch('externalLink', 'localApi.ts', '    openExternal: async (url) => {', `    openExternal: async (url) => {
        if (window.t3Host) return window.t3Host.openExternal(url);`)
  // Webviews need the same external opener as buttons for modified anchor clicks.
  patch('pullRequest', 'lib/openPullRequestLink.ts', 'if (openInBrowser && isAnchor) return false;', 'if (openInBrowser && isAnchor && !window.t3Host) return false;')
  patch('markdownWeb', 'components/ChatMarkdown.tsx', '              !((isElectron && isLocalEditorFileHref(href)) || loopbackWebPort(href) !== null)', `              !(
                (window.t3Host && faviconHost !== null) ||
                (isElectron && isLocalEditorFileHref(href)) ||
                loopbackWebPort(href) !== null
              )`)
  patch('markdownClick', 'components/ChatMarkdown.tsx', '                (isElectron && (event.altKey || isLocalEditorFileHref(href))) ||', `                (window.t3Host && faviconHost !== null) ||
                (isElectron && (event.altKey || isLocalEditorFileHref(href))) ||`)
  patch('activation', 'components/desktop/DesktopAppActivationCoordinator.tsx', '  const activation = window.desktopBridge?.appActivation;', '  const activation = window.t3Host?.appActivation ?? window.desktopBridge?.appActivation;')
  patch('router', 'appInit.tsx', 'getRouter(isElectron ? createHashHistory() : createBrowserHistory())', 'getRouter(createHashHistory())')
  patch('environment', 'environments/primary/desktopAuth.ts', 'const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;', 'if (typeof window !== "undefined" && window.t3Host) return Promise.resolve(window.t3Host.token);\n  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;')
  patch('httpAuth', 'environments/primary/httpLayer.ts', 'window.desktopBridge !== undefined ||', 'window.t3Host || window.desktopBridge !== undefined ||')
  patch('authGate', 'environments/primary/auth.ts', `  resolvedAuthenticatedGateState = null;
  await exchangeBootstrapCredential(trimmedCredential);
  await waitForAuthenticatedSessionAfterBootstrap();`, `  resolvedAuthenticatedGateState = null;
  if (window.t3Host?.pair) {
    window.t3Host.token = await window.t3Host.pair(trimmedCredential);
  } else {
    await exchangeBootstrapCredential(trimmedCredential);
  }
  await waitForAuthenticatedSessionAfterBootstrap();`)
  patch('pairReload', 'routes/pair.tsx', '        window.location.reload();', '        if (window.t3Host) window.t3Host.reload();\n        else window.location.reload();')
  patch('pairToken', 'environments/primary/auth.ts', '  return getPairingTokenFromUrl(new URL(window.location.href));', '  if (window.t3Host) return null;\n  return getPairingTokenFromUrl(new URL(window.location.href));')
  patch('hostedPairing', 'hostedPairing.ts', '  const host = url.searchParams.get("host")?.trim() ?? "";', '  if (window.t3Host) return null;\n  const host = url.searchParams.get("host")?.trim() ?? "";')
  const pairingSurface = 'components/auth/PairingRouteSurface.tsx'
  patch('pairRetry', pairingSurface, 'onClick={() => window.location.reload()}', 'onClick={() => (window.t3Host ? window.t3Host.reload() : window.location.reload())}')
  patch('pairField', pairingSurface, 'id="pairing-token"', 'id="pairing-token"\n            type="password"')
  patch('pairHint', pairingSurface, 'Paste a one-time token or pairing secret', 'Paste a one-time pairing token')
  patch('pairStatus', pairingSurface, 'Validating the pairing link and preparing your session.', 'Validating the pairing token and preparing your session.')
  patch('pairMethods', pairingSurface, '{describeSupportedMethods(auth.bootstrapMethods, messages)}', '<T>Copy the one-time token from Settings → Sharing &amp; access on the server.</T>')
  patch('connectionInput', 'components/settings/ConnectionsSettings.logic.ts', '  const trimmed = input.trim();\n  if (!trimmed) return null;\n\n  try {\n    const urlLikeInput =', '  if (window.t3Host) return null;\n  const trimmed = input.trim();\n  if (!trimmed) return null;\n\n  try {\n    const urlLikeInput =')
  patch('connectionCode', 'components/settings/ConnectionsSettings.logic.ts', '  const pairingCode = input.pairingCode.trim();', '  const pairingCode = input.pairingCode.trim();\n  if (window.t3Host && (/[?#]/.test(host) || pairingCode.includes("://"))) {\n    throw new Error(resolve(msg("Enter the server address and one-time pairing token separately.")));\n  }')
  patch('environmentHint', 'components/settings/AddEnvironmentDialog.tsx', 'Paste a full pairing URL here to fill both fields automatically.', 'Enter the server address and one-time pairing token separately.')
}
