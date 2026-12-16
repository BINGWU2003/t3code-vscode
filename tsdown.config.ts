import { execSync } from 'node:child_process'
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: [
    'src/index.ts',
  ],
  format: ['cjs'],
  shims: false,
  // Extension hosts do not need Zod browser runtime detection.
  define: { navigator: 'undefined' },
  dts: false,
  external: [
    'vscode',
  ],
  hooks(hooks) {
    hooks.hookOnce('build:prepare', () => {
      execSync('nr update')
    })
  },
})
