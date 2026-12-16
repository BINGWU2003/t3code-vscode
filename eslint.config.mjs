// @ts-check
import antfu from '@antfu/eslint-config'

export default antfu(
  {
    ignores: [
      'temp/**',
      't3-web/**',
      'src/generated/**',
    ],
  },
  {
    rules: {
      // overrides
    },
  },
)
