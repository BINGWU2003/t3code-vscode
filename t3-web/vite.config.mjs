import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import tailwind from '@tailwindcss/vite'
import path from 'node:path'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  base: './',
  plugins: [
    import('@generaltranslation/compiler').then(({ vite }) => vite()),
    react({ compiler: true }),
    tailwind(),
  ],
  resolve: {
    alias: {
      '@pierre/diffs/utils': path.resolve('node_modules/@pierre/diffs/dist/utils'),
      '~': path.resolve('src'),
    },
    dedupe: ['react', 'react-dom', 'effect'],
  },
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(pkg.version),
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
