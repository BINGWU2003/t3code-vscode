import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Match the Web build when testing the upstream Git diff parser.
export default defineConfig({
  resolve: {
    alias: {
      '@pierre/diffs/utils': fileURLToPath(new URL('./utils', import.meta.resolve('@pierre/diffs'))),
    },
  },
})
