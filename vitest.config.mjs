import { defineConfig } from 'vitest/config'
import { alias, webAdapter } from './scripts/adapt.mjs'

export default defineConfig({
  plugins: [webAdapter()],
  resolve: { alias },
})
