// @ts-check
import antfu from '@antfu/eslint-config'

export default antfu(
  {
    ignores: [
      'temp/**',
      '.t3-sync-*/**',
      'upstream/**',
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
