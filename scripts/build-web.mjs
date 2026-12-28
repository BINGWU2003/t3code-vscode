import { copyFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { alias, fromWeb, root, web, webAdapter } from './adapt.mjs'
import { buildInfo } from './build-info.mjs'
import { currentRelease, upstream } from './upstream.mjs'

process.chdir(root)
currentRelease()
const info = buildInfo(root)
const outDir = resolve(root, 'dist/web')
const adapter = webAdapter()
const { build, loadConfigFromFile } = await import(pathToFileURL(fromWeb.resolve('vite')))

// The upstream router, translation compiler and Tailwind resolve paths from apps/web.
process.chdir(web)
process.env.APP_VERSION = info.tag.slice(1)
try {
  const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' }, resolve(web, 'vite.config.ts'), web)
  // Replace the HTML entry list instead of merging it with the Webview bootstrap.
  config.build.rolldownOptions.input = resolve(root, 'web/bridge.ts')
  config.build.rolldownOptions.output.entryFileNames = 'assets/main.js'
  await build({
    ...config,
    configFile: false,
    root: web,
    base: './',
    logLevel: 'warn',
    plugins: [adapter, ...config.plugins],
    resolve: { ...config.resolve, alias, dedupe: ['react', 'react-dom', 'effect', '@tanstack/react-router'] },
    // Never embed upstream deployment settings or local VITE_* credentials in the VSIX.
    envPrefix: [],
    define: {
      'import.meta.env.APP_VERSION': JSON.stringify(info.tag.slice(1)),
      'import.meta.env.T3_BUILD': JSON.stringify(info),
      'import.meta.env.VITE_HTTP_URL': 'window.t3Host.origin',
      'import.meta.env.VITE_WS_URL': 'window.t3Host.ws',
    },
    build: { ...config.build, outDir, emptyOutDir: true, sourcemap: false, target: 'chrome130', chunkSizeWarningLimit: 5000 },
  })
  const words = resolve(web, 'node_modules/@pierre/words')
  copyFileSync(resolve(words, 'LICENSE.md'), resolve(outDir, 'LICENSE.pierre-words'))
  copyFileSync(resolve(words, 'NOTICE.md'), resolve(outDir, 'NOTICE.pierre-words'))
  copyFileSync(resolve(root, upstream, 'native/libghostty-vt/LICENSE'), resolve(outDir, 'LICENSE.ghostty'))
  copyFileSync(resolve(root, upstream, 'packages/terminal-ghostty/src/fonts/LICENSE'), resolve(outDir, 'LICENSE.nerd-fonts'))
  writeFileSync(resolve(outDir, 'upstream.json'), `${JSON.stringify(info, null, 2)}\n`)
}
finally {
  process.chdir(root)
  currentRelease()
}
