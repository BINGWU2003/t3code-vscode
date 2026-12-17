// @ts-check
import antfu from '@antfu/eslint-config'

export default antfu(
  {
    ignores: [
      'temp/**',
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
