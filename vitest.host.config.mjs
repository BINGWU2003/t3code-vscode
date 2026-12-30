import { defineConfig } from 'vitest/config'

// Keep the host suite independent of the upstream Vite plugin and workspace.
export default defineConfig({
  esbuild: { tsconfigRaw: JSON.stringify({ compilerOptions: { target: 'ES2022' } }) },
  test: { include: ['test/**/*.test.ts', 'test/nativeDiff.test.js', 'test/viewRequests.test.js'] },
})
