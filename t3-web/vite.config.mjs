import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import tailwind from '@tailwindcss/vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildInfo } from '../scripts/build-info.mjs'

const info = buildInfo(path.resolve(import.meta.dirname, '..'))

export default defineConfig({
  base: './',
  publicDir: '.cache/public',
  plugins: [
    {
      name: 't3-build-info',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'upstream.json', source: JSON.stringify(info, null, 2) + '\n' })
      },
    },
    import('@generaltranslation/compiler').then(({ vite }) => vite()),
    react({ compiler: true }),
    tailwind(),
  ],
  resolve: {
    alias: {
      '@pierre/diffs/utils': fileURLToPath(new URL('./utils', import.meta.resolve('@pierre/diffs'))),
      '~': path.resolve('.cache/src'),
    },
    dedupe: ['react', 'react-dom', 'effect'],
  },
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(info.tag.slice(1)),
    'import.meta.env.T3_BUILD': JSON.stringify(info),
    'import.meta.env.VITE_HTTP_URL': 'window.t3Host.origin',
    'import.meta.env.VITE_WS_URL': 'window.t3Host.ws',
  },
  worker: { format: 'es' },
  build: {
    outDir: '../dist/web',
    emptyOutDir: true,
    target: 'chrome130',
    chunkSizeWarningLimit: 5000,
    rolldownOptions: { input: 'index.html', output: { entryFileNames: 'assets/main.js' } },
  },
})
