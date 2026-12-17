// @ts-check
import antfu from '@antfu/eslint-config'

export default antfu(
  {
    ignores: [
      'temp/**',
      'packages/t3-sdk/src/**',
      'packages/t3-sdk/tsconfig.json',
      'packages/t3-sdk/upstream.json',
      '.t3-sync-*/**',
      'packages/t3-sdk/vendor/**',
      'packages/t3-sdk/dist/**',
      'upstream/**',
      't3-web/**',
      '.changeset/**',
      'CHANGELOG.md',
    ],
  },
  {
    rules: {
      // overrides
    },
  },
)
